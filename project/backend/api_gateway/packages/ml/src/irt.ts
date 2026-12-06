import { logger } from '@future-os/shared/logger';
import * as ss from 'simple-statistics';

/**
 * Item Response Theory (IRT) implementation for adaptive testing
 * 3-Parameter Logistic Model (3PL)
 *
 * P(θ) = c + (1 - c) * (1 / (1 + exp(-1.7 * a * (θ - b))))
 *
 * Where:
 * - θ (theta) = student ability
 * - a = discrimination parameter
 * - b = difficulty parameter
 * - c = guessing parameter
 */

export interface IRTItem {
  id: string;
  a: number;        // Discrimination (0.5 - 2.5)
  b: number;        // Difficulty (-3 to +3)
  c: number;        // Guessing (0 - 0.3)
  conceptId: string;
  subject: string;
}

export interface IRTResponse {
  itemId: string;
  correct: boolean;
  timeSpentMs?: number;
}

export interface StudentAbility {
  theta: number;    // Ability estimate
  thetaSE: number;  // Standard error
  masteryScore: number; // 0-100
}

/**
 * Calculate probability of correct response
 */
export function calculateProbability(ability: number, item: IRTItem): number {
  const { a, b, c } = item;
  const exponent = -1.7 * a * (ability - b);
  const prob = c + (1 - c) * (1 / (1 + Math.exp(exponent)));
  return Math.max(0, Math.min(1, prob));
}

/**
 * Calculate Fisher Information for an item at given ability
 */
export function calculateFisherInfo(ability: number, item: IRTItem): number {
  const { a, b, c } = item;
  const p = calculateProbability(ability, item);
  const q = 1 - p;

  if (p <= 0 || p >= 1) return 0;

  // Fisher Information for 3PL: I(θ) = a² * (p - c)² / ((1 - c)² * p * q)
  const info = (a * a) * Math.pow(p - c, 2) / (Math.pow(1 - c, 2) * p * q);
  return Math.max(0, info);
}

/**
 * Maximum Likelihood Estimation (MLE) of ability
 */
export function estimateAbilityMLE(responses: IRTResponse[], items: IRTItem[]): StudentAbility {
  let theta = 0; // Initial estimate
  let prevTheta = 0;
  const maxIterations = 50;
  const tolerance = 0.001;

  // Filter items that have responses
  const itemMap = new Map(items.map(i => [i.id, i]));
  const validResponses = responses.filter(r => itemMap.has(r.itemId));

  if (validResponses.length === 0) {
    return { theta: 0, thetaSE: 1, masteryScore: 50 };
  }

  for (let iter = 0; iter < maxIterations; iter++) {
    let numerator = 0;
    let denominator = 0;

    for (const response of validResponses) {
      const item = itemMap.get(response.itemId)!;
      const p = calculateProbability(theta, item);
      const q = 1 - p;

      if (p <= 0 || p >= 1) continue;

      const weight = item.a * item.a * p * q;
      numerator += weight * (response.correct ? 1 : 0) - p;
      denominator += weight;
    }

    if (denominator === 0) break;

    const delta = numerator / denominator;
    prevTheta = theta;
    theta += delta;

    // Clamp to reasonable range
    theta = Math.max(-4, Math.min(4, theta));

    if (Math.abs(theta - prevTheta) < tolerance) break;
  }

  // Calculate standard error
  let totalInfo = 0;
  for (const response of validResponses) {
    const item = itemMap.get(response.itemId)!;
    totalInfo += calculateFisherInfo(theta, item);
  }

  const thetaSE = totalInfo > 0 ? 1 / Math.sqrt(totalInfo) : 1;

  // Convert theta to mastery score (0-100)
  // theta range [-3, 3] maps to [0, 100]
  const masteryScore = Math.round(((theta + 3) / 6) * 100);

  return {
    theta: Math.round(theta * 1000) / 1000,
    thetaSE: Math.round(thetaSE * 1000) / 1000,
    masteryScore: Math.max(0, Math.min(100, masteryScore)),
  };
}

/**
 * Expected A Posteriori (EAP) estimation - Bayesian approach
 */
export function estimateAbilityEAP(responses: IRTResponse[], items: IRTItem[], priorMean: number = 0, priorSD: number = 1): StudentAbility {
  // Quadrature points for numerical integration
  const quadraturePoints = 61; // -3 to +3 in steps of 0.1
  const step = 6 / (quadraturePoints - 1);

  let logPosterior: number[] = [];
  let thetas: number[] = [];

  for (let i = 0; i < quadraturePoints; i++) {
    const theta = -3 + i * step;
    thetas.push(theta);

    // Prior (normal distribution)
    const priorLog = -0.5 * Math.log(2 * Math.PI * priorSD * priorSD) - 0.5 * Math.pow((theta - priorMean) / priorSD, 2);

    // Likelihood
    let likelihoodLog = 0;
    const itemMap = new Map(items.map(item => [item.id, item]));

    for (const response of responses) {
      const item = itemMap.get(response.itemId);
      if (!item) continue;

      const p = calculateProbability(theta, item);
      likelihoodLog += response.correct ? Math.log(p) : Math.log(1 - p);
    }

    logPosterior.push(priorLog + likelihoodLog);
  }

  // Normalize posterior
  const maxLog = Math.max(...logPosterior);
  const posterior = logPosterior.map(lp => Math.exp(lp - maxLog));
  const sumPosterior = posterior.reduce((a, b) => a + b, 0);
  const normalizedPosterior = posterior.map(p => p / sumPosterior);

  // EAP estimate
  let thetaEAP = 0;
  let thetaVar = 0;

  for (let i = 0; i < quadraturePoints; i++) {
    thetaEAP += thetas[i] * normalizedPosterior[i];
  }

  for (let i = 0; i < quadraturePoints; i++) {
    thetaVar += normalizedPosterior[i] * Math.pow(thetas[i] - thetaEAP, 2);
  }

  const thetaSE = Math.sqrt(thetaVar);
  const masteryScore = Math.round(((thetaEAP + 3) / 6) * 100);

  return {
    theta: Math.round(thetaEAP * 1000) / 1000,
    thetaSE: Math.round(thetaSE * 1000) / 1000,
    masteryScore: Math.max(0, Math.min(100, masteryScore)),
  };
}

/**
 * Select next optimal item for CAT (Computerized Adaptive Testing)
 */
export function selectNextItem(
  currentAbility: StudentAbility,
  availableItems: IRTItem[],
  administeredItems: string[]
): IRTItem | null {
  const unadministered = availableItems.filter(item => !administeredItems.includes(item.id));

  if (unadministered.length === 0) return null;

  // Select item with maximum Fisher Information at current ability
  let bestItem: IRTItem | null = null;
  let maxInfo = -1;

  for (const item of unadministered) {
    const info = calculateFisherInfo(currentAbility.theta, item);
    if (info > maxInfo) {
      maxInfo = info;
      bestItem = item;
    }
  }

  return bestItem;
}

/**
 * Check stopping criteria for CAT
 */
export function checkCATStoppingCriteria(
  ability: StudentAbility,
  administeredCount: number,
  minItems: number = 5,
  maxItems: number = 30,
  targetSE: number = 0.3
): { shouldStop: boolean; reason?: string } {
  if (administeredCount >= maxItems) {
    return { shouldStop: true, reason: 'Maximum items reached' };
  }

  if (administeredCount < minItems) {
    return { shouldStop: false };
  }

  if (ability.thetaSE <= targetSE) {
    return { shouldStop: true, reason: 'Target precision achieved' };
  }

  return { shouldStop: false };
}

/**
 * Convert mastery score to letter grade
 */
export function masteryToGrade(score: number): string {
  if (score >= 90) return 'A+';
  if (score >= 80) return 'A';
  if (score >= 70) return 'B+';
  if (score >= 60) return 'B';
  if (score >= 50) return 'C+';
  if (score >= 40) return 'C';
  if (score >= 30) return 'D';
  return 'F';
}

/**
 * Calculate percentile from theta
 */
export function thetaToPercentile(theta: number): number {
  // Assuming normal distribution of abilities
  const cdf = 0.5 * (1 + ss.errorFunction(theta / Math.sqrt(2)));
  return Math.round(cdf * 100);
}

export default {
  calculateProbability,
  calculateFisherInfo,
  estimateAbilityMLE,
  estimateAbilityEAP,
  selectNextItem,
  checkCATStoppingCriteria,
  masteryToGrade,
  thetaToPercentile,
};