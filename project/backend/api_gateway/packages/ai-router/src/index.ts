/**
 * AI Router Service
 * Main entry point for the AI Router service
 * Handles model routing, provider management, and API endpoints
 */

import { BaseProvider, setGlobalApiKeyResolver } from './providers/base';
import { providerRegistry, registerProvider, getProvider, getAllProviders } from './providers/registry';
import { modelSelector } from './router/model-selector';
import { healthChecker } from './router/health-checker';
import { costOptimizer } from './router/cost-optimizer';
import {
  ModelInfo,
  ChatCompletionRequest,
  ChatCompletionResponse,
  EmbeddingRequest,
  EmbeddingResponse,
  ModelListResponse,
  HealthCheckResponse,
  RoutingOptions,
  RoutingDecision,
  ProviderConfig,
  ProviderHealth,
  ModelCapability,
  CostEstimate,
  ChatMessage,
  TokenUsage,
} from './types';

// Import all providers
import { NvidiaNimProvider } from './providers/cloud/nvidia-nim';
import { GroqProvider } from './providers/cloud/groq';
import { GoogleAIProvider } from './providers/cloud/google-ai';
import { OpenRouterProvider } from './providers/cloud/openrouter';
import { HuggingFaceProvider } from './providers/cloud/huggingface';

// Import settings service for dynamic API keys
import { getAIProviderKeys, settingsService } from '@future-os/db/settings';

export interface AIRouterConfig {
  enableHealthChecks: boolean;
  healthCheckInterval: number;
  enableCostTracking: boolean;
  defaultRoutingOptions: {
    taskType: 'chat' | 'reasoning' | 'coding' | 'vision' | 'embeddings' | 'general';
    priority: 'speed' | 'quality' | 'cost' | 'balanced';
    fallbackEnabled: boolean;
  };
  budgets?: Record<string, { limit: number; period: 'daily' | 'weekly' | 'monthly' }>;
}

export class AIRouterService {
  private config: AIRouterConfig;
  private initialized: boolean = false;
  private startTime: number = Date.now();
  private settingsUnsubscribe: (() => void) | null = null;

  constructor(config: Partial<AIRouterConfig> = {}) {
    this.config = {
      enableHealthChecks: true,
      healthCheckInterval: 30000,
      enableCostTracking: true,
      defaultRoutingOptions: {
        taskType: 'general',
        priority: 'balanced',
        fallbackEnabled: true,
      },
      ...config,
    };
  }

  async initialize(): Promise<void> {
    if (this.initialized) {
      console.log('[AIRouter] Already initialized');
      return;
    }

    console.log('[AIRouter] Initializing AI Router Service...');

    // Set up global API key resolver from settings service
    setGlobalApiKeyResolver(async (settingKey: string) => {
      const keys = await getAIProviderKeys();
      return keys[settingKey];
    });

    // Subscribe to settings changes to invalidate provider caches
    this.settingsUnsubscribe = settingsService.subscribe('ai', 'providers', () => {
      console.log('[AIRouter] AI provider settings changed, invalidating caches');
      const providers = getAllProviders();
      for (const provider of providers) {
        if (typeof (provider as any).invalidateApiKeyCache === 'function') {
          (provider as any).invalidateApiKeyCache();
        }
      }
    });

    // Register all providers
    await this.registerProviders();

    // Start health checks
    if (this.config.enableHealthChecks) {
      healthChecker.setInterval(this.config.healthCheckInterval);
      healthChecker.start();

      // Set up health change callback
      healthChecker.setOnHealthChange(async (providerName, health) => {
        console.log(`[AIRouter] Health changed for ${providerName}: ${health.status}`);

        // If provider goes down, we could trigger failover logic here
        if (health.status === 'down') {
          console.warn(`[AIRouter] Provider ${providerName} is down, fallbacks will be used`);
        }
      });
    }

    // Start cost tracking
    if (this.config.enableCostTracking) {
      costOptimizer.setOnAlert((alert) => {
        console.warn(`[AIRouter] Cost Alert: ${alert.message}`);
        // Could send to monitoring/alerting system here
      });

      // Set default budgets if configured
      if (this.config.budgets) {
        for (const [key, budget] of Object.entries(this.config.budgets)) {
          costOptimizer.setBudget(key, budget.limit, budget.period);
        }
      }
    }

    this.initialized = true;
    console.log('[AIRouter] Initialization complete');
  }

  private async registerProviders(): Promise<void> {
    const providers: BaseProvider[] = [
      new NvidiaNimProvider(),
      new GroqProvider(),
      new GoogleAIProvider(),
      new OpenRouterProvider(),
      new HuggingFaceProvider(),
    ];

    for (const provider of providers) {
      try {
        registerProvider(provider);

        // Initial health check
        await provider.checkHealth();
        const health = await provider.getHealth();
        console.log(`[AIRouter] Registered ${provider.getName()}: ${health.status}`);
      } catch (error) {
        console.error(`[AIRouter] Failed to register ${provider.constructor.name}:`, error);
      }
    }

    console.log(`[AIRouter] Registered ${providers.length} providers`);
  }

  // ==================== Main API Methods ====================

  /**
   * Chat Completion with automatic model selection
   */
  async chatCompletion(
    request: ChatCompletionRequest,
    routingOptions?: RoutingOptions
  ): Promise<ChatCompletionResponse> {
    if (!this.initialized) await this.initialize();

    // If model is specified, use it directly
    if (request.model && !routingOptions) {
      const provider = getProvider(this.getProviderForModel(request.model));
      if (!provider) {
        throw new Error(`No provider found for model: ${request.model}`);
      }
      return provider.chatCompletion(request);
    }

    // Otherwise, use smart routing
    const routing = routingOptions || this.config.defaultRoutingOptions;
    const decision = await modelSelector.selectModel({
      ...routing,
      taskType: routing.taskType || 'chat',
    });

    console.log(`[AIRouter] Routing to ${decision.provider}/${decision.model} (confidence: ${decision.confidence}%)`);

    const provider = getProvider(decision.provider);
    if (!provider) {
      throw new Error(`Provider not found: ${decision.provider}`);
    }

    const startTime = Date.now();
    try {
      const response = await provider.chatCompletion({
        ...request,
        model: decision.model,
      });

      // Record cost
      if (this.config.enableCostTracking && response.usage) {
        costOptimizer.recordCost({
          provider: decision.provider,
          model: decision.model,
          inputTokens: response.usage.promptTokens,
          outputTokens: response.usage.completionTokens,
          cost: decision.estimatedCost,
          currency: 'USD',
          taskType: routing.taskType || 'chat',
          success: true,
        });
      }

      // Add routing info to response metadata
      (response as any).routing = decision;

      return response;
    } catch (error) {
      // Record failed cost
      if (this.config.enableCostTracking) {
        costOptimizer.recordCost({
          provider: decision.provider,
          model: decision.model,
          inputTokens: 0,
          outputTokens: 0,
          cost: 0,
          currency: 'USD',
          taskType: routing.taskType || 'chat',
          success: false,
        });
      }

      // Try fallback if enabled
      if (routing.fallbackEnabled && decision.fallback && decision.fallback.length > 0) {
        console.warn(`[AIRouter] Primary failed, trying fallback: ${decision.fallback[0]}`);

        for (const fallbackProvider of decision.fallback) {
          try {
            const fallbackProviderInstance = getProvider(fallbackProvider);
            if (!fallbackProviderInstance) continue;

            const fallbackModels = await fallbackProviderInstance.getModels();
            const fallbackModel = fallbackModels[0]; // Use first available

            const response = await fallbackProviderInstance.chatCompletion({
              ...request,
              model: fallbackModel.id,
            });

            return response;
          } catch (fallbackError) {
            console.warn(`[AIRouter] Fallback ${fallbackProvider} failed:`, fallbackError);
          }
        }
      }

      throw error;
    }
  }

  /**
   * Streaming chat completion
   */
  async chatCompletionStream(
    request: ChatCompletionRequest,
    callbacks: {
      onChunk?: (chunk: string) => void;
      onToolCall?: (toolCall: unknown) => void;
      onComplete?: (usage: TokenUsage) => void;
      onError?: (error: Error) => void;
    },
    routingOptions?: RoutingOptions
  ): Promise<void> {
    if (!this.initialized) await this.initialize();

    const routing = routingOptions || this.config.defaultRoutingOptions;
    const decision = await modelSelector.selectModel({
      ...routing,
      taskType: routing.taskType || 'chat',
    });

    const provider = getProvider(decision.provider);
    if (!provider) {
      throw new Error(`Provider not found: ${decision.provider}`);
    }

    return provider.chatCompletionStream(
      { ...request, model: decision.model },
      callbacks
    );
  }

  /**
   * Embeddings with automatic model selection
   */
  async embeddings(
    request: EmbeddingRequest,
    routingOptions?: RoutingOptions
  ): Promise<EmbeddingResponse> {
    if (!this.initialized) await this.initialize();

    const routing = routingOptions || {
      taskType: 'embeddings' as const,
      priority: 'balanced' as const,
      fallbackEnabled: true,
    };
    const decision = await modelSelector.selectModel({
      ...routing,
      taskType: 'embeddings',
    });

    const provider = getProvider(decision.provider);
    if (!provider) {
      throw new Error(`Provider not found: ${decision.provider}`);
    }

    const response = await provider.embeddings({
      ...request,
      model: decision.model,
    });

    if (this.config.enableCostTracking && response.usage) {
      costOptimizer.recordCost({
        provider: decision.provider,
        model: decision.model,
        inputTokens: response.usage.promptTokens,
        outputTokens: 0,
        cost: decision.estimatedCost,
        currency: 'USD',
        taskType: 'embeddings',
        success: true,
      });
    }

    return response;
  }

  /**
   * List all available models
   */
  async listModels(): Promise<ModelListResponse> {
    const models = await providerRegistry.getAllModels();
    return {
      object: 'list',
      data: models,
    };
  }

  /**
   * Get routing decision for a request (without executing)
   */
  async getRoutingDecision(options: RoutingOptions): Promise<RoutingDecision> {
    return modelSelector.selectModel(options);
  }

  /**
   * Get cost comparison for a task
   */
  async getCostComparison(
    capability: ModelCapability,
    inputTokens?: number,
    outputTokens?: number
  ): Promise<CostEstimate[]> {
    return costOptimizer.getCostComparison(capability, inputTokens, outputTokens);
  }

  /**
   * Get cheapest model for a capability
   */
  async getCheapestModel(capability: ModelCapability): Promise<CostEstimate | null> {
    return costOptimizer.getCheapestModel(capability);
  }

  /**
   * Get health status of all providers
   */
  async getHealth(): Promise<Record<string, ProviderHealth>> {
    return healthChecker.getAllHealth();
  }

  /**
   * Get provider recommendations
   */
  async getRecommendations() {
    return healthChecker.getRecommendations();
  }

  /**
   * Get cost summary
   */
  getCostSummary(periodMs?: number) {
    return costOptimizer.getCostSummary(periodMs);
  }

  /**
   * Set budget for a provider/model
   */
  setBudget(key: string, limit: number, period: 'daily' | 'weekly' | 'monthly'): void {
    costOptimizer.setBudget(key, limit, period);
  }

  /**
   * Get all registered providers
   */
  getProviders(): BaseProvider[] {
    return getAllProviders();
  }

  /**
   * Get provider by name
   */
  getProviderByName(name: string) {
    return getProvider(name);
  }

  private getProviderForModel(modelId: string): string {
    // Find provider that has this model
    const providers = getAllProviders();
    for (const provider of providers) {
      const models = provider.getModels();
      // Check if model exists in provider's configured models
      if (provider.getConfig().models.includes(modelId)) {
        return provider.getName();
      }
    }
    // Default to first provider if not found
    return providers[0]?.getName() || 'groq';
  }

  // Get uptime
  getUptime(): number {
    return Date.now() - this.startTime;
  }

  // Check if initialized
  isReady(): boolean {
    return this.initialized;
  }

  // Shutdown
  async shutdown(): Promise<void> {
    healthChecker.stop();
    if (this.settingsUnsubscribe) {
      this.settingsUnsubscribe();
      this.settingsUnsubscribe = null;
    }
    console.log('[AIRouter] Shutdown complete');
  }
}

// Singleton instance
export const aiRouter = new AIRouterService();

// Export all types and components
export * from './types';
export * from './providers/base';
export * from './providers/registry';
export * from './providers/cloud';
export * from './router';

// Export individual providers for direct use
export { NvidiaNimProvider } from './providers/cloud/nvidia-nim';
export { GroqProvider } from './providers/cloud/groq';
export { GoogleAIProvider } from './providers/cloud/google-ai';
export { OpenRouterProvider } from './providers/cloud/openrouter';
export { HuggingFaceProvider } from './providers/cloud/huggingface';

// Export router components
export { modelSelector } from './router/model-selector';
export { healthChecker } from './router/health-checker';
export { costOptimizer } from './router/cost-optimizer';