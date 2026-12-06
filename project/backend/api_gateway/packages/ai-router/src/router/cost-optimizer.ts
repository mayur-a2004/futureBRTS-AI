/**
 * Cost Optimizer - Tracks and optimizes AI API costs
 */

import { providerRegistry, ProviderRegistryImpl } from '../providers/registry';
import { ModelInfo, CostEstimate, ModelCapability, CostSummary } from '@future-os/ai-router/types';

interface CostRecord {
  timestamp: number;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cost: number;
  currency: string;
  taskType: string;
  success: boolean;
}

interface BudgetAlert {
  type: 'daily' | 'weekly' | 'monthly' | 'per_request';
  threshold: number;
  current: number;
  provider?: string;
  model?: string;
  message: string;
}

export class CostOptimizer {
  private registry: ProviderRegistryImpl;
  private costHistory: CostRecord[] = [];
  private maxHistorySize: number = 10000;
  private budgets: Map<string, { limit: number; period: 'daily' | 'weekly' | 'monthly' }> = new Map();
  private alerts: BudgetAlert[] = [];
  private onAlert?: (alert: BudgetAlert) => void;

  constructor(registry: ProviderRegistryImpl = providerRegistry) {
    this.registry = registry;
  }

  setOnAlert(callback: (alert: BudgetAlert) => void): void {
    this.onAlert = callback;
  }

  // Set budget for a provider/model
  setBudget(
    key: string,
    limit: number,
    period: 'daily' | 'weekly' | 'monthly'
  ): void {
    this.budgets.set(key, { limit, period });
  }

  // Remove budget
  removeBudget(key: string): void {
    this.budgets.delete(key);
  }

  // Record a request cost
  recordCost(record: Omit<CostRecord, 'timestamp'>): void {
    const newRecord: CostRecord = {
      ...record,
      timestamp: Date.now(),
    };

    this.costHistory.push(newRecord);

    // Trim history
    if (this.costHistory.length > this.maxHistorySize) {
      this.costHistory.shift();
    }

    // Check budgets
    this.checkBudgets(newRecord);
  }

  private checkBudgets(record: CostRecord): void {
    const now = Date.now();
    const dayMs = 86400000;
    const weekMs = 604800000;
    const monthMs = 2592000000;

    for (const [key, budget] of this.budgets.entries()) {
      const [provider, model] = key.split('/');
      const matchesProvider = provider === '*' || provider === record.provider;
      const matchesModel = model === '*' || model === record.model;

      if (!matchesProvider || !matchesModel) continue;

      let periodMs: number;
      switch (budget.period) {
        case 'daily': periodMs = dayMs; break;
        case 'weekly': periodMs = weekMs; break;
        case 'monthly': periodMs = monthMs; break;
        default: continue;
      }

      const cutoff = now - periodMs;
      const periodCost = this.costHistory
        .filter(r => r.timestamp > cutoff && r.provider === record.provider && r.model === record.model)
        .reduce((sum, r) => sum + r.cost, 0);

      const percentage = (periodCost / budget.limit) * 100;

      if (percentage >= 100) {
        this.triggerAlert({
          type: budget.period,
          threshold: budget.limit,
          current: periodCost,
          provider: record.provider,
          model: record.model,
          message: `Budget exceeded: ${periodCost.toFixed(4)}/${budget.limit} (${percentage.toFixed(1)}%)`,
        });
      } else if (percentage >= 80) {
        this.triggerAlert({
          type: budget.period,
          threshold: budget.limit,
          current: periodCost,
          provider: record.provider,
          model: record.model,
          message: `Budget at ${percentage.toFixed(1)}%: ${periodCost.toFixed(4)}/${budget.limit}`,
        });
      }
    }
  }

  private triggerAlert(alert: BudgetAlert): void {
    this.alerts.push(alert);
    this.onAlert?.(alert);
    console.warn(`[CostOptimizer] Budget alert: ${alert.message}`);
  }

  // Get cost summary for a period
  getCostSummary(periodMs: number = 86400000): CostSummary {
    const cutoff = Date.now() - periodMs;
    const records = this.costHistory.filter(r => r.timestamp > cutoff);

    const summary: CostSummary = {
      totalCost: 0,
      currency: 'USD',
      totalRequests: records.length,
      totalInputTokens: 0,
      totalOutputTokens: 0,
      averageCostPerRequest: 0,
      byProvider: {},
      byModel: {},
      byTaskType: {},
    };

    for (const record of records) {
      summary.totalCost += record.cost;
      summary.totalInputTokens += record.inputTokens;
      summary.totalOutputTokens += record.outputTokens;

      // By provider
      if (!summary.byProvider[record.provider]) {
        summary.byProvider[record.provider] = { cost: 0, requests: 0, inputTokens: 0, outputTokens: 0 };
      }
      summary.byProvider[record.provider].cost += record.cost;
      summary.byProvider[record.provider].requests += 1;
      summary.byProvider[record.provider].inputTokens += record.inputTokens;
      summary.byProvider[record.provider].outputTokens += record.outputTokens;

      // By model
      if (!summary.byModel[record.model]) {
        summary.byModel[record.model] = { cost: 0, requests: 0 };
      }
      summary.byModel[record.model].cost += record.cost;
      summary.byModel[record.model].requests += 1;

      // By task type
      if (!summary.byTaskType[record.taskType]) {
        summary.byTaskType[record.taskType] = { cost: 0, requests: 0 };
      }
      summary.byTaskType[record.taskType].cost += record.cost;
      summary.byTaskType[record.taskType].requests += 1;
    }

    summary.averageCostPerRequest = summary.totalRequests > 0
      ? summary.totalCost / summary.totalRequests
      : 0;

    return summary;
  }

  // Get cost comparison for all models for a capability
  async getCostComparison(
    capability: ModelCapability,
    inputTokens: number = 1000,
    outputTokens: number = 500
  ): Promise<CostEstimate[]> {
    const providers = this.registry.getAll();
    const estimates: CostEstimate[] = [];

    for (const provider of providers) {
      const models = await provider.getModels();
      const capableModels = models.filter(m =>
        m.capabilities.includes(capability) && m.status === 'available'
      );

      for (const model of capableModels) {
        const inputCost = (inputTokens / 1000000) * model.pricing.input;
        const outputCost = (outputTokens / 1000000) * model.pricing.output;

        estimates.push({
          provider: provider.getName(),
          model: model.id,
          inputTokens,
          outputTokens,
          estimatedCost: inputCost + outputCost,
          currency: model.pricing.currency,
        });
      }
    }

    return estimates.sort((a, b) => a.estimatedCost - b.estimatedCost);
  }

  // Get cheapest model for a capability
  async getCheapestModel(
    capability: ModelCapability,
    inputTokens: number = 1000,
    outputTokens: number = 500
  ): Promise<CostEstimate | null> {
    const comparison = await this.getCostComparison(capability, inputTokens, outputTokens);
    return comparison[0] || null;
  }

  // Get most cost-effective provider for a task
  async getBestValueProvider(
    capability: ModelCapability,
    minQuality: number = 0.7, // 0-1 quality threshold
    inputTokens: number = 1000,
    outputTokens: number = 500
  ): Promise<{ provider: string; model: string; cost: number; qualityScore: number } | null> {
    const comparison = await this.getCostComparison(capability, inputTokens, outputTokens);

    // Filter free models first
    const freeModels = comparison.filter(c => c.estimatedCost === 0);
    if (freeModels.length > 0) {
      // Among free models, prefer ones with more capabilities
      const bestFree = freeModels[0]; // Already sorted by cost (0)
      return {
        provider: bestFree.provider,
        model: bestFree.model,
        cost: 0,
        qualityScore: 0.8, // Assume good quality for free tier
      };
    }

    // Among paid, find best cost/quality ratio
    // This would need quality scoring which we don't have yet
    return null;
  }

  // Get alerts
  getAlerts(): BudgetAlert[] {
    return [...this.alerts].reverse();
  }

  // Clear alerts
  clearAlerts(): void {
    this.alerts = [];
  }

  // Export cost data for analysis
  exportCostData(format: 'json' | 'csv' = 'json'): string {
    if (format === 'csv') {
      const headers = ['timestamp', 'provider', 'model', 'inputTokens', 'outputTokens', 'cost', 'currency', 'taskType', 'success'];
      const rows = this.costHistory.map(r => [
        new Date(r.timestamp).toISOString(),
        r.provider,
        r.model,
        r.inputTokens,
        r.outputTokens,
        r.cost.toFixed(6),
        r.currency,
        r.taskType,
        r.success,
      ].join(','));
      return [headers.join(','), ...rows].join('\n');
    }
    return JSON.stringify(this.costHistory, null, 2);
  }

  // Get spending trends
  getSpendingTrends(periods: number = 7): Array<{ period: string; cost: number; requests: number }> {
    const dayMs = 86400000;
    const trends: Array<{ period: string; cost: number; requests: number }> = [];

    for (let i = periods - 1; i >= 0; i--) {
      const end = Date.now() - i * dayMs;
      const start = end - dayMs;

      const dayRecords = this.costHistory.filter(r => r.timestamp >= start && r.timestamp < end);
      const cost = dayRecords.reduce((sum, r) => sum + r.cost, 0);
      const requests = dayRecords.length;

      trends.push({
        period: new Date(start).toISOString().split('T')[0],
        cost,
        requests,
      });
    }

    return trends;
  }

  // Get top spending models
  getTopModels(limit: number = 10, periodMs: number = 86400000): Array<{ model: string; cost: number; requests: number }> {
    const cutoff = Date.now() - periodMs;
    const records = this.costHistory.filter(r => r.timestamp > cutoff);

    const modelCosts: Record<string, { cost: number; requests: number }> = {};

    for (const record of records) {
      if (!modelCosts[record.model]) {
        modelCosts[record.model] = { cost: 0, requests: 0 };
      }
      modelCosts[record.model].cost += record.cost;
      modelCosts[record.model].requests += 1;
    }

    return Object.entries(modelCosts)
      .map(([model, data]) => ({ model, ...data }))
      .sort((a, b) => b.cost - a.cost)
      .slice(0, limit);
  }
}

// Singleton instance
export const costOptimizer = new CostOptimizer();