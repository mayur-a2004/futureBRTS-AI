/**
 * Hugging Face Inference API Provider
 * 100k+ models, 30k requests/month free
 * API: https://huggingface.co/docs/api-inference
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
} from '../../types';

interface HFModel {
  modelId: string;
  author: string;
  downloads: number;
  likes: number;
  tags: string[];
  pipeline_tag: string;
  private: boolean;
  gated: boolean;
  cardData?: {
    license?: string;
    language?: string[];
    tags?: string[];
  };
}

interface HFChatResponse {
  generated_text: string;
  details?: {
    finish_reason: string;
    generated_tokens: number;
  };
}

interface HFEmbeddingResponse {
  embeddings: number[][];
}

export class HuggingFaceProvider extends BaseProvider {
  private modelsCache: ModelInfo[] | null = null;
  private modelsCacheTime: number = 0;
  private modelsCacheTtl: number = 3600000;

  constructor() {
    const config: ProviderConfig = {
      name: 'huggingface',
      type: 'cloud',
      baseUrl: 'https://api-inference.huggingface.co',
      apiKeyEnv: 'HF_API_KEY',
      models: [
        // Chat/Instruct models
        'meta-llama/Llama-3.1-405B-Instruct',
        'meta-llama/Llama-3.1-70B-Instruct',
        'meta-llama/Llama-3.1-8B-Instruct',
        'google/gemma-2-9b-it',
        'google/gemma-2-27b-it',
        'microsoft/Phi-3.5-mini-instruct',
        'mistralai/Mistral-7B-Instruct-v0.3',
        'Qwen/Qwen2.5-7B-Instruct',
        'Qwen/Qwen2.5-Coder-32B-Instruct',
        'deepseek-ai/DeepSeek-V2.5',
        'deepseek-ai/DeepSeek-R1',
        'NVIDIA/Nemotron-3-Ultra',
        'HuggingFaceH4/zephyr-7b-beta',
        'cognitivecomputations/dolphin-2.9-llama3-70b',
      ],
      defaultModel: 'meta-llama/Llama-3.1-70B-Instruct',
      rateLimit: {
        requestsPerMinute: 50,
        tokensPerMinute: 100000,
      },
      timeout: 60000,
      retryAttempts: 3,
      healthCheckInterval: 60000,
    };

    super(config, 'HF_API_KEY');
  }

  async getModels(): Promise<ModelInfo[]> {
    if (this.modelsCache && Date.now() - this.modelsCacheTime < this.modelsCacheTtl) {
      return this.modelsCache;
    }

    try {
      const apiKey = await this.getApiKey();
      if (!apiKey) {
        throw new Error('HuggingFace API key not configured');
      }

      const response = await fetch('https://huggingface.co/api/models?filter=text-generation&sort=downloads&direction=-1&limit=100', {
        headers: this.getHeaders(apiKey),
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch models: ${response.status}`);
      }

      const models: HFModel[] = await response.json();
      const filtered = models
        .filter(m => !m.private && !m.gated && m.pipeline_tag === 'text-generation')
        .slice(0, 50)
        .map(m => this.mapModel(m));

      this.modelsCache = filtered;
      this.modelsCacheTime = Date.now();
      return filtered;
    } catch (error) {
      console.error('[HuggingFace] Failed to fetch models, using fallback:', error);
      return this.getFallbackModels();
    }
  }

  private getFallbackModels(): ModelInfo[] {
    return [
      {
        id: 'meta-llama/Llama-3.1-405B-Instruct',
        name: 'meta-llama/Llama-3.1-405B-Instruct',
        displayName: 'Llama 3.1 405B',
        provider: 'huggingface',
        providerType: 'cloud',
        capabilities: ['chat', 'reasoning', 'coding', 'function-calling'],
        contextWindow: 131072,
        maxOutputTokens: 4096,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
        isDefault: true,
      },
      {
        id: 'meta-llama/Llama-3.1-70B-Instruct',
        name: 'meta-llama/Llama-3.1-70B-Instruct',
        displayName: 'Llama 3.1 70B',
        provider: 'huggingface',
        providerType: 'cloud',
        capabilities: ['chat', 'reasoning', 'coding', 'function-calling'],
        contextWindow: 131072,
        maxOutputTokens: 4096,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
      },
      {
        id: 'Qwen/Qwen2.5-7B-Instruct',
        name: 'Qwen/Qwen2.5-7B-Instruct',
        displayName: 'Qwen 2.5 7B',
        provider: 'huggingface',
        providerType: 'cloud',
        capabilities: ['chat', 'reasoning', 'coding', 'multilingual'],
        contextWindow: 32768,
        maxOutputTokens: 4096,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
      },
      {
        id: 'Qwen/Qwen2.5-Coder-32B-Instruct',
        name: 'Qwen/Qwen2.5-Coder-32B-Instruct',
        displayName: 'Qwen 2.5 Coder 32B',
        provider: 'huggingface',
        providerType: 'cloud',
        capabilities: ['chat', 'coding', 'reasoning'],
        contextWindow: 32768,
        maxOutputTokens: 4096,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
      },
      {
        id: 'deepseek-ai/DeepSeek-V2.5',
        name: 'deepseek-ai/DeepSeek-V2.5',
        displayName: 'DeepSeek V2.5',
        provider: 'huggingface',
        providerType: 'cloud',
        capabilities: ['chat', 'reasoning', 'coding'],
        contextWindow: 131072,
        maxOutputTokens: 4096,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
      },
      {
        id: 'deepseek-ai/DeepSeek-R1',
        name: 'deepseek-ai/DeepSeek-R1',
        displayName: 'DeepSeek R1',
        provider: 'huggingface',
        providerType: 'cloud',
        capabilities: ['chat', 'reasoning', 'coding'],
        contextWindow: 131072,
        maxOutputTokens: 4096,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
      },
      {
        id: 'NVIDIA/Nemotron-3-Ultra',
        name: 'NVIDIA/Nemotron-3-Ultra',
        displayName: 'Nemotron 3 Ultra',
        provider: 'huggingface',
        providerType: 'cloud',
        capabilities: ['chat', 'reasoning', 'coding'],
        contextWindow: 131072,
        maxOutputTokens: 4096,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
      },
      {
        id: 'mistralai/Mistral-7B-Instruct-v0.3',
        name: 'mistralai/Mistral-7B-Instruct-v0.3',
        displayName: 'Mistral 7B',
        provider: 'huggingface',
        providerType: 'cloud',
        capabilities: ['chat', 'coding', 'multilingual'],
        contextWindow: 32768,
        maxOutputTokens: 4096,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
      },
    ];
  }

  private getHeaders(apiKey: string): Record<string, string> {
    return {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    };
  }

  private getModelUrl(model: string): string {
    return `${this.config.baseUrl}/models/${model}`;
  }

  private mapModel(m: HFModel): ModelInfo {
    const capabilities: ModelCapability[] = ['chat'];
    const id = m.modelId;

    if (id.includes('405B') || id.includes('70B') || id.includes('Nemotron') || id.includes('DeepSeek-R1') || id.includes('reasoning')) {
      capabilities.push('reasoning');
    }
    if (id.includes('Coder') || id.includes('coding') || id.includes('Phi-3')) {
      capabilities.push('coding');
    }
    if (id.includes('vision') || id.includes('vl')) {
      capabilities.push('vision');
    }
    if (id.includes('function') || id.includes('instruct') || id.includes('Instruct')) {
      capabilities.push('function-calling');
    }
    if (id.includes('Qwen') || id.includes('Gemma') || id.includes('Mistral') || id.includes('multilingual') || m.cardData?.language && m.cardData.language.length > 1) {
      capabilities.push('multilingual');
    }

    return {
      id: m.modelId,
      name: m.modelId,
      displayName: m.modelId.split('/').pop() || m.modelId,
      provider: 'huggingface',
      providerType: 'cloud',
      capabilities,
      contextWindow: 131072,
      maxOutputTokens: 4096,
      pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
      status: 'available',
    };
  }

  async chatCompletion(request: ChatCompletionRequest, options?: ProviderRequestOptions): Promise<ChatCompletionResponse> {
    const startTime = Date.now();
    try {
      const apiKey = await this.getApiKey();
      if (!apiKey) {
        throw new Error('HuggingFace API key not configured');
      }

      const prompt = request.messages
        .map(m => `${m.role === 'system' ? 'System' : m.role === 'assistant' ? 'Assistant' : 'User'}: ${m.content}`)
        .join('\n') + '\nAssistant:';

      const response = await this.makeRequest<HFChatResponse>(
        `${this.getModelUrl(request.model)}`,
        {
          method: 'POST',
          headers: this.getHeaders(apiKey),
          body: JSON.stringify({
            inputs: prompt,
            parameters: {
              temperature: request.temperature ?? 0.7,
              top_p: request.topP ?? 0.95,
              max_new_tokens: request.maxTokens ?? 4096,
              return_full_text: false,
              do_sample: true,
            },
          }),
        },
        options
      );

      this.updateHealth('healthy', Date.now() - startTime);
      return this.mapChatResponse(response, request.model);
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
        throw new Error('HuggingFace API key not configured');
      }

      const prompt = request.messages
        .map(m => `${m.role === 'system' ? 'System' : m.role === 'assistant' ? 'Assistant' : 'User'}: ${m.content}`)
        .join('\n') + '\nAssistant:';

      const response = await fetch(`${this.getModelUrl(request.model)}`, {
        method: 'POST',
        headers: {
          ...this.getHeaders(apiKey),
          'Accept': 'text/event-stream',
        },
        body: JSON.stringify({
          inputs: prompt,
          parameters: {
            temperature: request.temperature ?? 0.7,
            top_p: request.topP ?? 0.95,
            max_new_tokens: request.maxTokens ?? 4096,
            return_full_text: false,
            do_sample: true,
          },
          stream: true,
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
              if (parsed.token?.text) {
                callbacks.onChunk?.(parsed.token.text);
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
    const embeddingModel = 'sentence-transformers/all-MiniLM-L6-v2';
    const startTime = Date.now();

    try {
      const apiKey = await this.getApiKey();
      if (!apiKey) {
        throw new Error('HuggingFace API key not configured');
      }

      const inputs = Array.isArray(request.input) ? request.input : [request.input];
      const allEmbeddings: number[][] = [];

      const batchSize = 50;
      for (let i = 0; i < inputs.length; i += batchSize) {
        const batch = inputs.slice(i, i + batchSize);

        const response = await this.makeRequest<{ embeddings: number[][] }>(
          `${this.getModelUrl(embeddingModel)}`,
          {
            method: 'POST',
            headers: this.getHeaders(apiKey),
            body: JSON.stringify({
              inputs: batch,
              options: { wait_for_model: true },
            }),
          },
          options
        );

        allEmbeddings.push(...response.embeddings);
      }

      this.updateHealth('healthy', Date.now() - startTime);

      return {
        object: 'list',
        data: allEmbeddings.map((embedding, index) => ({
          object: 'embedding',
          index,
          embedding,
        })),
        model: embeddingModel,
        usage: {
          promptTokens: inputs.length * 100,
          completionTokens: 0,
          totalTokens: inputs.length * 100,
        },
      };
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
      await fetch('https://huggingface.co/api/models?limit=1', {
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

  private mapChatResponse(response: HFChatResponse, model: string): ChatCompletionResponse {
    return {
      id: `chatcmpl-${Date.now()}`,
      object: 'chat.completion',
      created: Math.floor(Date.now() / 1000),
      model,
      choices: [{
        index: 0,
        message: {
          role: 'assistant',
          content: response.generated_text,
        },
        finishReason: response.details?.finish_reason === 'length' ? 'length' : 'stop',
      }],
      usage: {
        promptTokens: 0,
        completionTokens: response.details?.generated_tokens || 0,
        totalTokens: response.details?.generated_tokens || 0,
      },
    };
  }
}