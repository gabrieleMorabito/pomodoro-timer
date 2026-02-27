import { clamp } from './time';
import type { Session } from '../types';

export const DEFAULT_WEEKLY_TARGET = 20;
export const MIN_WEEKLY_TARGET = 1;
export const MAX_WEEKLY_TARGET = 200;

const DAY_MS = 24 * 60 * 60 * 1000;
const PACE_TOLERANCE = 0.5;

export type WeeklyPaceStatus = 'done' | 'in-line' | 'behind';

export type WeekRange = {
  start: number;
  end: number;
};

export type WeeklyGoalMetrics = {
  target: number;
  completed: number;
  remaining: number;
  progressRatio: number;
  expectedCompleted: number;
  paceRatio: number;
  requiredPerDay: number;
  daysElapsed: number;
  daysLeft: number;
  weekStart: number;
  weekEnd: number;
  status: WeeklyPaceStatus;
};

export const sanitizeWeeklyTarget = (value: unknown) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_WEEKLY_TARGET;
  }
  return clamp(Math.round(value), MIN_WEEKLY_TARGET, MAX_WEEKLY_TARGET);
};

const startOfDay = (ts: number) => {
  const date = new Date(ts);
  date.setHours(0, 0, 0, 0);
  return date;
};

const startOfIsoWeek = (ts: number) => {
  const date = startOfDay(ts);
  const day = date.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + diff);
  return date;
};

export const getIsoWeekRange = (anchor: number = Date.now()): WeekRange => {
  const start = startOfIsoWeek(anchor);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  return { start: start.getTime(), end: end.getTime() };
};

export const countCompletedFocusSessionsInRange = (sessions: Session[], range: WeekRange) => (
  sessions.reduce((count, session) => {
    if (session.mode !== 'focus') return count;
    if (session.skipped) return count;
    if (session.endedAt < range.start || session.endedAt >= range.end) return count;
    return count + 1;
  }, 0)
);

export const buildWeeklyGoalMetrics = (
  sessions: Session[],
  targetInput: unknown,
  anchor: number = Date.now(),
): WeeklyGoalMetrics => {
  const target = sanitizeWeeklyTarget(targetInput);
  const range = getIsoWeekRange(anchor);
  const completed = countCompletedFocusSessionsInRange(sessions, range);
  const remaining = Math.max(0, target - completed);

  const elapsedRaw = Math.floor((startOfDay(anchor).getTime() - range.start) / DAY_MS) + 1;
  const daysElapsed = clamp(elapsedRaw, 1, 7);
  const daysLeft = Math.max(1, 8 - daysElapsed);
  const expectedCompleted = target * (daysElapsed / 7);
  const progressRatio = clamp(completed / target, 0, 1);
  const paceRatio = expectedCompleted > 0 ? completed / expectedCompleted : 1;
  const requiredPerDay = remaining / daysLeft;

  let status: WeeklyPaceStatus = 'in-line';
  if (completed >= target) {
    status = 'done';
  } else if (completed + PACE_TOLERANCE < expectedCompleted) {
    status = 'behind';
  }

  return {
    target,
    completed,
    remaining,
    progressRatio,
    expectedCompleted,
    paceRatio,
    requiredPerDay,
    daysElapsed,
    daysLeft,
    weekStart: range.start,
    weekEnd: range.end,
    status,
  };
};
