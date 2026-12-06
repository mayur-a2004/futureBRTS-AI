/**
 * Google AI Studio (Gemini) Provider
 * Generous free tier with multimodal support
 * API: https://ai.google.dev/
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
} from '../../types';

interface GoogleModel {
  name: string;
  displayName: string;
  description: string;
  inputTokenLimit: number;
  outputTokenLimit: number;
  supportedGenerationMethods: string[];
  temperature?: number;
  topP?: number;
  topK?: number;
}

interface GoogleChatResponse {
  candidates: Array<{
    content: {
      parts: Array<{ text: string }>;
      role: string;
    };
    finishReason: string;
    index: number;
    safetyRatings: Array<{ category: string; probability: string }>;
  }>;
  promptFeedback: {
    safetyRatings: Array<{ category: string; probability: string }>;
  };
  usageMetadata: {
    promptTokenCount: number;
    candidatesTokenCount: number;
    totalTokenCount: number;
  };
}

interface GoogleStreamChunk {
  candidates: Array<{
    content: {
      parts: Array<{ text: string }>;
      role: string;
    };
    finishReason: string;
    index: number;
  }>;
}

interface GoogleEmbeddingResponse {
  embedding: {
    values: number[];
  };
}

interface GoogleBatchEmbeddingResponse {
  embeddings: Array<{
    values: number[];
  }>;
}

export class GoogleAIProvider extends BaseProvider {
  private modelsCache: ModelInfo[] | null = null;
  private modelsCacheTime: number = 0;
  private modelsCacheTtl: number = 3600000;

  constructor() {
    const config: ProviderConfig = {
      name: 'google-ai',
      type: 'cloud',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      apiKeyEnv: 'GOOGLE_AI_API_KEY',
      models: [
        'gemini-1.5-pro',
        'gemini-1.5-flash',
        'gemini-1.5-flash-8b',
        'gemini-1.0-pro',
        'gemini-1.0-pro-vision',
        'text-embedding-004',
      ],
      defaultModel: 'gemini-1.5-flash',
      rateLimit: {
        requestsPerMinute: 60,
        tokensPerMinute: 1000000,
      },
      timeout: 60000,
      retryAttempts: 3,
      healthCheckInterval: 60000,
    };

    super(config, 'GOOGLE_AI_API_KEY');
  }

  async getModels(): Promise<ModelInfo[]> {
    if (this.modelsCache && Date.now() - this.modelsCacheTime < this.modelsCacheTtl) {
      return this.modelsCache;
    }

    try {
      const apiKey = await this.getApiKey();
      if (!apiKey) {
        throw new Error('Google AI API key not configured');
      }

      const response = await fetch(`${this.config.baseUrl}/models?key=${apiKey}`, {
        headers: this.getHeaders(),
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch models: ${response.status}`);
      }

      const data = await response.json();
      const models: ModelInfo[] = (data.models || []).map((m: any) => this.mapModel(m));

      this.modelsCache = models;
      this.modelsCacheTime = Date.now();
      return models;
    } catch (error) {
      console.error('[Google AI] Failed to fetch models, using fallback:', error);
      return this.getFallbackModels();
    }
  }

  private getFallbackModels(): ModelInfo[] {
    return [
      {
        id: 'gemini-1.5-pro',
        name: 'gemini-1.5-pro',
        displayName: 'Gemini 1.5 Pro',
        provider: 'google-ai',
        providerType: 'cloud',
        capabilities: ['chat', 'reasoning', 'coding', 'multimodal', 'vision', 'function-calling'],
        contextWindow: 2097152,
        maxOutputTokens: 8192,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
        isDefault: true,
      },
      {
        id: 'gemini-1.5-flash',
        name: 'gemini-1.5-flash',
        displayName: 'Gemini 1.5 Flash',
        provider: 'google-ai',
        providerType: 'cloud',
        capabilities: ['chat', 'reasoning', 'coding', 'multimodal', 'vision', 'function-calling'],
        contextWindow: 1048576,
        maxOutputTokens: 8192,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
      },
      {
        id: 'gemini-1.5-flash-8b',
        name: 'gemini-1.5-flash-8b',
        displayName: 'Gemini 1.5 Flash 8B',
        provider: 'google-ai',
        providerType: 'cloud',
        capabilities: ['chat', 'coding', 'multimodal'],
        contextWindow: 1048576,
        maxOutputTokens: 8192,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
      },
      {
        id: 'text-embedding-004',
        name: 'text-embedding-004',
        displayName: 'Text Embedding 004',
        provider: 'google-ai',
        providerType: 'cloud',
        capabilities: ['embeddings'],
        contextWindow: 2048,
        maxOutputTokens: 0,
        pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
        status: 'available',
      },
    ];
  }

  private getHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
    };
  }

  private getUrl(endpoint: string): string {
    return `${this.config.baseUrl}${endpoint}`;
  }

  private mapModel(m: any): ModelInfo {
    return {
      id: m.name?.replace('models/', '') || '',
      name: m.name?.replace('models/', '') || '',
      displayName: m.displayName || m.name || '',
      provider: 'google-ai',
      providerType: 'cloud',
      capabilities: m.supportedGenerationMethods?.includes('generateContent') ? ['chat', 'completion'] : [],
      contextWindow: m.inputTokenLimit || 0,
      maxOutputTokens: m.outputTokenLimit || 0,
      pricing: { input: 0, output: 0, currency: 'USD', unit: 'free' },
      status: 'available',
    };
  }

  async chatCompletion(request: ChatCompletionRequest, options?: ProviderRequestOptions): Promise<ChatCompletionResponse> {
    const startTime = Date.now();
    try {
      const apiKey = await this.getApiKey();
      if (!apiKey) {
        throw new Error('Google AI API key not configured');
      }

      const response = await this.makeRequest<any>(
        this.getUrl(`/models/${request.model}:generateContent`),
        {
          method: 'POST',
          headers: {
            ...this.getHeaders(),
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            contents: request.messages.map(msg => ({
              role: msg.role === 'assistant' ? 'model' : 'user',
              parts: [{ text: msg.content }],
            })),
            generationConfig: {
              temperature: request.temperature ?? 0.7,
              topP: request.topP ?? 1,
              topK: 40,
              maxOutputTokens: request.maxTokens ?? 8192,
            },
            safetySettings: [
              { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
              { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
              { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
              { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
            ],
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
        throw new Error('Google AI API key not configured');
      }

      const response = await fetch(this.getUrl(`/models/${request.model}:streamGenerateContent?key=${apiKey}`), {
        method: 'POST',
        headers: {
          ...this.getHeaders(),
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: request.messages.map(msg => ({
            role: msg.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: msg.content }],
          })),
          generationConfig: {
            temperature: request.temperature ?? 0.7,
            topP: request.topP ?? 1,
            topK: 40,
            maxOutputTokens: request.maxTokens ?? 8192,
          },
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
          if (line.trim()) {
            try {
              const parsed: GoogleStreamChunk = JSON.parse(line);
              const text = parsed.candidates[0]?.content?.parts[0]?.text;
              if (text) {
                callbacks.onChunk?.(text);
              }
            } catch (e) {
              // Ignore parse errors
            }
          }
        }
      }

      this.updateHealth('healthy', Date.now() - startTime);
      callbacks.onComplete?.({ promptTokens: 0, completionTokens: 0, totalTokens: 0 });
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
        throw new Error('Google AI API key not configured');
      }

      const inputs = Array.isArray(request.input) ? request.input : [request.input];
      const embeddings: number[][] = [];

      for (const input of inputs) {
        const response = await this.makeRequest<GoogleEmbeddingResponse>(
          this.getUrl(`/models/${request.model}:embedContent`),
          {
            method: 'POST',
            headers: {
              ...this.getHeaders(),
              'x-goog-api-key': apiKey,
            },
            body: JSON.stringify({
              model: request.model,
              content: { parts: [{ text: input }] },
            }),
          },
          options
        );
        embeddings.push(response.embedding.values);
      }

      this.updateHealth('healthy', Date.now() - startTime);

      return {
        object: 'list',
        data: embeddings.map((embedding, index) => ({
          object: 'embedding',
          index,
          embedding,
        })),
        model: request.model,
        usage: {
          promptTokens: inputs.join(' ').length,
          completionTokens: 0,
          totalTokens: inputs.join(' ').length,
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
      const response = await fetch(`${this.config.baseUrl}/models?key=${apiKey}`, {
        method: 'GET',
        headers: this.getHeaders(),
        signal: AbortSignal.timeout(5000),
      });

      if (response.ok) {
        this.updateHealth('healthy', Date.now() - start);
      } else {
        this.updateHealth('degraded', Date.now() - start, new Error(`HTTP ${response.status}`));
      }
      return this.health;
    } catch (error) {
      this.updateHealth('down', 0, error as Error);
      return this.health;
    }
  }

  private mapChatResponse(response: GoogleChatResponse): ChatCompletionResponse {
    const candidate = response.candidates[0];
    const text = candidate.content.parts.map(p => p.text).join('');

    return {
      id: `chatcmpl-${Date.now()}`,
      object: 'chat.completion',
      created: Math.floor(Date.now() / 1000),
      model: 'gemini',
      choices: [{
        index: 0,
        message: {
          role: 'assistant',
          content: text,
        },
        finishReason: candidate.finishReason === 'MAX_TOKENS' ? 'length' : 'stop',
      }],
      usage: {
        promptTokens: response.usageMetadata?.promptTokenCount || 0,
        completionTokens: response.usageMetadata?.candidatesTokenCount || 0,
        totalTokens: response.usageMetadata?.totalTokenCount || 0,
      },
    };
  }
}