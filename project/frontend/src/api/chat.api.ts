// 💬 Chat API — Frontend wrapper using AI Router

import { aiRouterApi, ModelInfo, ChatMessage, RoutingOptions, ChatCompletionResponse } from './aiRouter.api';

const BASE_URL = '/api/future-education';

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

// Convert Minerva chat format to AI Router format
const convertToAIRouterMessages = (messages: Array<{ role: string; content: string; toolCalls?: any }>): ChatMessage[] => {
  return messages.map(msg => ({
    role: msg.role as 'system' | 'user' | 'assistant' | 'tool',
    content: msg.content,
    toolCalls: msg.toolCalls,
  }));
};

export const chatApi = {
  // Get available models for chat
  getModels: async (token?: string): Promise<ModelInfo[]> => {
    return aiRouterApi.getModels(token);
  },

  // Get models by capability
  getModelsByCapability: async (capability: string, token?: string): Promise<ModelInfo[]> => {
    return aiRouterApi.getModelsByCapability(capability, token);
  },

  // Send chat message using AI Router
  sendMessage: async (
    token: string,
    sessionId: string,
    message: string,
    options?: {
      model?: string;
      temperature?: number;
      topP?: number;
      maxTokens?: number;
      routingOptions?: RoutingOptions;
      attachments?: Array<{
        type: 'image' | 'pdf' | 'document' | 'code' | 'audio' | 'video';
        url: string;
        name: string;
        size: number;
        mimeType: string;
        ocrText?: string;
      }>;
    }
  ): Promise<{
    message: ChatCompletionResponse['message'];
    usage?: ChatCompletionResponse['usage'];
    model: string;
    routing?: ChatCompletionResponse['routing'];
  }> => {
    // First, get chat history to build context
    const historyRes = await fetch(`${BASE_URL}/chat/session/${sessionId}`, {
      headers: authHeaders(token),
    });
    const historyData = await historyRes.json();
    const historyMessages = historyData?.messages || [];

    // Build messages array with history
    const messages: ChatMessage[] = [
      // System prompt based on user persona
      { role: 'system', content: 'You are Minerva, an AI tutor for FutureBRTS. Be helpful, encouraging, and educational.' },
      ...historyMessages.slice(-10).map((msg: any) => ({
        role: msg.role.toLowerCase() as 'user' | 'assistant' | 'system',
        content: msg.content,
      })),
      { role: 'user', content: message },
    ];

    const request = {
      messages,
      model: options?.model,
      temperature: options?.temperature ?? 0.7,
      topP: options?.topP ?? 1,
      maxTokens: options?.maxTokens ?? 4096,
      routingOptions: options?.routingOptions,
    };

    return aiRouterApi.chatCompletion(request, token);
  },

  // Streaming chat message
  streamMessage: async (
    token: string,
    sessionId: string,
    message: string,
    options?: {
      model?: string;
      temperature?: number;
      topP?: number;
      maxTokens?: number;
      routingOptions?: RoutingOptions;
      onChunk?: (chunk: string) => void;
      onComplete?: (usage: any) => void;
      onError?: (error: Error) => void;
    }
  ): Promise<{ streamId: string }> => {
    // Get chat history
    const historyRes = await fetch(`${BASE_URL}/chat/session/${sessionId}`, {
      headers: authHeaders(token),
    });
    const historyData = await historyRes.json();
    const historyMessages = historyData?.messages || [];

    const messages: ChatMessage[] = [
      { role: 'system', content: 'You are Minerva, an AI tutor for FutureBRTS. Be helpful, encouraging, and educational.' },
      ...historyMessages.slice(-10).map((msg: any) => ({
        role: msg.role.toLowerCase() as 'user' | 'assistant' | 'system',
        content: msg.content,
      })),
      { role: 'user', content: message },
    ];

    const request = {
      messages,
      model: options?.model,
      temperature: options?.temperature ?? 0.7,
      topP: options?.topP ?? 1,
      maxTokens: options?.maxTokens ?? 4096,
      routingOptions: options?.routingOptions,
    };

    // For now, use non-streaming and simulate streaming
    // In production, this would connect to an SSE endpoint
    const response = await aiRouterApi.chatCompletion(request, token);

    // Simulate streaming by calling onChunk
    if (options?.onChunk && response.message.content) {
      const words = response.message.content.split(' ');
      for (const word of words) {
        options.onChunk(word + ' ');
        await new Promise(resolve => setTimeout(resolve, 50));
      }
    }

    if (options?.onComplete && response.usage) {
      options.onComplete(response.usage);
    }

    return { streamId: `stream_${Date.now()}` };
  },

  // Get routing decision for a task
  getRoutingDecision: async (options: RoutingOptions, token?: string) => {
    return aiRouterApi.getRoutingDecision(options, token);
  },

  // Get cost comparison
  getCostComparison: async (capability: string, inputTokens?: number, outputTokens?: number, token?: string) => {
    return aiRouterApi.getCostComparison(capability, inputTokens, outputTokens, token);
  },

  // Get cheapest model
  getCheapestModel: async (capability: string, token?: string) => {
    return aiRouterApi.getCheapestModel(capability, token);
  },

  // Get provider health
  getHealth: async (token?: string) => {
    return aiRouterApi.getHealth(token);
  },

  // Get recommendations
  getRecommendations: async (token?: string) => {
    return aiRouterApi.getRecommendations(token);
  },

  // Legacy endpoints (for backward compatibility)
  sendChat: async (token: string, message: string, session_id?: string, chat_session_id?: string, deep_study?: boolean, forceRoadmap?: boolean, file_url?: string, file_type?: string, response_mode?: string, subject?: string) => {
    const res = await fetch(`${BASE_URL}/chat`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ message, session_id, chat_session_id, deep_study, forceRoadmap, file_url, file_type, response_mode, subject }),
    });
    return handleRes(res);
  },

  logMessageFeedback: async (token: string, messageId: string, type: 'up' | 'down', sessionId: string) => {
    const res = await fetch(`${BASE_URL}/chat/message/${messageId}/feedback`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ type, sessionId }),
    });
    return handleRes(res);
  },

  getChatHistory: async (token: string, limit = 30) => {
    const res = await fetch(`${BASE_URL}/chat/history?limit=${limit}`, { headers: authHeaders(token) });
    return handleRes(res);
  },

  getChatSessions: async (token: string) => {
    const res = await fetch(`${BASE_URL}/chat/sessions`, { headers: authHeaders(token) });
    return handleRes(res);
  },

  createChatSession: async (token: string, title?: string) => {
    const res = await fetch(`${BASE_URL}/chat/session`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ title }),
    });
    return handleRes(res);
  },

  getChatSessionMessages: async (token: string, sessionId: string) => {
    const res = await fetch(`${BASE_URL}/chat/session/${sessionId}`, { headers: authHeaders(token) });
    return handleRes(res);
  },

  renameChatSession: async (token: string, sessionId: string, title: string) => {
    const res = await fetch(`${BASE_URL}/chat/session/${sessionId}`, {
      method: 'PUT',
      headers: authHeaders(token),
      body: JSON.stringify({ title }),
    });
    return handleRes(res);
  },

  deleteChatSession: async (token: string, sessionId: string) => {
    const res = await fetch(`${BASE_URL}/chat/session/${sessionId}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    });
    return handleRes(res);
  },

  togglePinChatSession: async (token: string, sessionId: string) => {
    const res = await fetch(`${BASE_URL}/chat/session/${sessionId}/pin`, {
      method: 'PUT',
      headers: authHeaders(token),
    });
    return handleRes(res);
  },
};