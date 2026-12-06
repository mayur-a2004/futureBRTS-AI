// 🤖 AI Router API — Frontend wrapper for AI Router service

const BASE_URL = '/api/trpc/aiRouter';

const authHeaders = (token?: string | null) => {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token && token !== 'null' && token !== 'undefined') {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
};

const handleRes = async (res: Response) => {
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'API request failed');
  }
  return data.result?.data || data.result || data;
};

// Types
export interface ModelInfo {
  id: string;
  name: string;
  displayName: string;
  provider: string;
  providerType: 'cloud' | 'local';
  capabilities: string[];
  contextWindow: number;
  maxOutputTokens: number;
  pricing: {
    input: number;
    output: number;
    currency: string;
    unit: string;
  };
  status: 'available' | 'beta' | 'deprecated' | 'unavailable';
  isDefault?: boolean;
  health?: {
    status: 'healthy' | 'degraded' | 'down';
    latency: number;
    uptime: number;
    lastCheck: string;
    errorRate: number;
  };
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  name?: string;
  toolCalls?: Array<{
    id: string;
    type: 'function';
    function: {
      name: string;
      arguments: string;
    };
  }>;
  toolCallId?: string;
}

export interface RoutingOptions {
  taskType?: 'chat' | 'reasoning' | 'coding' | 'vision' | 'embeddings' | 'general';
  priority?: 'speed' | 'quality' | 'cost' | 'balanced';
  maxCost?: number;
  maxLatency?: number;
  requiredCapabilities?: string[];
  preferredProviders?: string[];
  excludedProviders?: string[];
  fallbackEnabled?: boolean;
}

export interface ChatCompletionRequest {
  messages: ChatMessage[];
  model?: string;
  temperature?: number;
  topP?: number;
  maxTokens?: number;
  stream?: boolean;
  tools?: Array<{
    type: 'function';
    function: {
      name: string;
      description: string;
      parameters: Record<string, unknown>;
    };
  }>;
  toolChoice?: 'auto' | 'none' | { type: 'function'; function: { name: string } };
  routingOptions?: RoutingOptions;
}

export interface ChatCompletionResponse {
  message: {
    id: string;
    role: string;
    content: string;
    toolCalls?: Array<{
      id: string;
      type: 'function';
      function: {
        name: string;
        arguments: string;
      };
    }>;
  };
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    estimatedCost?: number;
  };
  model: string;
  routing?: {
    provider: string;
    model: string;
    reason: string;
    confidence: number;
    fallback?: string[];
    estimatedCost: number;
    estimatedLatency: number;
  };
}

export interface RoutingDecision {
  provider: string;
  model: string;
  reason: string;
  confidence: number;
  fallback?: string[];
  estimatedCost: number;
  estimatedLatency: number;
}

export interface CostEstimate {
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  estimatedCost: number;
  currency: string;
}

export interface ProviderHealth {
  status: 'healthy' | 'degraded' | 'down';
  latency: number;
  uptime: number;
  lastCheck: string;
  errorRate: number;
}

export interface ProviderInfo {
  name: string;
  type: 'cloud' | 'local';
  baseUrl: string;
  models: string[];
}

export interface CostSummary {
  totalCost: number;
  currency: string;
  totalRequests: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  averageCostPerRequest: number;
  byProvider: Record<string, {
    cost: number;
    requests: number;
    inputTokens: number;
    outputTokens: number;
  }>;
  byModel: Record<string, {
    cost: number;
    requests: number;
  }>;
  byTaskType: Record<string, {
    cost: number;
    requests: number;
  }>;
}

export interface Recommendation {
  provider: string;
  status: string;
  recommendation: string;
  priority: 'high' | 'medium' | 'low';
}

export const aiRouterApi = {
  // Get all available models
  getModels: async (token?: string): Promise<ModelInfo[]> => {
    const res = await fetch(`${BASE_URL}.getModels`, {
      headers: authHeaders(token),
    });
    return handleRes(res);
  },

  // Get models grouped by provider
  getModelsByProvider: async (token?: string): Promise<Record<string, ModelInfo[]>> => {
    const res = await fetch(`${BASE_URL}.getModelsByProvider`, {
      headers: authHeaders(token),
    });
    return handleRes(res);
  },

  // Get models by capability
  getModelsByCapability: async (capability: string, token?: string): Promise<ModelInfo[]> => {
    const res = await fetch(`${BASE_URL}.getModelsByCapability?input=${encodeURIComponent(JSON.stringify({ capability }))}`, {
      headers: authHeaders(token),
    });
    return handleRes(res);
  },

  // Chat completion with automatic model selection
  chatCompletion: async (request: ChatCompletionRequest, token?: string): Promise<ChatCompletionResponse> => {
    const res = await fetch(`${BASE_URL}.chatCompletion`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(request),
    });
    return handleRes(res);
  },

  // Streaming chat completion
  streamChatCompletion: async (request: ChatCompletionRequest, token?: string): Promise<{ streamId: string; message: ChatCompletionResponse['message']; usage?: ChatCompletionResponse['usage']; model: string; routing?: ChatCompletionResponse['routing'] }> => {
    const res = await fetch(`${BASE_URL}.streamChatCompletion`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(request),
    });
    return handleRes(res);
  },

  // Get routing decision without executing
  getRoutingDecision: async (options: RoutingOptions, token?: string): Promise<RoutingDecision> => {
    const res = await fetch(`${BASE_URL}.getRoutingDecision?input=${encodeURIComponent(JSON.stringify(options))}`, {
      headers: authHeaders(token),
    });
    return handleRes(res);
  },

  // Get cost comparison for a capability
  getCostComparison: async (capability: string, inputTokens?: number, outputTokens?: number, token?: string): Promise<CostEstimate[]> => {
    const params = new URLSearchParams();
    params.append('input', JSON.stringify({ capability, inputTokens, outputTokens }));
    const res = await fetch(`${BASE_URL}.getCostComparison?${params.toString()}`, {
      headers: authHeaders(token),
    });
    return handleRes(res);
  },

  // Get cheapest model for a capability
  getCheapestModel: async (capability: string, token?: string): Promise<CostEstimate | null> => {
    const res = await fetch(`${BASE_URL}.getCheapestModel?input=${encodeURIComponent(JSON.stringify({ capability }))}`, {
      headers: authHeaders(token),
    });
    return handleRes(res);
  },

  // Get health status of all providers
  getHealth: async (token?: string): Promise<Record<string, ProviderHealth>> => {
    const res = await fetch(`${BASE_URL}.getHealth`, {
      headers: authHeaders(token),
    });
    return handleRes(res);
  },

  // Get provider recommendations
  getRecommendations: async (token?: string): Promise<Recommendation[]> => {
    const res = await fetch(`${BASE_URL}.getRecommendations`, {
      headers: authHeaders(token),
    });
    return handleRes(res);
  },

  // Get cost summary
  getCostSummary: async (periodMs?: number, token?: string): Promise<CostSummary> => {
    const params = new URLSearchParams();
    if (periodMs) params.append('input', JSON.stringify({ periodMs }));
    const res = await fetch(`${BASE_URL}.getCostSummary?${params.toString()}`, {
      headers: authHeaders(token),
    });
    return handleRes(res);
  },

  // Set budget for a provider/model
  setBudget: async (key: string, limit: number, period: 'daily' | 'weekly' | 'monthly', token?: string): Promise<{ success: boolean }> => {
    const res = await fetch(`${BASE_URL}.setBudget`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ key, limit, period }),
    });
    return handleRes(res);
  },

  // Get all registered providers
  getProviders: async (token?: string): Promise<ProviderInfo[]> => {
    const res = await fetch(`${BASE_URL}.getProviders`, {
      headers: authHeaders(token),
    });
    return handleRes(res);
  },

  // Embeddings
  embeddings: async (request: {
    model: string;
    input: string | string[];
    encodingFormat?: 'float' | 'base64';
    dimensions?: number;
    routingOptions?: RoutingOptions;
  }, token?: string): Promise<{
    embeddings: number[][];
    usage: { promptTokens: number; completionTokens: number; totalTokens: number };
    model: string;
  }> => {
    const res = await fetch(`${BASE_URL}.embeddings`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(request),
    });
    return handleRes(res);
  },
};