import { create } from 'zustand';
import {
  collection,
  addDoc,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  updateDoc,
} from 'firebase/firestore';
import { db, firebaseInitError } from '../firebase';
import { toUserFacingFirebaseError } from '../lib/firebaseErrors';
import {
  detectTaskCategory,
  isTaskCategory,
  isTaskCategorySource,
  sanitizeDailyWindow,
  TASK_NOTES_MAX,
  TASK_TITLE_MAX,
} from '../lib/taskSmart';
import { clamp } from '../lib/time';
import type { Task, TaskCategory, TaskCategorySource, TaskDoc, TaskPriority } from '../types';

const defaultEstimate = 1;
const defaultPriority: TaskPriority = 'medium';
const defaultCategory: TaskCategory = 'other';
const defaultCategorySource: TaskCategorySource = 'auto';

export type TaskMutationInput = {
  title: string;
  estimatePomos?: number;
  priority?: TaskPriority;
  notes?: string;
  category?: TaskCategory;
  categorySource?: TaskCategorySource;
  dailyWindowStart?: string | null;
  dailyWindowEnd?: string | null;
};

export type ImportTaskInput = TaskMutationInput & {
  remainingPomos?: number;
  createdAt?: number;
  updatedAt?: number;
  archivedAt?: number | null;
};

type TaskDocFromDb = Omit<TaskDoc, 'remainingPomos' | 'priority' | 'notes' | 'category' | 'categorySource' | 'dailyWindowStart' | 'dailyWindowEnd'> & {
  remainingPomos?: unknown;
  priority?: unknown;
  notes?: unknown;
  category?: unknown;
  categorySource?: unknown;
  dailyWindowStart?: unknown;
  dailyWindowEnd?: unknown;
};

type TasksState = {
  tasks: Task[];
  loading: boolean;
  error: string | null;
  subscribe: (uid: string) => void;
  unsubscribe: () => void;
  addTask: (uid: string, input: TaskMutationInput) => Promise<void>;
  updateTask: (uid: string, taskId: string, input: TaskMutationInput) => Promise<void>;
  importTasks: (uid: string, items: ImportTaskInput[]) => Promise<{ imported: number; skipped: number }>;
  archiveTask: (uid: string, taskId: string) => Promise<void>;
  restoreTask: (uid: string, taskId: string) => Promise<void>;
  deleteTask: (uid: string, taskId: string) => Promise<void>;
};

let unsubscribeSnapshot: (() => void) | null = null;
let activeUid: string | null = null;

const getSafeTitle = (value: unknown) => {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, TASK_TITLE_MAX);
};

const getSafeNotes = (value: unknown) => {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, TASK_NOTES_MAX);
};

const getSafeEstimate = (value: unknown) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return defaultEstimate;
  return clamp(Math.round(value), 1, 10);
};

const getSafeRemaining = (value: unknown, estimate: number) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return estimate;
  return clamp(Math.round(value), 0, estimate);
};

const getSafePriority = (value: unknown): TaskPriority => {
  if (value === 'high' || value === 'medium' || value === 'low') return value;
  return defaultPriority;
};

const getSafeCategory = (value: unknown): TaskCategory => {
  if (isTaskCategory(value)) return value;
  return defaultCategory;
};

const getSafeCategorySource = (value: unknown): TaskCategorySource => {
  if (isTaskCategorySource(value)) return value;
  return defaultCategorySource;
};

const getSafeTimestamp = (value: unknown, fallback: number) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.round(value);
};

const getSafeArchivedAt = (value: unknown) => {
  if (value === null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.round(value);
};

const getSafeDailyWindow = (start: unknown, end: unknown) => {
  if (start === null && end === null) {
    return { dailyWindowStart: null, dailyWindowEnd: null };
  }
  return sanitizeDailyWindow(start, end);
};

const resolvePersistedCategory = (
  title: string,
  notes: string,
  rawCategory: unknown,
  rawCategorySource: unknown,
) => {
  const categorySource = getSafeCategorySource(rawCategorySource);
  if (categorySource === 'manual') {
    return {
      category: getSafeCategory(rawCategory),
      categorySource,
    };
  }
  return {
    category: isTaskCategory(rawCategory) ? rawCategory : detectTaskCategory({ title, notes }),
    categorySource,
  };
};

const normalizeTaskDoc = (raw: TaskDocFromDb): Omit<Task, 'id'> => {
  const title = getSafeTitle(raw.title) || 'Untitled task';
  const estimatePomos = getSafeEstimate(raw.estimatePomos);
  const remainingPomos = getSafeRemaining(raw.remainingPomos, estimatePomos);
  const priority = getSafePriority(raw.priority);
  const notes = getSafeNotes(raw.notes);
  const { category, categorySource } = resolvePersistedCategory(title, notes, raw.category, raw.categorySource);
  const { dailyWindowStart, dailyWindowEnd } = getSafeDailyWindow(raw.dailyWindowStart, raw.dailyWindowEnd);

  return {
    title,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    archivedAt: raw.archivedAt,
    estimatePomos,
    remainingPomos,
    priority,
    notes,
    category,
    categorySource,
    dailyWindowStart,
    dailyWindowEnd,
  };
};

const buildPersistedTaskMetadata = (input: TaskMutationInput) => {
  const title = getSafeTitle(input.title);
  const notes = getSafeNotes(input.notes);
  const categorySource = getSafeCategorySource(input.categorySource);
  const category = categorySource === 'manual'
    ? getSafeCategory(input.category)
    : detectTaskCategory({ title, notes });
  const { dailyWindowStart, dailyWindowEnd } = getSafeDailyWindow(input.dailyWindowStart, input.dailyWindowEnd);

  return {
    title,
    notes,
    category,
    categorySource,
    dailyWindowStart,
    dailyWindowEnd,
  };
};

export const useTasksStore = create<TasksState>((set) => ({
  tasks: [],
  loading: true,
  error: null,
  subscribe: (uid) => {
    if (firebaseInitError || !db) {
      set({ error: firebaseInitError?.message ?? 'Invalid Firebase configuration', loading: false });
      return;
    }
    if (unsubscribeSnapshot && activeUid === uid) return;
    if (unsubscribeSnapshot) {
      unsubscribeSnapshot();
      unsubscribeSnapshot = null;
    }
    activeUid = uid;
    set({ loading: true, tasks: [], error: null });
    const tasksRef = collection(db, 'users', uid, 'tasks');
    const q = query(tasksRef, orderBy('createdAt', 'desc'));
    unsubscribeSnapshot = onSnapshot(
      q,
      (snapshot) => {
        const tasks = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...normalizeTaskDoc(docSnap.data() as TaskDocFromDb),
        }));
        set({ tasks, loading: false });
      },
      (error) => {
        set({ error: toUserFacingFirebaseError(error, 'Unable to load tasks right now.'), loading: false });
      },
    );
  },
  unsubscribe: () => {
    if (unsubscribeSnapshot) {
      unsubscribeSnapshot();
      unsubscribeSnapshot = null;
    }
    activeUid = null;
    set({ tasks: [], loading: false, error: null });
  },
  addTask: async (uid, input) => {
    if (firebaseInitError || !db) {
      set({ error: firebaseInitError?.message ?? 'Invalid Firebase configuration' });
      return;
    }

    const metadata = buildPersistedTaskMetadata(input);
    if (!metadata.title) return;

    const now = Date.now();
    const safeEstimate = getSafeEstimate(input.estimatePomos ?? defaultEstimate);
    const safePriority = getSafePriority(input.priority ?? defaultPriority);
    const tasksRef = collection(db, 'users', uid, 'tasks');

    try {
      await addDoc(tasksRef, {
        title: metadata.title,
        createdAt: now,
        updatedAt: now,
        archivedAt: null,
        estimatePomos: safeEstimate,
        remainingPomos: safeEstimate,
        priority: safePriority,
        notes: metadata.notes,
        category: metadata.category,
        categorySource: metadata.categorySource,
        dailyWindowStart: metadata.dailyWindowStart,
        dailyWindowEnd: metadata.dailyWindowEnd,
      } satisfies TaskDoc);
      set({ error: null });
    } catch (error) {
      set({ error: toUserFacingFirebaseError(error, 'Unable to add the task right now.') });
    }
  },
  updateTask: async (uid, taskId, input) => {
    if (firebaseInitError || !db) {
      set({ error: firebaseInitError?.message ?? 'Invalid Firebase configuration' });
      return;
    }

    const metadata = buildPersistedTaskMetadata(input);
    if (!metadata.title) return;

    const safeEstimate = getSafeEstimate(input.estimatePomos ?? defaultEstimate);
    const safePriority = getSafePriority(input.priority ?? defaultPriority);
    const taskRef = doc(db, 'users', uid, 'tasks', taskId);

    try {
      await runTransaction(db, async (tx) => {
        const snapshot = await tx.get(taskRef);
        if (!snapshot.exists()) return;
        const data = snapshot.data() as Partial<TaskDocFromDb>;
        const previousEstimate = getSafeEstimate(data.estimatePomos);
        const previousRemaining = getSafeRemaining(data.remainingPomos, previousEstimate);
        const nextRemaining = Math.min(previousRemaining, safeEstimate);

        tx.update(taskRef, {
          title: metadata.title,
          estimatePomos: safeEstimate,
          remainingPomos: nextRemaining,
          priority: safePriority,
          notes: metadata.notes,
          category: metadata.category,
          categorySource: metadata.categorySource,
          dailyWindowStart: metadata.dailyWindowStart,
          dailyWindowEnd: metadata.dailyWindowEnd,
          updatedAt: Date.now(),
        });
      });
      set({ error: null });
    } catch (error) {
      set({ error: toUserFacingFirebaseError(error, 'Unable to save task changes right now.') });
    }
  },
  importTasks: async (uid, items) => {
    if (firebaseInitError || !db) {
      set({ error: firebaseInitError?.message ?? 'Invalid Firebase configuration' });
      return { imported: 0, skipped: items.length };
    }
    if (!Array.isArray(items) || items.length === 0) {
      return { imported: 0, skipped: 0 };
    }

    const tasksRef = collection(db, 'users', uid, 'tasks');
    let imported = 0;
    let skipped = 0;
    const baseNow = Date.now();
    let firstError: unknown = null;

    for (let index = 0; index < items.length; index += 1) {
      const raw = items[index];
      const metadata = buildPersistedTaskMetadata(raw);
      if (!metadata.title) {
        skipped += 1;
        continue;
      }

      const safeEstimate = getSafeEstimate(raw.estimatePomos ?? defaultEstimate);
      const safeRemaining = getSafeRemaining(raw.remainingPomos, safeEstimate);
      const safePriority = getSafePriority(raw.priority ?? defaultPriority);
      const createdAt = getSafeTimestamp(raw.createdAt, baseNow + index);
      const updatedCandidate = getSafeTimestamp(raw.updatedAt, createdAt);
      const updatedAt = Math.max(updatedCandidate, createdAt);
      const archivedAt = getSafeArchivedAt(raw.archivedAt);

      try {
        await addDoc(tasksRef, {
          title: metadata.title,
          createdAt,
          updatedAt,
          archivedAt,
          estimatePomos: safeEstimate,
          remainingPomos: safeRemaining,
          priority: safePriority,
          notes: metadata.notes,
          category: metadata.category,
          categorySource: metadata.categorySource,
          dailyWindowStart: metadata.dailyWindowStart,
          dailyWindowEnd: metadata.dailyWindowEnd,
        } satisfies TaskDoc);
        imported += 1;
      } catch (error) {
        skipped += 1;
        if (!firstError) {
          firstError = error;
        }
      }
    }

    if (firstError) {
      set({ error: toUserFacingFirebaseError(firstError, 'Unable to import tasks right now.') });
    } else {
      set({ error: null });
    }

    return { imported, skipped };
  },
  archiveTask: async (uid, taskId) => {
    if (firebaseInitError || !db) {
      set({ error: firebaseInitError?.message ?? 'Invalid Firebase configuration' });
      return;
    }
    const taskRef = doc(db, 'users', uid, 'tasks', taskId);
    try {
      await updateDoc(taskRef, { archivedAt: Date.now(), updatedAt: Date.now() });
      set({ error: null });
    } catch (error) {
      set({ error: toUserFacingFirebaseError(error, 'Unable to archive this task right now.') });
    }
  },
  restoreTask: async (uid, taskId) => {
    if (firebaseInitError || !db) {
      set({ error: firebaseInitError?.message ?? 'Invalid Firebase configuration' });
      return;
    }
    const taskRef = doc(db, 'users', uid, 'tasks', taskId);
    try {
      await updateDoc(taskRef, { archivedAt: null, updatedAt: Date.now() });
      set({ error: null });
    } catch (error) {
      set({ error: toUserFacingFirebaseError(error, 'Unable to restore this task right now.') });
    }
  },
  deleteTask: async (uid, taskId) => {
    if (firebaseInitError || !db) {
      set({ error: firebaseInitError?.message ?? 'Invalid Firebase configuration' });
      return;
    }
    const taskRef = doc(db, 'users', uid, 'tasks', taskId);
    try {
      await deleteDoc(taskRef);
      set({ error: null });
    } catch (error) {
      set({ error: toUserFacingFirebaseError(error, 'Unable to delete this task right now.') });
    }
  },
}));
