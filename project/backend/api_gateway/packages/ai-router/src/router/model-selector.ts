/**
 * Model Selector - Smart routing logic
 * Selects best model based on task, cost, latency, and availability
 */

import { providerRegistry, ProviderRegistryImpl } from '../providers/registry';
import { BaseProvider } from '../providers/base';
import {
  ModelInfo,
  ModelCapability,
  RoutingDecision,
  RoutingOptions,
  CostEstimate,
  ProviderHealth,
} from '@future-os/ai-router/types';

export class ModelSelector {
  private registry: ProviderRegistryImpl;
  private defaultOptions: RoutingOptions = {
    taskType: 'general',
    priority: 'balanced',
    fallbackEnabled: true,
  };

  constructor(registry: ProviderRegistryImpl = providerRegistry) {
    this.registry = registry;
  }

  setDefaultOptions(options: Partial<RoutingOptions>): void {
    this.defaultOptions = { ...this.defaultOptions, ...options };
  }

  async selectModel(options: RoutingOptions): Promise<RoutingDecision> {
    const mergedOptions = { ...this.defaultOptions, ...options };
    const capability = this.inferCapability(mergedOptions.taskType);

    // Get best provider for the capability
    const best = await this.registry.getBestProvider(capability, {
      priority: mergedOptions.priority,
      maxCost: mergedOptions.maxCost,
      maxLatency: mergedOptions.maxLatency,
    });

    if (!best) {
      throw new Error(`No available provider for capability: ${capability}`);
    }

    const { provider, model } = best;
    const health = await provider.getHealth();

    // Get fallback providers
    const fallbacks = await this.getFallbackProviders(capability, mergedOptions, provider.getName());

    return {
      provider: provider.getName(),
      model: model.id,
      reason: this.generateReason(model, mergedOptions, health),
      confidence: this.calculateConfidence(model, health),
      fallback: fallbacks,
      estimatedCost: this.estimateCost(model, mergedOptions),
      estimatedLatency: health.latency,
    };
  }

  private inferCapability(taskType: string): ModelCapability {
    const capabilityMap: Record<string, ModelCapability> = {
      'chat': 'chat',
      'reasoning': 'reasoning',
      'coding': 'coding',
      'vision': 'vision',
      'embeddings': 'embeddings',
      'general': 'chat',
      'function-calling': 'function-calling',
      'multimodal': 'multimodal',
    };
    return capabilityMap[taskType] || 'chat';
  }

  private async getFallbackProviders(
    capability: ModelCapability,
    options: RoutingOptions,
    excludeProvider: string
  ): Promise<string[]> {
    const candidates = await this.registry.getModelsByCapability(capability);
    return candidates
      .filter(c => c.provider !== excludeProvider)
      .filter(c => {
        if (options.maxCost && c.model.pricing.input > options.maxCost!) return false;
        if (options.maxLatency && (c.model.health?.latency || 0) > options.maxLatency!) return false;
        return true;
      })
      .slice(0, 3)
      .map(c => c.provider);
  }

  private generateReason(model: ModelInfo, options: RoutingOptions, health: ProviderHealth): string {
    const reasons: string[] = [];

    reasons.push(`${model.provider} (${model.displayName})`);
    reasons.push(`${model.capabilities.join(', ')}`);

    if (health.status === 'healthy') {
      reasons.push(`healthy (${health.latency}ms latency)`);
    } else if (health.status === 'degraded') {
      reasons.push(`degraded (${health.latency}ms)`);
    }

    switch (options.priority) {
      case 'speed':
        reasons.push('optimized for speed');
        break;
      case 'quality':
        reasons.push('optimized for quality');
        break;
      case 'cost':
        reasons.push(`free tier (${model.pricing.unit})`);
        break;
      case 'balanced':
      default:
        reasons.push('balanced priority');
        break;
    }

    return reasons.join(' | ');
  }

  private calculateConfidence(model: ModelInfo, health: ProviderHealth): number {
    let confidence = 80; // Base confidence

    // Health impact
    if (health.status === 'healthy') confidence += 15;
    else if (health.status === 'degraded') confidence += 5;
    else confidence -= 30;

    // Uptime impact
    confidence += Math.min(health.uptime / 10, 5);

    // Error rate impact
    confidence -= health.errorRate * 20;

    // Model capabilities bonus
    confidence += Math.min(model.capabilities.length * 2, 10);

    return Math.max(0, Math.min(100, Math.round(confidence)));
  }

  private estimateCost(model: ModelInfo, options: RoutingOptions): number {
    // Estimate for 1000 input + 500 output tokens
    const inputTokens = 1000;
    const outputTokens = 500;

    const inputCost = (inputTokens / 1000000) * model.pricing.input;
    const outputCost = (outputTokens / 1000000) * model.pricing.output;

    return inputCost + outputCost;
  }

  // Get all available models for a capability
  async getAvailableModels(capability: ModelCapability): Promise<ModelInfo[]> {
    const candidates = await this.registry.getModelsByCapability(capability);
    return candidates.map(c => c.model);
  }

  // Get cost comparison for all providers
  async getCostComparison(capability: ModelCapability, inputTokens: number = 1000, outputTokens: number = 500): Promise<CostEstimate[]> {
    const candidates = await this.registry.getModelsByCapability(capability);
    return candidates.map(c => ({
      provider: c.provider,
      model: c.model.id,
      inputTokens,
      outputTokens,
      estimatedCost: (inputTokens / 1000000) * c.model.pricing.input + (outputTokens / 1000000) * c.model.pricing.output,
      currency: c.model.pricing.currency,
    })).sort((a, b) => a.estimatedCost - b.estimatedCost);
  }
}

// Singleton instance
export const modelSelector = new ModelSelector();