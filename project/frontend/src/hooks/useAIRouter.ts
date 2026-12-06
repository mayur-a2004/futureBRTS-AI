// 🤖 useAIRouter Hook — React hook for AI Router integration

import { useState, useEffect, useCallback } from 'react';
import { aiRouterApi, ModelInfo, RoutingOptions, RoutingDecision, CostEstimate, ProviderHealth, Recommendation, ProviderInfo } from '../api/aiRouter.api';

export interface UseAIRouterReturn {
  // Models
  models: ModelInfo[];
  modelsByProvider: Record<string, ModelInfo[]>;
  modelsByCapability: Record<string, ModelInfo[]>;
  loadingModels: boolean;
  error: string | null;
  refreshModels: () => Promise<void>;

  // Chat
  chatCompletion: (request: Parameters<typeof aiRouterApi.chatCompletion>[0]) => Promise<Awaited<ReturnType<typeof aiRouterApi.chatCompletion>>>;
  streamChatCompletion: (request: Parameters<typeof aiRouterApi.streamChatCompletion>[0]) => Promise<Awaited<ReturnType<typeof aiRouterApi.streamChatCompletion>>>;

  // Routing
  getRoutingDecision: (options: RoutingOptions) => Promise<RoutingDecision>;

  // Cost
  getCostComparison: (capability: string, inputTokens?: number, outputTokens?: number) => Promise<CostEstimate[]>;
  getCheapestModel: (capability: string) => Promise<CostEstimate | null>;
  costSummary: Awaited<ReturnType<typeof aiRouterApi.getCostSummary>>;
  loadingCostSummary: boolean;
  refreshCostSummary: (periodMs?: number) => Promise<void>;

  // Health
  health: Record<string, ProviderHealth>;
  loadingHealth: boolean;
  refreshHealth: () => Promise<void>;
  recommendations: Recommendation[];
  loadingRecommendations: boolean;
  refreshRecommendations: () => Promise<void>;

  // Providers
  providers: ProviderInfo[];
  loadingProviders: boolean;
  refreshProviders: () => Promise<void>;

  // Embeddings
  embeddings: (request: Parameters<typeof aiRouterApi.embeddings>[0]) => Promise<Awaited<ReturnType<typeof aiRouterApi.embeddings>>>;
}

export function useAIRouter(token?: string): UseAIRouterReturn {
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [modelsByProvider, setModelsByProvider] = useState<Record<string, ModelInfo[]>>({});
  const [modelsByCapability, setModelsByCapability] = useState<Record<string, ModelInfo[]>>({});
  const [loadingModels, setLoadingModels] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [health, setHealth] = useState<Record<string, ProviderHealth>>({});
  const [loadingHealth, setLoadingHealth] = useState(false);

  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [loadingRecommendations, setLoadingRecommendations] = useState(false);

  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [loadingProviders, setLoadingProviders] = useState(false);

  const [costSummary, setCostSummary] = useState<any>(null);
  const [loadingCostSummary, setLoadingCostSummary] = useState(false);

  const refreshModels = useCallback(async () => {
    setLoadingModels(true);
    setError(null);
    try {
      const [allModels, byProvider] = await Promise.all([
        aiRouterApi.getModels(token),
        aiRouterApi.getModelsByProvider(token),
      ]);
      setModels(allModels);
      setModelsByProvider(byProvider);

      // Group by capability
      const capabilities = ['chat', 'reasoning', 'coding', 'vision', 'embeddings', 'function-calling', 'multimodal', 'multilingual'];
      const byCapability: Record<string, ModelInfo[]> = {};
      for (const cap of capabilities) {
        byCapability[cap] = allModels.filter(m => m.capabilities.includes(cap) && m.status === 'available');
      }
      setModelsByCapability(byCapability);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load models');
    } finally {
      setLoadingModels(false);
    }
  }, [token]);

  const refreshHealth = useCallback(async () => {
    setLoadingHealth(true);
    try {
      const healthData = await aiRouterApi.getHealth(token);
      setHealth(healthData);
    } catch (err) {
      console.error('Failed to load health:', err);
    } finally {
      setLoadingHealth(false);
    }
  }, [token]);

  const refreshRecommendations = useCallback(async () => {
    setLoadingRecommendations(true);
    try {
      const recs = await aiRouterApi.getRecommendations(token);
      setRecommendations(recs);
    } catch (err) {
      console.error('Failed to load recommendations:', err);
    } finally {
      setLoadingRecommendations(false);
    }
  }, [token]);

  const refreshProviders = useCallback(async () => {
    setLoadingProviders(true);
    try {
      const provs = await aiRouterApi.getProviders(token);
      setProviders(provs);
    } catch (err) {
      console.error('Failed to load providers:', err);
    } finally {
      setLoadingProviders(false);
    }
  }, [token]);

  const refreshCostSummary = useCallback(async (periodMs?: number) => {
    setLoadingCostSummary(true);
    try {
      const summary = await aiRouterApi.getCostSummary(periodMs, token);
      setCostSummary(summary);
    } catch (err) {
      console.error('Failed to load cost summary:', err);
    } finally {
      setLoadingCostSummary(false);
    }
  }, [token]);

  // Load initial data
  useEffect(() => {
    refreshModels();
    refreshHealth();
    refreshRecommendations();
    refreshProviders();
    refreshCostSummary();
  }, [refreshModels, refreshHealth, refreshRecommendations, refreshProviders, refreshCostSummary]);

  return {
    // Models
    models,
    modelsByProvider,
    modelsByCapability,
    loadingModels,
    error,
    refreshModels,

    // Chat
    chatCompletion: (request) => aiRouterApi.chatCompletion(request, token),
    streamChatCompletion: (request) => aiRouterApi.streamChatCompletion(request, token),

    // Routing
    getRoutingDecision: (options) => aiRouterApi.getRoutingDecision(options, token),

    // Cost
    getCostComparison: (capability, inputTokens, outputTokens) => aiRouterApi.getCostComparison(capability, inputTokens, outputTokens, token),
    getCheapestModel: (capability) => aiRouterApi.getCheapestModel(capability, token),
    costSummary,
    loadingCostSummary,
    refreshCostSummary,

    // Health
    health,
    loadingHealth,
    refreshHealth,
    recommendations,
    loadingRecommendations,
    refreshRecommendations,

    // Providers
    providers,
    loadingProviders,
    refreshProviders,

    // Embeddings
    embeddings: (request) => aiRouterApi.embeddings(request, token),
  };
}