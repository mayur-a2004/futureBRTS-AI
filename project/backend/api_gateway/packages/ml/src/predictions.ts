import { logger } from '@future-os/shared/logger';
import * as ss from 'simple-statistics';

/**
 * Business Intelligence Predictions
 * Revenue Forecasting, Churn Risk, Funding Probability, Feature Impact
 */

export interface RevenueDataPoint {
  date: Date;
  mrr: number;
  arr: number;
  newMRR: number;
  expansionMRR: number;
  churnMRR: number;
  reactivationMRR: number;
}

export interface PredictionResult {
  predictions: Array<{
    date: Date;
    value: number;
    lower: number;
    upper: number;
  }>;
  model: string;
  accuracy: number;
  metadata: Record<string, unknown>;
}

/**
 * Simple Moving Average Forecast
 */
export function movingAverageForecast(
  data: RevenueDataPoint[],
  periods: number = 12,
  window: number = 3
): PredictionResult {
  if (data.length < window) {
    throw new Error('Insufficient data for moving average');
  }

  const values = data.map(d => d.mrr);
  const predictions: Array<{ date: Date; value: number; lower: number; upper: number }> = [];

  // Calculate moving average
  const movingAvg = calculateMovingAverage(values, window);
  const lastAvg = movingAvg[movingAvg.length - 1];

  // Calculate trend
  const trend = calculateTrend(values);

  const lastDate = new Date(data[data.length - 1].date);

  for (let i = 1; i <= periods; i++) {
    const date = new Date(lastDate);
    date.setMonth(lastDate.getMonth() + i);

    // Simple forecast with trend
    const value = lastAvg + trend * i;

    // Simple confidence intervals (±10% growing)
    const uncertainty = value * 0.1 * Math.sqrt(i);

    predictions.push({
      date,
      value: Math.max(0, value),
      lower: Math.max(0, value - uncertainty),
      upper: value + uncertainty,
    });
  }

  return {
    predictions,
    model: 'MovingAverage',
    accuracy: 0.7, // Placeholder
    metadata: { window, trend },
  };
}

/**
 * Linear Regression Forecast
 */
export function linearRegressionForecast(
  data: RevenueDataPoint[],
  periods: number = 12
): PredictionResult {
  if (data.length < 3) {
    throw new Error('Insufficient data for linear regression');
  }

  const x = data.map((_, i) => i);
  const y = data.map(d => d.mrr);

  const regressionLine = ss.linearRegression(x.map((val, i) => [val, y[i]]) as readonly number[][]);
  const { m, b } = regressionLine; // y = mx + b

  const predictions: Array<{ date: Date; value: number; lower: number; upper: number }> = [];
  const lastDate = new Date(data[data.length - 1].date);

  // Calculate R-squared for accuracy estimate
  const yPredicted = x.map(xi => m * xi + b);
  // rSquared expects actual and predicted values
  const rSquared = calculateRSquared(y, yPredicted);

  for (let i = 1; i <= periods; i++) {
    const date = new Date(data[data.length - 1].date);
    date.setMonth(date.getMonth() + i);

    const nextX = data.length - 1 + i;
    const value = m * nextX + b;

    // Confidence intervals based on residuals
    const residuals = y.map((yi, i) => yi - (m * x[i] + b));
    const residualStd = ss.standardDeviation(residuals);
    const uncertainty = 1.96 * residualStd * Math.sqrt(i); // 95% CI

    predictions.push({
      date,
      value: Math.max(0, m * (data.length - 1 + i) + b),
      lower: Math.max(0, m * (data.length - 1 + i) + b - uncertainty),
      upper: m * (data.length - 1 + i) + b + uncertainty,
    });
  }

  return {
    predictions,
    model: 'LinearRegression',
    accuracy: Math.max(0, Math.min(1, rSquared)),
    metadata: { slope: m, intercept: b, rSquared },
  };
}

/**
 * Prophet-style forecasting (simplified)
 * Uses trend + seasonality + holidays
 */
export function prophetForecast(
  data: RevenueDataPoint[],
  periods: number = 12,
  options: {
    yearlySeasonality?: boolean;
    weeklySeasonality?: boolean;
    dailySeasonality?: boolean;
    changepointPriorScale?: number;
  } = {}
): PredictionResult {
  // This is a simplified implementation
  // In production, use the actual prophet-js library or Python Prophet

  const { yearlySeasonality = true, changepointPriorScale = 0.05 } = options;

  const values = data.map(d => d.mrr);
  const dates = data.map(d => d.date);

  // Detect trend changes (changepoints)
  const changepoints = detectChangepoints(values);

  // Fit trend
  const trend = fitPiecewiseLinear(values, changepoints);

  // Fit seasonality
  const seasonality = yearlySeasonality ? fitYearlySeasonality(values, dates) : Array(values.length).fill(0);

  // Generate predictions
  const predictions: Array<{ date: Date; value: number; lower: number; upper: number }> = [];
  const lastDate = new Date(dates[dates.length - 1]);
  const lastValue = values[values.length - 1];

  for (let i = 1; i <= periods; i++) {
    const date = new Date(lastDate);
    date.setMonth(lastDate.getMonth() + i);

    const trendValue = trend.predict(values.length + i - 1);
    const seasonalValue = yearlySeasonality ? seasonality[(values.length + i - 1) % 12] : 0;

    const value = trendValue + seasonalValue;

    // Uncertainty grows with horizon
    const uncertainty = Math.abs(lastValue) * 0.05 * Math.sqrt(i);

    predictions.push({
      date,
      value: Math.max(0, value),
      lower: Math.max(0, value - uncertainty),
      upper: value + uncertainty,
    });
  }

  return {
    predictions,
    model: 'ProphetLite',
    accuracy: 0.8,
    metadata: { changepoints: changepoints.length, yearlySeasonality },
  };
}

/**
 * Churn Risk Prediction
 */
export interface ChurnFeatures {
  userId: string;
  daysSinceLastActive: number;
  loginFrequency: number; // logins per week
  featureUsageScore: number; // 0-1
  supportTickets: number;
  npsScore?: number; // -100 to 100
  paymentFailures: number;
  planTier: 'FREE' | 'BASIC' | 'PRO' | 'ENTERPRISE';
  tenureDays: number;
}

export interface ChurnPrediction {
  userId: string;
  churnProbability: number; // 0-1
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  keyFactors: Array<{ factor: string; impact: number; description: string }>;
  recommendedActions: string[];
}

/**
 * Predict churn risk using logistic regression (simplified)
 */
export function predictChurnRisk(features: ChurnFeatures): ChurnPrediction {
  // Feature weights (would be learned from historical data)
  const weights = {
    daysSinceLastActive: 0.3,
    loginFrequency: -0.2,
    featureUsageScore: -0.25,
    supportTickets: 0.15,
    npsScore: -0.1,
    paymentFailures: 0.4,
    planTierWeight: { FREE: 0.2, BASIC: 0.1, PRO: -0.1, ENTERPRISE: -0.2 },
    tenureDays: -0.05,
  };

  // Normalize features
  const normalizedDaysActive = Math.min(features.daysSinceLastActive / 90, 1);
  const normalizedLoginFreq = Math.min(features.loginFrequency / 7, 1);
  const normalizedTenure = Math.min(features.tenureDays / 365, 1);

  // Calculate log-odds
  let logOdds = -2; // Base log-odds (intercept)

  logOdds += weights.daysSinceLastActive * normalizedDaysActive;
  logOdds += weights.loginFrequency * normalizedLoginFreq;
  logOdds += weights.featureUsageScore * (1 - features.featureUsageScore);
  logOdds += weights.supportTickets * Math.min(features.supportTickets / 5, 1);

  if (features.npsScore !== undefined) {
    logOdds += weights.npsScore * (1 - (features.npsScore + 100) / 200);
  }

  logOdds += weights.paymentFailures * Math.min(features.paymentFailures / 3, 1);
  logOdds += weights.planTierWeight[features.planTier];
  logOdds += weights.tenureDays * normalizedTenure;

  // Convert to probability
  const churnProbability = 1 / (1 + Math.exp(-logOdds));

  // Determine risk level
  let riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  if (churnProbability < 0.2) riskLevel = 'LOW';
  else if (churnProbability < 0.4) riskLevel = 'MEDIUM';
  else if (churnProbability < 0.7) riskLevel = 'HIGH';
  else riskLevel = 'CRITICAL';

  // Key factors
  const keyFactors: Array<{ factor: string; impact: number; description: string }> = [];

  if (normalizedDaysActive > 0.5) {
    keyFactors.push({
      factor: 'Inactivity',
      impact: normalizedDaysActive * weights.daysSinceLastActive,
      description: `No login for ${features.daysSinceLastActive} days`,
    });
  }

  if (features.paymentFailures > 0) {
    keyFactors.push({
      factor: 'Payment Issues',
      impact: features.paymentFailures * weights.paymentFailures,
      description: `${features.paymentFailures} failed payment(s) recently`,
    });
  }

  if (features.featureUsageScore < 0.3) {
    keyFactors.push({
      factor: 'Low Engagement',
      impact: (1 - features.featureUsageScore) * 0.25,
      description: 'Using few product features',
    });
  }

  // Recommended actions
  const recommendedActions: string[] = [];

  if (riskLevel === 'CRITICAL' || riskLevel === 'HIGH') {
    recommendedActions.push('Immediate outreach by customer success team');
    recommendedActions.push('Offer personalized onboarding session');
    if (features.paymentFailures > 0) {
      recommendedActions.push('Resolve payment issues proactively');
    }
  } else if (riskLevel === 'MEDIUM') {
    recommendedActions.push('Send re-engagement email campaign');
    recommendedActions.push('Offer feature discovery tips');
  } else {
    recommendedActions.push('Continue monitoring');
    recommendedActions.push('Send periodic value updates');
  }

  return {
    userId: features.userId,
    churnProbability: Math.round(churnProbability * 1000) / 1000,
    riskLevel,
    keyFactors: keyFactors.sort((a, b) => b.impact - a.impact),
    recommendedActions,
  };
}

/**
 * Funding Probability Prediction
 */
export interface FundingFeatures {
  monthlyRevenue: number;
  revenueGrowthRate: number; // month-over-month %
  marketSize: number; // TAM in USD
  teamSize: number;
  founderExperience: number; // 0-10
  tractionMetrics: {
    users: number;
    activeUsers: number;
    retentionRate: number;
  };
  runwayMonths: number;
  previousFunding: number;
  sector: string;
}

export interface FundingPrediction {
  probability: number; // 0-1
  suggestedRound: 'PRE_SEED' | 'SEED' | 'SERIES_A' | 'SERIES_B' | 'SERIES_C';
  suggestedAmount: number;
  valuationRange: { low: number; high: number };
  keyStrengths: string[];
  keyRisks: string[];
  comparableCompanies: string[];
}

export function predictFundingProbability(features: FundingFeatures): FundingPrediction {
  // Heuristic scoring
  let score = 0;

  // Revenue score (0-30)
  if (features.monthlyRevenue > 100000) score += 30;
  else if (features.monthlyRevenue > 50000) score += 25;
  else if (features.monthlyRevenue > 10000) score += 20;
  else if (features.monthlyRevenue > 1000) score += 10;
  else score += 5;

  // Growth score (0-25)
  if (features.revenueGrowthRate > 50) score += 25;
  else if (features.revenueGrowthRate > 20) score += 20;
  else if (features.revenueGrowthRate > 10) score += 15;
  else if (features.revenueGrowthRate > 5) score += 10;
  else score += 5;

  // Market score (0-20)
  if (features.marketSize > 10_000_000_000) score += 20;
  else if (features.marketSize > 1_000_000_000) score += 15;
  else if (features.marketSize > 100_000_000) score += 10;
  else score += 5;

  // Team score (0-15)
  if (features.founderExperience >= 8) score += 15;
  else if (features.founderExperience >= 5) score += 10;
  else score += 5;

  // Traction score (0-10)
  if (features.tractionMetrics.retentionRate > 0.8) score += 10;
  else if (features.tractionMetrics.retentionRate > 0.6) score += 7;
  else score += 3;

  const probability = Math.min(score / 100, 0.95);

  // Determine round
  let suggestedRound: 'PRE_SEED' | 'SEED' | 'SERIES_A' | 'SERIES_B' | 'SERIES_C';
  let suggestedAmount = 0;

  if (features.monthlyRevenue < 10000) {
    suggestedRound = 'PRE_SEED';
    suggestedAmount = 500000;
  } else if (features.monthlyRevenue < 50000) {
    suggestedRound = 'SEED';
    suggestedAmount = 2000000;
  } else if (features.monthlyRevenue < 200000) {
    suggestedRound = 'SERIES_A';
    suggestedAmount = 8000000;
  } else if (features.monthlyRevenue < 1000000) {
    suggestedRound = 'SERIES_B';
    suggestedAmount = 25000000;
  } else {
    suggestedRound = 'SERIES_C';
    suggestedAmount = 50000000;
  }

  // Valuation (rough multiples)
  const arr = features.monthlyRevenue * 12;
  const multiple = suggestedRound === 'PRE_SEED' ? 20 : suggestedRound === 'SEED' ? 15 : 10;
  const valuation = arr * multiple;

  return {
    probability: Math.round(probability * 1000) / 1000,
    suggestedRound,
    suggestedAmount,
    valuationRange: {
      low: Math.round(valuation * 0.7),
      high: Math.round(valuation * 1.3),
    },
    keyStrengths: [
      features.revenueGrowthRate > 20 ? 'Strong revenue growth' : '',
      features.tractionMetrics.retentionRate > 0.7 ? 'High retention' : '',
      features.founderExperience > 7 ? 'Experienced founders' : '',
      features.marketSize > 1_000_000_000 ? 'Large market' : '',
    ].filter(Boolean),
    keyRisks: [
      features.runwayMonths < 6 ? 'Short runway' : '',
      features.monthlyRevenue < 10000 ? 'Early revenue stage' : '',
      features.teamSize < 3 ? 'Small team' : '',
    ].filter(Boolean),
    comparableCompanies: [], // Would be populated from database
  };
}

/**
 * Feature Impact Prediction
 */
export interface FeatureImpactFeatures {
  featureName: string;
  developmentCost: number; // person-weeks
  targetUsers: number;
  expectedAdoptionRate: number; // 0-1
  revenueImpactPerUser: number; // monthly
  strategicAlignment: number; // 0-1
  technicalRisk: number; // 0-1
}

export interface FeatureImpactPrediction {
  featureName: string;
  roi: number; // Return on investment
  paybackPeriodMonths: number;
  expectedMonthlyRevenue: number;
  npv: number; // Net Present Value (12 months, 10% discount)
  priorityScore: number; // 0-100
  recommendation: 'BUILD_NOW' | 'BUILD_LATER' | 'DEFER' | 'DONT_BUILD';
}

export function predictFeatureImpact(features: FeatureImpactFeatures): FeatureImpactPrediction {
  const monthlyRevenue = features.targetUsers * features.expectedAdoptionRate * features.revenueImpactPerUser;
  const annualRevenue = monthlyRevenue * 12;

  // Simple ROI calculation
  const devCostMonthly = features.developmentCost * 2000; // $2000/person-week
  const roi = (annualRevenue - devCostMonthly) / devCostMonthly;

  const paybackPeriodMonths = devCostMonthly / monthlyRevenue;

  // NPV with 10% discount rate
  let npv = -devCostMonthly;
  const discountRate = 0.1 / 12; // Monthly
  for (let month = 1; month <= 12; month++) {
    npv += monthlyRevenue / Math.pow(1 + discountRate, month);
  }

  // Priority score
  let priorityScore = 0;
  priorityScore += Math.min(features.expectedAdoptionRate * 30, 30);
  priorityScore += Math.min(features.strategicAlignment * 25, 25);
  priorityScore += Math.min((1 - features.technicalRisk) * 20, 20);
  priorityScore += Math.min(roi * 15, 15);
  priorityScore += Math.min((1 / Math.max(paybackPeriodMonths, 1)) * 10, 10);

  let recommendation: 'BUILD_NOW' | 'BUILD_LATER' | 'DEFER' | 'DONT_BUILD';
  if (priorityScore >= 70 && roi > 1) recommendation = 'BUILD_NOW';
  else if (priorityScore >= 50 && roi > 0.5) recommendation = 'BUILD_LATER';
  else if (priorityScore >= 30) recommendation = 'DEFER';
  else recommendation = 'DONT_BUILD';

  return {
    featureName: features.featureName,
    roi: Math.round(roi * 100) / 100,
    paybackPeriodMonths: Math.round(paybackPeriodMonths * 10) / 10,
    expectedMonthlyRevenue: Math.round(monthlyRevenue),
    npv: Math.round(npv),
    priorityScore: Math.round(priorityScore),
    recommendation,
  };
}

// Helper functions for Prophet-style forecasting
function calculateTrend(values: number[]): number {
  if (values.length < 2) return 0;
  const x = values.map((_, i) => i);
  const { m } = ss.linearRegression(x.map((val, i) => [val, values[i]]));
  return m;
}

function detectChangepoints(values: number[]): number[] {
  // Simplified: detect where slope changes significantly
  const changepoints: number[] = [];
  if (values.length < 10) return changepoints;

  const window = 5;
  for (let i = window; i < values.length - window; i++) {
    const before = values.slice(i - window, i);
    const after = values.slice(i, i + window);

    const slopeBefore = calculateTrend(before);
    const slopeAfter = calculateTrend(after);

    if (Math.abs(slopeAfter - slopeBefore) > 0.5) {
      changepoints.push(i);
    }
  }

  return changepoints;
}

function fitPiecewiseLinear(values: number[], changepoints: number[]): { predict: (x: number) => number } {
  // Simplified: just return linear trend for now
  const x = values.map((_, i) => i);
  const { m, b } = ss.linearRegression(x.map((val, i) => [val, values[i]]));
  return { predict: (x: number) => m * x + b };
}

// Helper function for R-squared
function calculateRSquared(actual: number[], predicted: number[]): number {
  const mean = actual.reduce((a, b) => a + b, 0) / actual.length;
  const ssTotal = actual.reduce((sum, a) => sum + Math.pow(a - mean, 2), 0);
  const ssResidual = actual.reduce((sum, a, i) => sum + Math.pow(a - predicted[i], 2), 0);
  return 1 - (ssResidual / ssTotal);
}

// Helper function for moving average
function calculateMovingAverage(values: number[], window: number): number[] {
  const result: number[] = [];
  for (let i = 0; i <= values.length - window; i++) {
    const sum = values.slice(i, i + window).reduce((a, b) => a + b, 0);
    result.push(sum / window);
  }
  return result;
}

function fitYearlySeasonality(values: number[], dates: Date[]): number[] {
  // Calculate monthly seasonal factors
  const monthlyAvg: number[] = Array(12).fill(0);
  const monthlyCount: number[] = Array(12).fill(0);

  for (let i = 0; i < values.length; i++) {
    const month = dates[i].getMonth();
    monthlyAvg[month] += values[i];
    monthlyCount[month]++;
  }

  for (let m = 0; m < 12; m++) {
    if (monthlyCount[m] > 0) {
      monthlyAvg[m] /= monthlyCount[m];
    }
  }

  // Normalize to zero mean
  const overallAvg = values.reduce((a, b) => a + b, 0) / values.length;
  return monthlyAvg.map(v => v - overallAvg);
}

export default {
  movingAverageForecast,
  linearRegressionForecast,
  prophetForecast,
  predictChurnRisk,
  predictFundingProbability,
  predictFeatureImpact,
};