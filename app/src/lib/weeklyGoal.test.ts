import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WEEKLY_TARGET,
  buildWeeklyGoalMetrics,
  getIsoWeekRange,
  sanitizeWeeklyTarget,
} from './weeklyGoal';
import type { Session } from '../types';

const anchor = Date.UTC(2026, 1, 19, 12, 0, 0); // Thu, 2026-02-19
const range = getIsoWeekRange(anchor);

const makeSession = (override: Partial<Session>): Session => ({
  id: override.id ?? 'session',
  mode: override.mode ?? 'focus',
  startedAt: override.startedAt ?? range.start + 1_000,
  endedAt: override.endedAt ?? range.start + 2_000,
  durationMs: override.durationMs ?? 1_500_000,
  taskId: override.taskId ?? null,
  cycle: override.cycle ?? 1,
  skipped: override.skipped ?? false,
  createdAt: override.createdAt ?? range.start + 2_000,
});

describe('weeklyGoal', () => {
  it('sanitizes target with fallback and bounds', () => {
    expect(sanitizeWeeklyTarget(undefined)).toBe(DEFAULT_WEEKLY_TARGET);
    expect(sanitizeWeeklyTarget(Number.NaN)).toBe(DEFAULT_WEEKLY_TARGET);
    expect(sanitizeWeeklyTarget(0)).toBe(1);
    expect(sanitizeWeeklyTarget(999)).toBe(200);
    expect(sanitizeWeeklyTarget(24.7)).toBe(25);
  });

  it('counts only completed focus sessions in current week', () => {
    const sessions: Session[] = [
      makeSession({ id: 'ok-1' }),
      makeSession({ id: 'ok-2', endedAt: range.start + 4_000 }),
      makeSession({ id: 'skip', skipped: true }),
      makeSession({ id: 'break', mode: 'break' }),
      makeSession({ id: 'outside', endedAt: range.end + 1_000 }),
    ];

    const metrics = buildWeeklyGoalMetrics(sessions, 6, anchor);
    expect(metrics.completed).toBe(2);
    expect(metrics.remaining).toBe(4);
  });

  it('returns pace states done/in-line/behind', () => {
    const doneMetrics = buildWeeklyGoalMetrics([
      makeSession({ id: 'd1' }),
      makeSession({ id: 'd2', endedAt: range.start + 3_000 }),
      makeSession({ id: 'd3', endedAt: range.start + 4_000 }),
    ], 3, anchor);
    expect(doneMetrics.status).toBe('done');

    const behindMetrics = buildWeeklyGoalMetrics([], 14, anchor);
    expect(behindMetrics.status).toBe('behind');

    const inlineMetrics = buildWeeklyGoalMetrics([
      makeSession({ id: 'i1' }),
      makeSession({ id: 'i2', endedAt: range.start + 3_000 }),
      makeSession({ id: 'i3', endedAt: range.start + 4_000 }),
      makeSession({ id: 'i4', endedAt: range.start + 5_000 }),
      makeSession({ id: 'i5', endedAt: range.start + 6_000 }),
      makeSession({ id: 'i6', endedAt: range.start + 7_000 }),
      makeSession({ id: 'i7', endedAt: range.start + 8_000 }),
      makeSession({ id: 'i8', endedAt: range.start + 9_000 }),
    ], 14, anchor);
    expect(inlineMetrics.status).toBe('in-line');
  });
});
