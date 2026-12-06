/**
 * Core Types for AI Router
 * Supports 15 cloud providers + 4 local frameworks
 */

export type ProviderType = 'cloud' | 'local';
export type ModelCapability = 'chat' | 'completion' | 'embeddings' | 'vision' | 'reasoning' | 'coding' | 'function-calling' | 'multimodal' | 'multilingual';

export interface ModelInfo {
  id: string;
  name: string;
  displayName: string;
  provider: string;
  providerType: ProviderType;
  capabilities: ModelCapability[];
  contextWindow: number;
  maxOutputTokens: number;
  pricing: {
    input: number;      // per 1M tokens
    output: number;     // per 1M tokens
    currency: string;
    unit: string;       // '1M tokens' | 'free'
  };
  status: 'available' | 'beta' | 'deprecated' | 'unavailable';
  isDefault?: boolean;
  health?: ProviderHealth;
}

export interface ProviderHealth {
  status: 'healthy' | 'degraded' | 'down';
  latency: number;      // ms
  uptime: number;       // percentage
  lastCheck: Date;
  errorRate: number;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool' | 'function';
  content: string;
  name?: string;
  toolCalls?: ToolCall[];
  toolCallId?: string;
}

export interface ToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface ChatCompletionRequest {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  topP?: number;
  maxTokens?: number;
  stream?: boolean;
  tools?: ToolDefinition[];
  toolChoice?: 'auto' | 'none' | { type: 'function'; function: { name: string } };
  user?: string;
  metadata?: Record<string, unknown>;
}

export interface ToolDefinition {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface ChatCompletionResponse {
  id: string;
  object: 'chat.completion' | 'chat.completion.chunk';
  created: number;
  model: string;
  choices: ChatChoice[];
  usage?: TokenUsage;
  systemFingerprint?: string;
}

export interface ChatChoice {
  index: number;
  message: ChatMessage;
  delta?: ChatMessage;
  finishReason: 'stop' | 'length' | 'tool_calls' | 'content_filter' | null;
  logprobs?: unknown;
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCost?: number;
}

export interface EmbeddingRequest {
  model: string;
  input: string | string[];
  encodingFormat?: 'float' | 'base64';
  dimensions?: number;
  user?: string;
}

export interface EmbeddingResponse {
  object: 'list';
  data: EmbeddingData[];
  model: string;
  usage: TokenUsage;
}

export interface EmbeddingData {
  object: 'embedding';
  index: number;
  embedding: number[];
}

export interface ModelListResponse {
  object: 'list';
  data: ModelInfo[];
}

export interface HealthCheckResponse {
  provider: string;
  status: 'healthy' | 'degraded' | 'down';
  latency: number;
  modelsAvailable: number;
  lastCheck: Date;
  details?: Record<string, unknown>;
}

export interface ProviderConfig {
  name: string;
  type: ProviderType;
  baseUrl: string;
  apiKey?: string;
  apiKeyEnv?: string;
  models: string[];
  defaultModel?: string;
  rateLimit?: {
    requestsPerMinute: number;
    tokensPerMinute: number;
  };
  timeout?: number;
  retryAttempts?: number;
  healthCheckInterval?: number;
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

export interface RoutingOptions {
  taskType: 'chat' | 'reasoning' | 'coding' | 'vision' | 'embeddings' | 'general';
  priority: 'speed' | 'quality' | 'cost' | 'balanced';
  maxCost?: number;
  maxLatency?: number;
  requiredCapabilities?: ModelCapability[];
  preferredProviders?: string[];
  excludedProviders?: string[];
  fallbackEnabled?: boolean;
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

export interface ProviderRequestOptions {
  timeout?: number;
  retryAttempts?: number;
  signal?: AbortSignal;
}

export interface ProviderStreamCallbacks {
  onChunk?: (chunk: string) => void;
  onToolCall?: (toolCall: unknown) => void;
  onComplete?: (usage: TokenUsage) => void;
  onError?: (error: Error) => void;
}