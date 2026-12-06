/**
 * OpenRouter Provider
 * Single API for 300+ models across all providers
 * API: https://openrouter.ai/docs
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
  ChatMessage,
  ProviderRequestOptions,
  ProviderStreamCallbacks,
  TokenUsage,
  ModelCapability,
  ToolCall,
} from '../../types';

interface OpenRouterModel {
  id: string;
  name: string;
  description: string;
  context_length: number;
  pricing: {
    prompt: number;
    completion: number;
  };
  top_provider: {
    name: string;
    context_length: number;
    max_completion_tokens: number;
    is_moderated: boolean;
  };
  per_request_limits: unknown;
}

interface OpenRouterModelsResponse {
  data: OpenRouterModel[];
}

interface OpenRouterChatResponse {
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

interface OpenRouterStreamChunk {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    delta: {
      role?: string;
      content?: string;
      tool_calls?: unknown[];
    };
    finish_reason: string | null;
  }>;
}

export class OpenRouterProvider extends BaseProvider {
  private modelsCache: ModelInfo[] | null = null;
  private modelsCacheTime: number = 0;
  private modelsCacheTtl: number = 3600000;

  constructor() {
    const config: ProviderConfig = {
      name: 'openrouter',
      type: 'cloud',
      baseUrl: 'https://openrouter.ai/api/v1',
      apiKeyEnv: 'OPENROUTER_API_KEY',
      models: [
        // Free models
        'meta-llama/llama-3.1-405b-instruct:free',
        'meta-llama/llama-3.1-70b-instruct:free',
        'meta-llama/llama-3.1-8b-instruct:free',
        'google/gemma-2-9b-it:free',
        'google/gemma-2-27b-it:free',
        'microsoft/phi-3.5-mini-instruct:free',
        'mistralai/mistral-7b-instruct:free',
        'qwen/qwen-2.5-7b-instruct:free',
        'qwen/qwen-2.5-coder-32b-instruct:free',
        'deepseek/deepseek-chat:free',
        'deepseek/deepseek-r1:free',
        'nousresearch/hermes-3-llama-3.1-405b:free',
        'cognitivecomputations/dolphin-2.9.2-llama-3-8b:free',
        // Paid but cheap
        'anthropic/claude-3.5-sonnet',
        'anthropic/claude-3.5-haiku',
        'openai/gpt-4o',
        'openai/gpt-4o-mini',
        'google/gemini-2.0-flash',
        'google/gemini-2.0-flash-thinking',
      ],
      defaultModel: 'meta-llama/llama-3.1-405b-instruct:free',
      rateLimit: {
        requestsPerMinute: 100,
        tokensPerMinute: 500000,
      },
      timeout: 60000,
      retryAttempts: 3,
      healthCheckInterval: 60000,
    };

    super(config, 'OPENROUTER_API_KEY');
  }

  async getModels(): Promise<ModelInfo[]> {
    if (this.modelsCache && Date.now() - this.modelsCacheTime < this.modelsCacheTtl) {
      return this.modelsCache;
    }

    try {
      const apiKey = await this.getApiKey();
      if (!apiKey) {
        throw new Error('OpenRouter API key not configured');
      }

      const response = await fetch(`${this.config.baseUrl}/models`, {
        headers: this.getHeaders(apiKey),
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch models: ${response.status}`);
      }

      const data: OpenRouterModelsResponse = await response.json();
      const models: ModelInfo[] = (data.data || []).map((m: OpenRouterModel) => this.mapModel(m));

      this.modelsCache = models;
      this.modelsCacheTime = Date.now();
      return models;
    } catch (error) {
      console.error('[OpenRouter] Failed to fetch models, using fallback:', error);
      return this.getFallbackModels();
    }
  }

  private getFallbackModels(): ModelInfo[] {
    return [
      {
        id: 'meta-llama/llama-3.1-405b-instruct:free',
        name: 'meta-llama/llama-3.1-405b-instruct:free',
        displayName: 'Llama 3.1 405B (Free)',
        provider: 'openrouter',
        providerType: 'cloud',
        capabilities: ['chat', 'reasoning', 'coding', 'function-calling'],
        contextWindow: 131072,
        maxOutputTokens: 4096,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
        isDefault: true,
      },
      {
        id: 'meta-llama/llama-3.1-70b-instruct:free',
        name: 'meta-llama/llama-3.1-70b-instruct:free',
        displayName: 'Llama 3.1 70B (Free)',
        provider: 'openrouter',
        providerType: 'cloud',
        capabilities: ['chat', 'reasoning', 'coding', 'function-calling'],
        contextWindow: 131072,
        maxOutputTokens: 4096,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
      },
      {
        id: 'google/gemma-2-9b-it:free',
        name: 'google/gemma-2-9b-it:free',
        displayName: 'Gemma 2 9B (Free)',
        provider: 'openrouter',
        providerType: 'cloud',
        capabilities: ['chat', 'coding', 'multilingual'],
        contextWindow: 8192,
        maxOutputTokens: 4096,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
      },
      {
        id: 'qwen/qwen-2.5-7b-instruct:free',
        name: 'qwen/qwen-2.5-7b-instruct:free',
        displayName: 'Qwen 2.5 7B (Free)',
        provider: 'openrouter',
        providerType: 'cloud',
        capabilities: ['chat', 'reasoning', 'coding', 'multilingual'],
        contextWindow: 32768,
        maxOutputTokens: 4096,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
      },
      {
        id: 'qwen/qwen-2.5-coder-32b-instruct:free',
        name: 'qwen/qwen-2.5-coder-32b-instruct:free',
        displayName: 'Qwen 2.5 Coder 32B (Free)',
        provider: 'openrouter',
        providerType: 'cloud',
        capabilities: ['chat', 'coding', 'reasoning'],
        contextWindow: 32768,
        maxOutputTokens: 4096,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
      },
      {
        id: 'deepseek/deepseek-chat:free',
        name: 'deepseek/deepseek-chat:free',
        displayName: 'DeepSeek Chat (Free)',
        provider: 'openrouter',
        providerType: 'cloud',
        capabilities: ['chat', 'reasoning', 'coding'],
        contextWindow: 65536,
        maxOutputTokens: 4096,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
      },
      {
        id: 'deepseek/deepseek-r1:free',
        name: 'deepseek/deepseek-r1:free',
        displayName: 'DeepSeek R1 (Free)',
        provider: 'openrouter',
        providerType: 'cloud',
        capabilities: ['chat', 'reasoning', 'coding'],
        contextWindow: 65536,
        maxOutputTokens: 4096,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
      },
      {
        id: 'anthropic/claude-3.5-sonnet',
        name: 'anthropic/claude-3.5-sonnet',
        displayName: 'Claude 3.5 Sonnet',
        provider: 'openrouter',
        providerType: 'cloud',
        capabilities: ['chat', 'reasoning', 'coding', 'vision', 'function-calling'],
        contextWindow: 200000,
        maxOutputTokens: 8192,
        pricing: { input: 3.0, output: 15.0, currency: 'USD', unit: '1M tokens' },
        status: 'available',
      },
      {
        id: 'openai/gpt-4o',
        name: 'openai/gpt-4o',
        displayName: 'GPT-4o',
        provider: 'openrouter',
        providerType: 'cloud',
        capabilities: ['chat', 'reasoning', 'coding', 'vision', 'function-calling', 'multimodal'],
        contextWindow: 128000,
        maxOutputTokens: 8192,
        pricing: { input: 2.5, output: 10.0, currency: 'USD', unit: '1M tokens' },
        status: 'available',
      },
    ];
  }

  private getHeaders(apiKey: string): Record<string, string> {
    return {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://futurebrts.ai',
      'X-Title': 'FutureBRTS AI Router',
    };
  }

  private mapModel(m: OpenRouterModel): ModelInfo {
    const capabilities: ModelCapability[] = ['chat'];
    const id = m.id;

    if (id.includes('405b') || id.includes('70b') || id.includes('nemotron') || id.includes('DeepSeek-R1') || id.includes('reasoning') || id.includes('o1') || id.includes('claude-3.5') || id.includes('gpt-4')) {
      capabilities.push('reasoning');
    }
    if (id.includes('coder') || id.includes('coding') || id.includes('phi')) {
      capabilities.push('coding');
    }
    if (id.includes('vision') || id.includes('vl') || id.includes('gpt-4o') || id.includes('gemini') || id.includes('claude-3.5')) {
      capabilities.push('vision');
    }
    if (id.includes('function') || id.includes('instruct') || id.includes('Instruct') || id.includes('gpt-4') || id.includes('claude')) {
      capabilities.push('function-calling');
    }
    if (id.includes('multimodal') || id.includes('gpt-4o') || id.includes('gemini')) {
      capabilities.push('multimodal');
    }
    if (id.includes('gemma') || id.includes('qwen') || id.includes('mistral') || id.includes('multilingual')) {
      capabilities.push('multilingual');
    }

    const isFree = id.endsWith(':free');
    const inputPrice = isFree ? 0 : (m.pricing?.prompt || 0);
    const outputPrice = isFree ? 0 : (m.pricing?.completion || 0);

    return {
      id,
      name: m.name,
      displayName: m.name,
      provider: 'openrouter',
      providerType: 'cloud',
      capabilities,
      contextWindow: m.context_length || 128000,
      maxOutputTokens: m.top_provider?.max_completion_tokens || 4096,
      pricing: { input: inputPrice, output: outputPrice, currency: 'USD', unit: isFree ? 'free' : '1M tokens' },
      status: 'available',
      isDefault: id === 'meta-llama/llama-3.1-405b-instruct:free',
    };
  }

  async chatCompletion(request: ChatCompletionRequest, options?: ProviderRequestOptions): Promise<ChatCompletionResponse> {
    const startTime = Date.now();
    try {
      const apiKey = await this.getApiKey();
      if (!apiKey) {
        throw new Error('OpenRouter API key not configured');
      }

      const response = await this.makeRequest<OpenRouterChatResponse>(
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
        throw new Error('OpenRouter API key not configured');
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
              const parsed: OpenRouterStreamChunk = JSON.parse(data);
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
    throw new Error('Embeddings not directly supported via OpenRouter');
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

  private mapChatResponse(response: OpenRouterChatResponse): ChatCompletionResponse {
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
}