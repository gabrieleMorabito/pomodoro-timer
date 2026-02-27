export type TimerMode = 'focus' | 'break' | 'long_break';
export type TimerStatus = 'idle' | 'running' | 'paused';
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskCategory = 'reply' | 'call' | 'meeting' | 'deep_work' | 'admin' | 'errands' | 'other';
export type TaskCategorySource = 'auto' | 'manual';

export type TimerSettings = {
  focusMinutes: number;
  breakMinutes: number;
  longBreakMinutes: number;
  longBreakEvery: number;
  soundEnabled: boolean;
};

export type TimerStateDoc = {
  status: TimerStatus;
  mode: TimerMode;
  cycle: number;
  endAt: number | null;
  remainingMs: number | null;
  startedAt: number | null;
  activeTaskId: string | null;
  settings: TimerSettings;
  updatedAt: number;
};

export type TaskDoc = {
  title: string;
  createdAt: number;
  updatedAt: number;
  archivedAt: number | null;
  estimatePomos: number;
  remainingPomos: number;
  priority: TaskPriority;
  notes?: string;
  category?: TaskCategory;
  categorySource?: TaskCategorySource;
  dailyWindowStart?: string | null;
  dailyWindowEnd?: string | null;
};

export type Task = Omit<TaskDoc, 'notes' | 'category' | 'categorySource' | 'dailyWindowStart' | 'dailyWindowEnd'> & {
  id: string;
  notes: string;
  category: TaskCategory;
  categorySource: TaskCategorySource;
  dailyWindowStart: string | null;
  dailyWindowEnd: string | null;
};

export type SessionDoc = {
  mode: TimerMode;
  startedAt: number | null;
  endedAt: number;
  durationMs: number;
  taskId: string | null;
  cycle: number;
  skipped: boolean;
  createdAt: number;
};

export type Session = SessionDoc & { id: string };

export type WeeklyPreferencesDoc = {
  weeklyTarget: number;
  updatedAt: number;
};
