/**
 * Provider Registry
 * Manages registration and discovery of all AI providers
 */

import { BaseProvider, ProviderRegistry } from './base';
import { ModelInfo, ProviderConfig, ProviderHealth, ModelCapability } from '@future-os/ai-router/types';

export class ProviderRegistryImpl implements ProviderRegistry {
  private providers: Map<string, BaseProvider> = new Map();
  private healthCheckInterval: NodeJS.Timeout | null = null;
  private healthCheckIntervalMs: number = 60000;

  register(provider: BaseProvider): void {
    const name = provider.getName();
    if (this.providers.has(name)) {
      console.warn(`Provider ${name} already registered, replacing`);
    }
    this.providers.set(name, provider);
    console.log(`[ProviderRegistry] Registered provider: ${name} (${provider.getType()})`);
  }

  unregister(name: string): void {
    const provider = this.providers.get(name);
    if (provider) {
      this.providers.delete(name);
      console.log(`[ProviderRegistry] Unregistered provider: ${name}`);
    }
  }

  get(name: string): BaseProvider | undefined {
    return this.providers.get(name);
  }

  getAll(): BaseProvider[] {
    return Array.from(this.providers.values());
  }

  getByType(type: 'cloud' | 'local'): BaseProvider[] {
    return this.getAll().filter(p => p.getType() === type);
  }

  async getByCapability(capability: string): Promise<BaseProvider[]> {
    const providers = this.getAll();
    const results: BaseProvider[] = [];

    for (const provider of providers) {
      try {
        const models = await provider.getModels();
        if (models.some(m => m.capabilities.includes(capability as any))) {
          results.push(provider);
        }
      } catch (error) {
        // Skip providers that fail
      }
    }

    return results;
  }

  // Health check management
  startHealthChecks(intervalMs: number = 60000): void {
    this.healthCheckIntervalMs = intervalMs;
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }
    this.healthCheckInterval = setInterval(async () => {
      await this.runHealthChecks();
    }, intervalMs);
    console.log(`[ProviderRegistry] Started health checks every ${intervalMs}ms`);
  }

  stopHealthChecks(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
      console.log('[ProviderRegistry] Stopped health checks');
    }
  }

  async runHealthChecks(): Promise<void> {
    const providers = this.getAll();
    await Promise.allSettled(
      providers.map(async (provider) => {
        try {
          await provider.checkHealth();
        } catch (error) {
          console.error(`[ProviderRegistry] Health check failed for ${provider.getName()}:`, error);
        }
      })
    );
  }

  async getAllModels(): Promise<ModelInfo[]> {
    const allModels: ModelInfo[] = [];
    for (const provider of this.getAll()) {
      try {
        const models = await provider.getModels();
        allModels.push(...models);
      } catch (error) {
        console.error(`[ProviderRegistry] Failed to get models from ${provider.getName()}:`, error);
      }
    }
    return allModels;
  }

  async getHealthSummary(): Promise<Record<string, ProviderHealth>> {
    const summary: Record<string, ProviderHealth> = {};
    for (const provider of this.getAll()) {
      summary[provider.getName()] = await provider.getHealth();
    }
    return summary;
  }

  // Routing helpers
  getAvailableProviders(): BaseProvider[] {
    return this.getAll().filter(p => {
      const health = p.getHealth ? p.getHealth() : Promise.resolve({ status: 'down' as const, latency: 0, uptime: 0, lastCheck: new Date(), errorRate: 1 });
      // We can't await here synchronously, so we'll check health asynchronously elsewhere
      return true;
    });
  }

  async getModelsByCapability(capability: ModelCapability): Promise<Array<{ provider: string; model: ModelInfo }>> {
    const results: Array<{ provider: string; model: ModelInfo }> = [];
    for (const provider of this.getAll()) {
      try {
        const models = await provider.getModels();
        for (const model of models) {
          if (model.capabilities.includes(capability) && model.status === 'available') {
            results.push({ provider: provider.getName(), model });
          }
        }
      } catch (error) {
        // Skip providers that fail
      }
    }
    return results;
  }

  // Get best provider for a capability
  async getBestProvider(
    capability: ModelCapability,
    options?: {
      priority?: 'speed' | 'quality' | 'cost' | 'balanced';
      maxCost?: number;
      maxLatency?: number;
    }
  ): Promise<{ provider: BaseProvider; model: ModelInfo } | null> {
    const candidates = await this.getModelsByCapability(capability);
    if (candidates.length === 0) return null;

    // Filter by constraints
    let filtered = candidates;
    if (options?.maxCost) {
      filtered = filtered.filter(c => c.model.pricing.input <= options.maxCost!);
    }
    if (options?.maxLatency) {
      filtered = filtered.filter(c => (c.model.health?.latency || 0) <= options.maxLatency!);
    }

    if (filtered.length === 0) return null;

    // Sort by priority
    switch (options?.priority) {
      case 'speed':
        filtered.sort((a, b) => (a.model.health?.latency || 0) - (b.model.health?.latency || 0));
        break;
      case 'quality':
        filtered.sort((a, b) => {
          const aQuality = a.model.capabilities.length;
          const bQuality = b.model.capabilities.length;
          return bQuality - aQuality;
        });
        break;
      case 'cost':
        filtered.sort((a, b) => a.model.pricing.input - b.model.pricing.input);
        break;
      case 'balanced':
      default:
        filtered.sort((a, b) => {
          const aScore = (a.model.capabilities.length * 10) / (a.model.pricing.input || 1) / (a.model.health?.latency || 1);
          const bScore = (b.model.capabilities.length * 10) / (b.model.pricing.input || 1) / (b.model.health?.latency || 1);
          return bScore - aScore;
        });
        break;
    }

    const best = filtered[0];
    const provider = this.get(best.provider);
    return provider ? { provider, model: best.model } : null;
  }

  shutdown(): void {
    this.stopHealthChecks();
    this.providers.clear();
    console.log('[ProviderRegistry] Shutdown complete');
  }
}

// Singleton instance
export const providerRegistry = new ProviderRegistryImpl();

// Helper function to register a provider
export function registerProvider(provider: BaseProvider): void {
  providerRegistry.register(provider);
}

export function getProvider(name: string): BaseProvider | undefined {
  return providerRegistry.get(name);
}

export function getAllProviders(): BaseProvider[] {
  return providerRegistry.getAll();
}