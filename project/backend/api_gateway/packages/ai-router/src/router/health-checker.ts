/**
 * Health Checker - Monitors provider health and availability
 */

import { providerRegistry, ProviderRegistryImpl } from '../providers/registry';
import { BaseProvider } from '../providers/base';
import { ProviderHealth, ModelInfo, ModelCapability } from '@future-os/ai-router/types';

interface ProviderHealthWithTimestamp extends ProviderHealth {
  timestamp: number;
}

export class HealthChecker {
  private registry: ProviderRegistryImpl;
  private checkInterval: NodeJS.Timeout | null = null;
  private intervalMs: number = 30000; // 30 seconds
  private onHealthChange?: (provider: string, health: ProviderHealth) => void;
  private healthHistory: Map<string, ProviderHealthWithTimestamp[]> = new Map();
  private maxHistorySize: number = 100;

  constructor(registry: ProviderRegistryImpl = providerRegistry) {
    this.registry = registry;
  }

  setOnHealthChange(callback: (provider: string, health: ProviderHealth) => void): void {
    this.onHealthChange = callback;
  }

  setInterval(intervalMs: number): void {
    this.intervalMs = intervalMs;
    if (this.checkInterval) {
      this.start();
    }
  }

  start(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
    }

    this.checkInterval = setInterval(async () => {
      await this.runChecks();
    }, this.intervalMs);

    console.log(`[HealthChecker] Started health checks every ${this.intervalMs}ms`);
  }

  stop(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
      console.log('[HealthChecker] Stopped health checks');
    }
  }

  async runChecks(): Promise<void> {
    const providers = this.registry.getAll();

    await Promise.allSettled(
      providers.map(async (provider) => {
        try {
          const oldHealth = await provider.getHealth();
          const newHealth = await provider.checkHealth();

          // Record history
          this.recordHealth(provider.getName(), newHealth);

          // Notify if health changed significantly
          if (this.hasSignificantChange(oldHealth, newHealth)) {
            this.onHealthChange?.(provider.getName(), newHealth);
            console.log(`[HealthChecker] Health changed for ${provider.getName()}: ${oldHealth.status} -> ${newHealth.status}`);
          }
        } catch (error) {
          console.error(`[HealthChecker] Check failed for ${provider.getName()}:`, error);
        }
      })
    );
  }

  private recordHealth(provider: string, health: ProviderHealth): void {
    if (!this.healthHistory.has(provider)) {
      this.healthHistory.set(provider, []);
    }

    const history = this.healthHistory.get(provider)!;
    history.push({ ...health, timestamp: Date.now() });

    if (history.length > this.maxHistorySize) {
      history.shift();
    }
  }

  private hasSignificantChange(old: ProviderHealth, newHealth: ProviderHealth): boolean {
    if (old.status !== newHealth.status) return true;
    if (Math.abs(old.latency - newHealth.latency) > 500) return true;
    if (Math.abs(old.uptime - newHealth.uptime) > 5) return true;
    if (Math.abs(old.errorRate - newHealth.errorRate) > 0.1) return true;
    return false;
  }

  // Get health for a specific provider
  async getHealth(providerName: string): Promise<ProviderHealth | null> {
    const provider = this.registry.get(providerName);
    if (!provider) return null;
    return provider.getHealth();
  }

  // Get all health statuses
  async getAllHealth(): Promise<Record<string, ProviderHealth>> {
    const providers = this.registry.getAll();
    const health: Record<string, ProviderHealth> = {};

    await Promise.all(
      providers.map(async p => {
        health[p.getName()] = await p.getHealth();
      })
    );

    return health;
  }

  // Get health history for a provider
  getHealthHistory(providerName: string): ProviderHealthWithTimestamp[] {
    return this.healthHistory.get(providerName) || [];
  }

  // Get uptime statistics
  getUptimeStats(providerName: string, windowMs: number = 3600000): { uptime: number; avgLatency: number; errorRate: number } {
    const history = this.healthHistory.get(providerName) || [];
    const cutoff = Date.now() - windowMs;
    const recent = history.filter(h => h.timestamp > cutoff);

    if (recent.length === 0) {
      return { uptime: 0, avgLatency: 0, errorRate: 0 };
    }

    const healthyCount = recent.filter(h => h.status === 'healthy').length;
    const avgLatency = recent.reduce((sum, h) => sum + h.latency, 0) / recent.length;
    const avgErrorRate = recent.reduce((sum, h) => sum + h.errorRate, 0) / recent.length;

    return {
      uptime: (healthyCount / recent.length) * 100,
      avgLatency,
      errorRate: avgErrorRate,
    };
  }

  // Get providers suitable for a capability
  async getHealthyProviders(capability: string): Promise<BaseProvider[]> {
    const providers = await this.registry.getByCapability(capability as any);
    const healthy: BaseProvider[] = [];

    for (const provider of providers) {
      const health = await provider.getHealth();
      if (health.status === 'healthy' || health.status === 'degraded') {
        healthy.push(provider);
      }
    }

    return healthy;
  }

  // Get provider recommendations
  async getRecommendations(): Promise<Array<{
    provider: string;
    status: string;
    recommendation: string;
    priority: 'high' | 'medium' | 'low';
  }>> {
    const providers = this.registry.getAll();
    const recommendations: Array<{
      provider: string;
      status: string;
      recommendation: string;
      priority: 'high' | 'medium' | 'low';
    }> = [];

    for (const provider of providers) {
      const health = await provider.getHealth();

      if (health.status === 'down') {
        recommendations.push({
          provider: provider.getName(),
          status: 'down',
          recommendation: 'Provider is down. Check API key and network connectivity.',
          priority: 'high',
        });
      } else if (health.status === 'degraded') {
        recommendations.push({
          provider: provider.getName(),
          status: 'degraded',
          recommendation: `High latency (${health.latency}ms) or error rate (${(health.errorRate * 100).toFixed(1)}%). Consider fallback.`,
          priority: 'medium',
        });
      } else if (health.errorRate > 0.05) {
        recommendations.push({
          provider: provider.getName(),
          status: 'healthy',
          recommendation: `Error rate is ${(health.errorRate * 100).toFixed(1)}%. Monitor closely.`,
          priority: 'low',
        });
      }
    }

    return recommendations.sort((a, b) => {
      const priorityOrder = { high: 3, medium: 2, low: 1 };
      return priorityOrder[b.priority] - priorityOrder[a.priority];
    });
  }
}

// Singleton instance
export const healthChecker = new HealthChecker();