import type { User } from 'firebase/auth';
import { useAuthStore } from '../stores/authStore';
import { usePreferencesStore } from '../stores/preferencesStore';
import { useSessionsStore } from '../stores/sessionsStore';
import { useTasksStore } from '../stores/tasksStore';
import { useTimerStore } from '../stores/timerStore';
import type { Session, Task } from '../types';

const MINUTE = 60_000;

let seeded = false;

const mockUser = {
  uid: 'promo-user-001',
  email: 'captain@temporalhorizon.app',
  displayName: 'Captain Focus',
} as unknown as User;

const buildTasks = (now: number): Task[] => ([
  {
    id: 'task-ship-demo',
    title: 'Ship launch teaser',
    notes: 'Finalize publish checklist and reply to reviewers.',
    estimatePomos: 4,
    remainingPomos: 2,
    priority: 'high',
    category: 'reply',
    categorySource: 'auto',
    dailyWindowStart: '09:00',
    dailyWindowEnd: '11:00',
    archivedAt: null,
    createdAt: now - 8 * 60 * MINUTE,
    updatedAt: now - 9 * MINUTE,
  },
  {
    id: 'task-dashboard-copy',
    title: 'Polish dashboard copy',
    notes: 'Refine hero copy and CTA hierarchy.',
    estimatePomos: 3,
    remainingPomos: 1,
    priority: 'medium',
    category: 'deep_work',
    categorySource: 'manual',
    dailyWindowStart: null,
    dailyWindowEnd: null,
    archivedAt: null,
    createdAt: now - 7 * 60 * MINUTE,
    updatedAt: now - 45 * MINUTE,
  },
  {
    id: 'task-social-plan',
    title: 'Plan social snippets',
    notes: 'Draft captions for launch week.',
    estimatePomos: 2,
    remainingPomos: 2,
    priority: 'low',
    category: 'admin',
    categorySource: 'auto',
    dailyWindowStart: null,
    dailyWindowEnd: null,
    archivedAt: null,
    createdAt: now - 6 * 60 * MINUTE,
    updatedAt: now - 110 * MINUTE,
  },
  {
    id: 'task-firestore-rules',
    title: 'Firestore rules check',
    notes: 'Review rules and regression tests before deploy.',
    estimatePomos: 2,
    remainingPomos: 0,
    priority: 'high',
    category: 'meeting',
    categorySource: 'auto',
    dailyWindowStart: '15:00',
    dailyWindowEnd: '16:00',
    archivedAt: now - 2 * 60 * MINUTE,
    createdAt: now - 24 * 60 * MINUTE,
    updatedAt: now - 2 * 60 * MINUTE,
  },
]);

const buildSessions = (now: number): Session[] => {
  const entries: Array<{
    id: string;
    mode: Session['mode'];
    endedAgoMinutes: number;
    durationMinutes: number;
    taskId: string | null;
    skipped?: boolean;
    cycle: number;
  }> = [
    { id: 's-01', mode: 'focus', endedAgoMinutes: 20, durationMinutes: 25, taskId: 'task-ship-demo', cycle: 1 },
    { id: 's-02', mode: 'break', endedAgoMinutes: 50, durationMinutes: 5, taskId: 'task-ship-demo', cycle: 1 },
    { id: 's-03', mode: 'focus', endedAgoMinutes: 78, durationMinutes: 25, taskId: 'task-dashboard-copy', cycle: 2 },
    { id: 's-04', mode: 'focus', endedAgoMinutes: 118, durationMinutes: 25, taskId: 'task-firestore-rules', cycle: 2, skipped: true },
    { id: 's-05', mode: 'focus', endedAgoMinutes: 190, durationMinutes: 25, taskId: 'task-ship-demo', cycle: 3 },
    { id: 's-06', mode: 'break', endedAgoMinutes: 218, durationMinutes: 5, taskId: null, cycle: 3 },
    { id: 's-07', mode: 'focus', endedAgoMinutes: 26 * 60, durationMinutes: 25, taskId: 'task-dashboard-copy', cycle: 1 },
    { id: 's-08', mode: 'focus', endedAgoMinutes: 49 * 60, durationMinutes: 25, taskId: 'task-social-plan', cycle: 1 },
    { id: 's-09', mode: 'focus', endedAgoMinutes: 71 * 60, durationMinutes: 25, taskId: 'task-ship-demo', cycle: 4 },
  ];

  return entries.map((entry) => {
    const endedAt = now - entry.endedAgoMinutes * MINUTE;
    const durationMs = entry.durationMinutes * MINUTE;
    return {
      id: entry.id,
      mode: entry.mode,
      startedAt: endedAt - durationMs,
      endedAt,
      durationMs,
      taskId: entry.taskId,
      cycle: entry.cycle,
      skipped: Boolean(entry.skipped),
      createdAt: endedAt,
    };
  });
};

export const ensurePromoSeeded = () => {
  if (seeded) return;
  seeded = true;

  const now = Date.now();
  const tasks = buildTasks(now);
  const sessions = buildSessions(now);

  useAuthStore.setState({
    user: mockUser,
    loading: false,
    initialized: true,
    error: null,
  });

  useTasksStore.setState({
    tasks,
    loading: false,
    error: null,
  });

  useSessionsStore.setState({
    sessions,
    loading: false,
    error: null,
  });

  usePreferencesStore.setState({
    weeklyTarget: 18,
    loading: false,
    error: null,
  });

  useTimerStore.setState({
    uid: mockUser.uid,
    status: 'running',
    mode: 'focus',
    cycle: 2,
    endAt: now + 19 * MINUTE,
    remainingMs: 19 * MINUTE,
    startedAt: now - 6 * MINUTE,
    activeTaskId: tasks[0]?.id ?? null,
    settings: {
      focusMinutes: 25,
      breakMinutes: 5,
      longBreakMinutes: 15,
      longBreakEvery: 4,
      soundEnabled: true,
    },
    updatedAt: now,
    notifyPromptVisible: false,
    error: null,
  });
};

ensurePromoSeeded();
