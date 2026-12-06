import { logger } from '@future-os/shared/logger';

/**
 * SM-2 Algorithm (SuperMemo 2) for Spaced Repetition
 *
 * Based on: https://www.supermemo.com/en/archives1990-2015/english/ol/sm2
 *
 * Grades:
 * 5 - Perfect response
 * 4 - Correct response with hesitation
 * 3 - Correct response with difficulty
 * 2 - Incorrect response, but correct answer seemed easy
 * 1 - Incorrect response, correct answer remembered
 * 0 - Complete blackout
 *
 * In our system we use: AGAIN (0), HARD (2), GOOD (3), EASY (5)
 */

export type SM2Grade = 'AGAIN' | 'HARD' | 'GOOD' | 'EASY';

export interface SM2Card {
  id: string;
  easinessFactor: number;  // EF, default 2.5, min 1.3
  interval: number;        // Days until next review
  repetitions: number;     // Number of successful reviews
  nextReview: Date;        // When to review next
  lastReviewed?: Date;
  lastGrade?: SM2Grade;
}

export interface SM2Result {
  easinessFactor: number;
  interval: number;
  repetitions: number;
  nextReview: Date;
  lastGrade: SM2Grade;
}

/**
 * Convert our grade system to SM-2 numeric grade
 */
function gradeToSM2Numeric(grade: SM2Grade): number {
  switch (grade) {
    case 'EASY': return 5;
    case 'GOOD': return 3;
    case 'HARD': return 2;
    case 'AGAIN': return 0;
    default: return 0;
  }
}

/**
 * Calculate next review using SM-2 algorithm
 */
export function calculateSM2(card: SM2Card, grade: SM2Grade): SM2Result {
  const numericGrade = gradeToSM2Numeric(grade);
  let { easinessFactor, interval, repetitions } = card;

  // Update easiness factor
  // EF' = EF + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
  // where q is the numeric grade (0-5)
  const q = gradeToSM2Numeric(grade);
  easinessFactor = easinessFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));

  // Minimum easiness factor is 1.3
  easinessFactor = Math.max(1.3, easinessFactor);

  // Calculate interval
  if (grade === 'AGAIN') {
    // Failed - reset repetitions, interval = 1 day (or 10 minutes for immediate retry)
    repetitions = 0;
    interval = 1; // 1 day
  } else {
    // Success
    repetitions += 1;

    if (repetitions === 1) {
      interval = 1;
    } else if (repetitions === 2) {
      interval = 6;
    } else {
      // Interval = previous_interval * EF
      interval = Math.round(card.interval * easinessFactor);
    }
  }

  // Calculate next review date
  const nextReview = new Date();
  nextReview.setDate(nextReview.getDate() + interval);

  return {
    easinessFactor: Math.round(easinessFactor * 1000) / 1000,
    interval,
    repetitions,
    nextReview,
    lastGrade: grade,
  };
}

/**
 * Get initial SM-2 card state
 */
export function getInitialSM2Card(): Omit<SM2Card, 'id' | 'lastReviewed' | 'lastGrade'> {
  return {
    easinessFactor: 2.5,
    interval: 0,
    repetitions: 0,
    nextReview: new Date(), // Due immediately
  };
}

/**
 * Get review schedule for next N days
 */
export function getReviewSchedule(cards: SM2Card[], days: number = 30): Map<number, number> {
  const schedule = new Map<number, number>();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let i = 0; i < days; i++) {
    const date = new Date(today);
    date.setDate(today.getDate() + i);
    const dayKey = date.getTime();
    schedule.set(dayKey, 0);
  }

  for (const card of cards) {
    const reviewDate = new Date(card.nextReview);
    reviewDate.setHours(0, 0, 0, 0);
    const dayKey = reviewDate.getTime();

    if (schedule.has(dayKey)) {
      schedule.set(dayKey, (schedule.get(dayKey) || 0) + 1);
    }
  }

  return schedule;
}

/**
 * Get cards due for review
 */
export function getDueCards(cards: SM2Card[]): SM2Card[] {
  const now = new Date();
  return cards.filter(card => card.nextReview <= now);
}

/**
 * Get overdue cards
 */
export function getOverdueCards(cards: SM2Card[], daysOverdue: number = 7): SM2Card[] {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - daysOverdue);
  return cards.filter(card => card.nextReview < cutoff);
}

/**
 * Get learning statistics
 */
export function getLearningStats(cards: SM2Card[]): {
  total: number;
  due: number;
  overdue: number;
  learned: number; // interval > 21 days
  averageEF: number;
  retentionRate: number;
} {
  const total = cards.length;
  const due = getDueCards(cards).length;
  const overdue = getOverdueCards(cards).length;
  const learned = cards.filter(c => c.interval > 21).length;
  const averageEF = total > 0
    ? cards.reduce((sum, c) => sum + c.easinessFactor, 0) / total
    : 2.5;

  // Simple retention estimate based on EF
  const retentionRate = total > 0
    ? cards.filter(c => c.easinessFactor >= 2.0).length / total
    : 1.0;

  return {
    total,
    due,
    overdue,
    learned,
    averageEF: Math.round(averageEF * 100) / 100,
    retentionRate: Math.round(retentionRate * 100) / 100,
  };
}

/**
 * Calculate optimal review time based on user patterns
 */
export function getOptimalReviewTime(cards: SM2Card[]): {
  morning: number;
  afternoon: number;
  evening: number;
  night: number;
} {
  // This would analyze historical review times
  // For now, return balanced distribution
  return {
    morning: 0.25,
    afternoon: 0.25,
    evening: 0.35,
    night: 0.15,
  };
}

/**
 * Adjust interval based on response time (optional enhancement)
 */
export function adjustIntervalForResponseTime(
  baseInterval: number,
  responseTimeMs: number,
  expectedTimeMs: number = 30000 // 30 seconds default
): number {
  const ratio = responseTimeMs / expectedTimeMs;

  if (ratio > 2) {
    // Took too long - reduce interval slightly
    return Math.max(1, Math.round(baseInterval * 0.9));
  } else if (ratio < 0.5) {
    // Very fast - increase interval slightly
    return Math.round(baseInterval * 1.1);
  }

  return baseInterval;
}

/**
 * Batch process multiple cards
 */
export function batchCalculateSM2(
  cards: Array<{ card: SM2Card; grade: SM2Grade }>
): Array<SM2Card & { lastGrade: SM2Grade; lastReviewed: Date }> {
  return cards.map(({ card, grade }) => {
    const result = calculateSM2(card, grade);
    return {
      ...card,
      easinessFactor: result.easinessFactor,
      interval: result.interval,
      repetitions: result.repetitions,
      nextReview: result.nextReview,
      lastReviewed: new Date(),
      lastGrade: result.lastGrade,
    };
  });
}

/**
 * Predict workload for next N days
 */
export function predictWorkload(cards: SM2Card[], days: number = 14): Array<{
  date: Date;
  count: number;
  estimatedMinutes: number;
}> {
  const workload: Array<{ date: Date; count: number; estimatedMinutes: number }> = [];
  const today = new Date();

  for (let i = 0; i < days; i++) {
    const date = new Date();
    date.setDate(date.getDate() + i);
    date.setHours(0, 0, 0, 0);

    const count = cards.filter(c => {
      const reviewDate = new Date(c.nextReview);
      reviewDate.setHours(0, 0, 0, 0);
      return reviewDate.getTime() === date.getTime();
    }).length;

    // Estimate ~30 seconds per card
    workload.push({
      date,
      count,
      estimatedMinutes: Math.ceil(count * 0.5),
    });
  }

  return workload;
}

/**
 * Reset card (for when user wants to relearn)
 */
export function resetCard(card: SM2Card): SM2Card {
  return {
    ...card,
    easinessFactor: 2.5,
    interval: 0,
    repetitions: 0,
    nextReview: new Date(),
    lastReviewed: undefined,
    lastGrade: undefined,
  };
}

/**
 * Suspend card (remove from review queue)
 */
export function suspendCard(card: SM2Card): SM2Card {
  return {
    ...card,
    nextReview: new Date('2099-12-31'), // Far future
  };
}

/**
 * Unsuspend card
 */
export function unsuspendCard(card: SM2Card): SM2Card {
  return {
    ...card,
    nextReview: new Date(), // Due now
  };
}

export default {
  calculateSM2,
  getInitialSM2Card,
  getReviewSchedule,
  getDueCards,
  getOverdueCards,
  getLearningStats,
  getOptimalReviewTime,
  adjustIntervalForResponseTime,
  batchCalculateSM2,
  predictWorkload,
  resetCard,
  suspendCard,
  unsuspendCard,
};