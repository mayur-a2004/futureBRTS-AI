/**
 * Base Provider Interface
 * All cloud and local providers must implement this
 */

import {
  ModelInfo,
  ProviderHealth,
  ChatCompletionRequest,
  ChatCompletionResponse,
  EmbeddingRequest,
  EmbeddingResponse,
  ModelListResponse,
  HealthCheckResponse,
  ProviderConfig,
  ChatMessage,
  TokenUsage,
  ProviderRequestOptions,
  ProviderStreamCallbacks,
} from '../types';

export interface ApiKeyResolver {
  (providerName: string): Promise<string | undefined>;
}

let globalApiKeyResolver: ApiKeyResolver | null = null;

export function setGlobalApiKeyResolver(resolver: ApiKeyResolver): void {
  globalApiKeyResolver = resolver;
}

export function getGlobalApiKeyResolver(): ApiKeyResolver | null {
  return globalApiKeyResolver;
}

export abstract class BaseProvider {
  protected health: ProviderHealth;
  protected lastHealthCheck: number = 0;
  protected healthCheckInterval: number = 60000; // 1 minute
  protected apiKeyCache: string | null = null;
  protected apiKeyCacheExpiry: number = 0;
  protected readonly apiKeyEnvVar: string;
  protected readonly apiKeySettingKey: string;

  constructor(protected readonly config: ProviderConfig, apiKeySettingKey?: string) {
    this.health = {
      status: 'down',
      latency: 0,
      uptime: 0,
      lastCheck: new Date(),
      errorRate: 0,
    };
    this.apiKeyEnvVar = config.apiKeyEnv || '';
    this.apiKeySettingKey = apiKeySettingKey || '';
  }

  // Abstract methods that must be implemented
  abstract getModels(): Promise<ModelInfo[]>;
  abstract chatCompletion(request: ChatCompletionRequest, options?: ProviderRequestOptions): Promise<ChatCompletionResponse>;
  abstract chatCompletionStream(request: ChatCompletionRequest, callbacks: ProviderStreamCallbacks, options?: ProviderRequestOptions): Promise<void>;
  abstract embeddings(request: EmbeddingRequest, options?: ProviderRequestOptions): Promise<EmbeddingResponse>;
  abstract checkHealth(): Promise<ProviderHealth>;

  // Common methods
  getConfig(): ProviderConfig {
    return this.config;
  }

  getName(): string {
    return this.config.name;
  }

  getType(): 'cloud' | 'local' {
    return this.config.type;
  }

  getBaseUrl(): string {
    return this.config.baseUrl;
  }

  async getAvailableModels(): Promise<ModelInfo[]> {
    const models = await this.getModels();
    return models.filter(m => m.status === 'available');
  }

  async getHealth(): Promise<ProviderHealth> {
    const now = Date.now();
    if (now - this.lastHealthCheck > this.healthCheckInterval) {
      await this.checkHealth();
    }
    return this.health;
  }

  // Get API key with caching (5 min TTL)
  protected async getApiKey(): Promise<string | undefined> {
    const now = Date.now();
    if (this.apiKeyCache && now < this.apiKeyCacheExpiry) {
      return this.apiKeyCache;
    }

    // 1. Try settings service (dynamic from admin panel)
    if (this.apiKeySettingKey && globalApiKeyResolver) {
      try {
        const key = await globalApiKeyResolver(this.apiKeySettingKey);
        if (key) {
          this.apiKeyCache = key;
          this.apiKeyCacheExpiry = now + 300000; // 5 min cache
          return key;
        }
      } catch (error) {
        console.warn(`[${this.config.name}] Settings service key lookup failed:`, error);
      }
    }

    // 2. Fallback to environment variable
    if (this.apiKeyEnvVar) {
      const envKey = process.env[this.apiKeyEnvVar];
      if (envKey) {
        this.apiKeyCache = envKey;
        this.apiKeyCacheExpiry = now + 300000;
        return envKey;
      }
    }

    return undefined;
  }

  // Invalidate API key cache (call when settings change)
  protected invalidateApiKeyCache(): void {
    this.apiKeyCache = null;
    this.apiKeyCacheExpiry = 0;
  }

  protected updateHealth(status: ProviderHealth['status'], latency: number, error?: Error): void {
    this.health = {
      status,
      latency,
      uptime: status === 'healthy' ? Math.min(this.health.uptime + 0.1, 100) : Math.max(this.health.uptime - 1, 0),
      lastCheck: new Date(),
      errorRate: error ? Math.min(this.health.errorRate + 0.05, 1) : Math.max(this.health.errorRate - 0.01, 0),
    };
    this.lastHealthCheck = Date.now();
  }

  protected calculateCost(model: string, usage: TokenUsage): number {
    const modelInfo = this.getModels().then(m => m.find(m => m.id === model));
    // This would be implemented with actual pricing
    return 0;
  }

  protected async makeRequest<T>(
    url: string,
    options: RequestInit,
    options_?: ProviderRequestOptions
  ): Promise<T> {
    const controller = new AbortController();
    const timeout = options_?.timeout || this.config.timeout || 30000;
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    const retries = options_?.retryAttempts ?? this.config.retryAttempts ?? 3;
    let lastError: Error;

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const response = await fetch(url, {
          ...options,
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`HTTP ${response.status}: ${errorText}`);
        }

        return response.json() as Promise<T>;
      } catch (error) {
        lastError = error as Error;
        if (attempt < retries) {
          await new Promise(resolve => setTimeout(resolve, Math.min(1000 * 2 ** attempt, 10000)));
        }
      }
    }

    clearTimeout(timeoutId);
    throw lastError!;
  }
}

export interface ProviderRegistry {
  register(provider: BaseProvider): void;
  unregister(name: string): void;
  get(name: string): BaseProvider | undefined;
  getAll(): BaseProvider[];
  getByType(type: 'cloud' | 'local'): BaseProvider[];
  getByCapability(capability: string): Promise<BaseProvider[]>;
}