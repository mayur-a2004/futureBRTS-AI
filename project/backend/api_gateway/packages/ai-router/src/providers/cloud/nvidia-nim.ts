/**
 * NVIDIA NIM Provider
 * Free tier with high-quality open models
 * API: https://build.nvidia.com/explore/discover
 */

import { BaseProvider } from '../base';
import {
  ModelInfo,
  ProviderConfig,
  ProviderHealth,
  ChatCompletionRequest,
  ChatCompletionResponse,
  EmbeddingRequest,
  EmbeddingResponse,
  ModelListResponse,
  ChatMessage,
  ProviderRequestOptions,
  ProviderStreamCallbacks,
  ModelCapability,
  TokenUsage,
  ToolCall,
} from '../../types';

interface NvidiaModel {
  id: string;
  name: string;
  description: string;
  type: string;
  tags: string[];
  max_tokens: number;
  context_length: number;
  is_free: boolean;
}

interface NvidiaChatResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: string;
      content: string;
      tool_calls?: unknown[];
    };
    finish_reason: string;
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

interface NvidiaEmbeddingResponse {
  object: string;
  data: Array<{
    object: string;
    index: number;
    embedding: number[];
  }>;
  model: string;
  usage: {
    prompt_tokens: number;
    total_tokens: number;
  };
}

export class NvidiaNimProvider extends BaseProvider {
  private modelsCache: ModelInfo[] | null = null;
  private modelsCacheTime: number = 0;
  private modelsCacheTtl: number = 3600000; // 1 hour

  constructor() {
    const config: ProviderConfig = {
      name: 'nvidia-nim',
      type: 'cloud',
      baseUrl: 'https://integrate.api.nvidia.com/v1',
      apiKeyEnv: 'NVIDIA_API_KEY',
      models: [
        'nvidia/nemotron-3-ultra',
        'nvidia/llama-3.1-nemotron-70b-instruct',
        'nvidia/llama-3.1-nemotron-70b-reward',
        'meta/llama-3.1-405b-instruct',
        'meta/llama-3.1-70b-instruct',
        'meta/llama-3.1-8b-instruct',
        'nvidia/nemotron-3-8b',
        'google/gemma-2-27b-it',
        'google/gemma-2-9b-it',
        'microsoft/phi-3.5-mini-instruct',
        'microsoft/phi-3.5-moe-instruct',
        'nvidia/nemotron-3-ultra-256k',
        'nvidia/llama-3.1-nemotron-ultra-256k',
      ],
      defaultModel: 'nvidia/nemotron-3-ultra',
      rateLimit: {
        requestsPerMinute: 1000,
        tokensPerMinute: 500000,
      },
      timeout: 60000,
      retryAttempts: 3,
      healthCheckInterval: 60000,
    };

    super(config, 'NVIDIA_API_KEY');
  }

  async getModels(): Promise<ModelInfo[]> {
    if (this.modelsCache && Date.now() - this.modelsCacheTime < this.modelsCacheTtl) {
      return this.modelsCache;
    }

    try {
      const apiKey = await this.getApiKey();
      if (!apiKey) {
        throw new Error('NVIDIA API key not configured');
      }

      const response = await fetch(`${this.config.baseUrl}/models`, {
        headers: this.getHeaders(apiKey),
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch models: ${response.status}`);
      }

      const data = await response.json();
      const models: ModelInfo[] = (data.data || []).map((m: any) => this.mapModel(m));

      this.modelsCache = models;
      this.modelsCacheTime = Date.now();
      return models;
    } catch (error) {
      console.error('[NVIDIA NIM] Failed to fetch models, using fallback:', error);
      return this.getFallbackModels();
    }
  }

  private getFallbackModels(): ModelInfo[] {
    return [
      {
        id: 'nvidia/nemotron-3-ultra',
        name: 'nemotron-3-ultra',
        displayName: 'Nemotron 3 Ultra',
        provider: 'nvidia-nim',
        providerType: 'cloud',
        capabilities: ['chat', 'reasoning', 'coding', 'function-calling'],
        contextWindow: 128000,
        maxOutputTokens: 4096,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
        isDefault: true,
      },
      {
        id: 'nvidia/llama-3.1-nemotron-70b-instruct',
        name: 'llama-3.1-nemotron-70b-instruct',
        displayName: 'Llama 3.1 Nemotron 70B',
        provider: 'nvidia-nim',
        providerType: 'cloud',
        capabilities: ['chat', 'reasoning', 'coding', 'function-calling'],
        contextWindow: 128000,
        maxOutputTokens: 4096,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
      },
      {
        id: 'meta/llama-3.1-405b-instruct',
        name: 'llama-3.1-405b-instruct',
        displayName: 'Llama 3.1 405B',
        provider: 'nvidia-nim',
        providerType: 'cloud',
        capabilities: ['chat', 'reasoning', 'coding', 'multimodal'],
        contextWindow: 128000,
        maxOutputTokens: 4096,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
      },
      {
        id: 'meta/llama-3.1-70b-instruct',
        name: 'llama-3.1-70b-instruct',
        displayName: 'Llama 3.1 70B',
        provider: 'nvidia-nim',
        providerType: 'cloud',
        capabilities: ['chat', 'reasoning', 'coding', 'function-calling'],
        contextWindow: 128000,
        maxOutputTokens: 4096,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
      },
      {
        id: 'meta/llama-3.1-8b-instruct',
        name: 'llama-3.1-8b-instruct',
        displayName: 'Llama 3.1 8B',
        provider: 'nvidia-nim',
        providerType: 'cloud',
        capabilities: ['chat', 'coding', 'function-calling'],
        contextWindow: 128000,
        maxOutputTokens: 4096,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
      },
      {
        id: 'google/gemma-2-27b-it',
        name: 'gemma-2-27b-it',
        displayName: 'Gemma 2 27B',
        provider: 'nvidia-nim',
        providerType: 'cloud',
        capabilities: ['chat', 'coding', 'multilingual'],
        contextWindow: 8192,
        maxOutputTokens: 4096,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
      },
      {
        id: 'google/gemma-2-9b-it',
        name: 'gemma-2-9b-it',
        displayName: 'Gemma 2 9B',
        provider: 'nvidia-nim',
        providerType: 'cloud',
        capabilities: ['chat', 'coding', 'multilingual'],
        contextWindow: 8192,
        maxOutputTokens: 4096,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
      },
      {
        id: 'microsoft/phi-3.5-mini-instruct',
        name: 'phi-3.5-mini-instruct',
        displayName: 'Phi 3.5 Mini',
        provider: 'nvidia-nim',
        providerType: 'cloud',
        capabilities: ['chat', 'coding', 'reasoning'],
        contextWindow: 128000,
        maxOutputTokens: 4096,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
      },
    ];
  }

  private mapModel(m: any): ModelInfo {
    const capabilities: ModelCapability[] = ['chat'];
    const id = m.id || m.name || '';

    if (id.includes('nemotron') || id.includes('reasoning') || id.includes('70b') || id.includes('405b')) {
      capabilities.push('reasoning');
    }
    if (id.includes('coder') || id.includes('coding') || id.includes('phi')) {
      capabilities.push('coding');
    }
    if (id.includes('vision') || id.includes('vl')) {
      capabilities.push('vision');
    }
    if (id.includes('function') || id.includes('tool')) {
      capabilities.push('function-calling');
    }
    if (id.includes('multimodal') || id.includes('vl')) {
      capabilities.push('multimodal');
    }
    if (id.includes('gemma') || id.includes('multilingual')) {
      capabilities.push('multilingual');
    }

    return {
      id,
      name: m.name || m.id || '',
      displayName: m.name || m.id || '',
      provider: 'nvidia-nim',
      providerType: 'cloud',
      capabilities,
      contextWindow: m.context_length || 128000,
      maxOutputTokens: m.max_tokens || 4096,
      pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
      status: 'available',
      isDefault: id === 'nvidia/nemotron-3-ultra',
    };
  }

  private getHeaders(apiKey: string): Record<string, string> {
    return {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
  }

  async chatCompletion(request: ChatCompletionRequest, options?: ProviderRequestOptions): Promise<ChatCompletionResponse> {
    const startTime = Date.now();
    try {
      const apiKey = await this.getApiKey();
      if (!apiKey) {
        throw new Error('NVIDIA API key not configured');
      }

      const response = await this.makeRequest<NvidiaChatResponse>(
        `${this.config.baseUrl}/chat/completions`,
        {
          method: 'POST',
          headers: this.getHeaders(apiKey),
          body: JSON.stringify({
            model: request.model,
            messages: request.messages,
            temperature: request.temperature ?? 0.7,
            top_p: request.topP ?? 1,
            max_tokens: request.maxTokens ?? 4096,
            stream: false,
            tools: request.tools,
            tool_choice: request.toolChoice,
          }),
        },
        options
      );

      this.updateHealth('healthy', Date.now() - startTime);
      return this.mapChatResponse(response);
    } catch (error) {
      this.updateHealth('down', Date.now() - startTime, error as Error);
      throw error;
    }
  }

  async chatCompletionStream(
    request: ChatCompletionRequest,
    callbacks: ProviderStreamCallbacks,
    options?: ProviderRequestOptions
  ): Promise<void> {
    const startTime = Date.now();
    try {
      const apiKey = await this.getApiKey();
      if (!apiKey) {
        throw new Error('NVIDIA API key not configured');
      }

      const response = await fetch(`${this.config.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: this.getHeaders(apiKey),
        body: JSON.stringify({
          model: request.model,
          messages: request.messages,
          temperature: request.temperature ?? 0.7,
          top_p: request.topP ?? 1,
          max_tokens: request.maxTokens ?? 4096,
          stream: true,
          tools: request.tools,
          tool_choice: request.toolChoice,
        }),
        signal: options?.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('No response body');

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader!.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            if (data === '[DONE]') {
              callbacks.onComplete?.({ promptTokens: 0, completionTokens: 0, totalTokens: 0 });
              return;
            }
            try {
              const parsed = JSON.parse(data);
              const delta = parsed.choices[0]?.delta;
              if (delta?.content) {
                callbacks.onChunk?.(delta.content);
              }
              if (delta?.tool_calls) {
                callbacks.onToolCall?.(delta.tool_calls);
              }
            } catch (e) {
              // Ignore parse errors
            }
          }
        }
      }

      this.updateHealth('healthy', Date.now() - startTime);
    } catch (error) {
      this.updateHealth('down', Date.now() - startTime, error as Error);
      callbacks.onError?.(error as Error);
      throw error;
    }
  }

  async embeddings(request: EmbeddingRequest, options?: ProviderRequestOptions): Promise<EmbeddingResponse> {
    const startTime = Date.now();
    try {
      const apiKey = await this.getApiKey();
      if (!apiKey) {
        throw new Error('NVIDIA API key not configured');
      }

      const input = Array.isArray(request.input) ? request.input : [request.input];

      const response = await this.makeRequest<NvidiaEmbeddingResponse>(
        `${this.config.baseUrl}/embeddings`,
        {
          method: 'POST',
          headers: this.getHeaders(apiKey),
          body: JSON.stringify({
            model: request.model,
            input,
            encoding_format: request.encodingFormat ?? 'float',
            dimensions: request.dimensions,
          }),
        },
        options
      );

      this.updateHealth('healthy', Date.now() - startTime);
      return this.mapEmbeddingResponse(response);
    } catch (error) {
      this.updateHealth('down', Date.now() - startTime, error as Error);
      throw error;
    }
  }

  async checkHealth(): Promise<ProviderHealth> {
    try {
      const apiKey = await this.getApiKey();
      if (!apiKey) {
        this.updateHealth('down', 0, new Error('API key not configured'));
        return this.health;
      }

      const start = Date.now();
      await fetch(`${this.config.baseUrl}/models`, {
        method: 'GET',
        headers: this.getHeaders(apiKey),
        signal: AbortSignal.timeout(5000),
      });

      this.updateHealth('healthy', Date.now() - start);
      return this.health;
    } catch (error) {
      this.updateHealth('down', 0, error as Error);
      return this.health;
    }
  }

  private mapChatResponse(response: NvidiaChatResponse): ChatCompletionResponse {
    const choice = response.choices[0];
    return {
      id: response.id,
      object: 'chat.completion',
      created: response.created,
      model: response.model,
      choices: [{
        index: 0,
        message: {
          role: choice.message.role as ChatMessage['role'],
          content: choice.message.content || '',
          toolCalls: (choice.message.tool_calls as ToolCall[]) || undefined,
        },
        finishReason: choice.finish_reason as ChatCompletionResponse['choices'][0]['finishReason'],
      }],
      usage: {
        promptTokens: response.usage?.prompt_tokens || 0,
        completionTokens: response.usage?.completion_tokens || 0,
        totalTokens: response.usage?.total_tokens || 0,
      },
    };
  }

  private mapEmbeddingResponse(response: NvidiaEmbeddingResponse): EmbeddingResponse {
    return {
      object: 'list',
      data: response.data.map((d, i) => ({
        object: 'embedding',
        index: i,
        embedding: d.embedding,
      })),
      model: response.model,
      usage: {
        promptTokens: response.usage?.prompt_tokens || 0,
        completionTokens: 0,
        totalTokens: response.usage?.total_tokens || 0,
      },
    };
  }
}