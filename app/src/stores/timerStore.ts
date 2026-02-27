import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  setDoc,
  collection,
  addDoc,
} from 'firebase/firestore';
import { db, firebaseInitError } from '../firebase';
import { clamp, minutesToMs, nowMs } from '../lib/time';
import { getIsLeader } from '../lib/leaderElection';
import { notifySessionComplete, playEndSound, getNotificationPermission } from '../lib/notifications';
import { onTick, startTicker, stopTicker, terminateTicker } from '../lib/timerWorkerClient';
import type { TaskDoc, TimerMode, TimerSettings, TimerStateDoc } from '../types';

type TimerStore = TimerStateDoc & {
  uid: string | null;
  notifyPromptVisible: boolean;
  error: string | null;
  init: (uid: string) => void;
  shutdown: () => void;
  start: () => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  reset: () => Promise<void>;
  skip: () => Promise<void>;
  setActiveTask: (taskId: string | null) => Promise<void>;
  updateSettings: (next: Partial<TimerSettings>) => Promise<void>;
  hideNotificationPrompt: () => void;
  clearError: () => void;
  tick: (now: number) => void;
};

const defaultSettings: TimerSettings = {
  focusMinutes: 25,
  breakMinutes: 5,
  longBreakMinutes: 15,
  longBreakEvery: 4,
  soundEnabled: true,
};

const pickTimerStateDoc = (state: TimerStateDoc): TimerStateDoc => ({
  status: state.status,
  mode: state.mode,
  cycle: state.cycle,
  endAt: state.endAt,
  remainingMs: state.remainingMs,
  startedAt: state.startedAt,
  activeTaskId: state.activeTaskId,
  settings: state.settings,
  updatedAt: state.updatedAt,
});

const getDurationMs = (mode: TimerMode, settings: TimerSettings) => {
  if (mode === 'focus') return minutesToMs(settings.focusMinutes);
  if (mode === 'break') return minutesToMs(settings.breakMinutes);
  return minutesToMs(settings.longBreakMinutes);
};

const buildDefaultState = (): TimerStateDoc => ({
  status: 'idle',
  mode: 'focus',
  cycle: 1,
  endAt: null,
  remainingMs: minutesToMs(defaultSettings.focusMinutes),
  startedAt: null,
  activeTaskId: null,
  settings: { ...defaultSettings },
  updatedAt: 0,
});

const getErrorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

const normalizeState = (state: TimerStateDoc): TimerStateDoc => {
  const settings = { ...defaultSettings, ...state.settings };
  const remainingMs = state.remainingMs ?? getDurationMs(state.mode, settings);
  return {
    ...pickTimerStateDoc(state),
    settings,
    remainingMs,
  };
};

const computeNext = (mode: TimerMode, cycle: number, settings: TimerSettings) => {
  if (mode === 'focus') {
    if (cycle >= settings.longBreakEvery) {
      return { mode: 'long_break' as TimerMode, cycle };
    }
    return { mode: 'break' as TimerMode, cycle };
  }

  if (mode === 'break') {
    return { mode: 'focus' as TimerMode, cycle: Math.min(settings.longBreakEvery, cycle + 1) };
  }

  return { mode: 'focus' as TimerMode, cycle: 1 };
};

let unsubscribe: (() => void) | null = null;
let tickUnsub: (() => void) | null = null;
let visibilityHandler: (() => void) | null = null;

const DRIFT_TOLERANCE_MS = 1000;
const SKEW_HEAL_MS = 60_000;

const saveState = async (uid: string, state: TimerStateDoc) => {
  const ref = doc(db!, 'users', uid, 'timerState', 'current');
  await setDoc(ref, state, { merge: true });
};

const logSession = async (uid: string, data: { mode: TimerMode; startedAt: number | null; endedAt: number; durationMs: number; taskId: string | null; skipped?: boolean; cycle: number }) => {
  const ref = collection(db!, 'users', uid, 'sessions');
  await addDoc(ref, {
    mode: data.mode,
    startedAt: data.startedAt,
    endedAt: data.endedAt,
    durationMs: data.durationMs,
    taskId: data.taskId,
    cycle: data.cycle,
    skipped: Boolean(data.skipped),
    createdAt: Date.now(),
  });
};

const decrementTaskRemaining = async (uid: string, taskId: string) => {
  const taskRef = doc(db!, 'users', uid, 'tasks', taskId);
  await runTransaction(db!, async (tx) => {
    const snapshot = await tx.get(taskRef);
    if (!snapshot.exists()) return;
    const data = snapshot.data() as Partial<TaskDoc>;
    const estimate = clamp(
      typeof data.estimatePomos === 'number' ? Math.round(data.estimatePomos) : 1,
      1,
      10,
    );
    const currentRemaining = clamp(
      typeof data.remainingPomos === 'number' ? Math.round(data.remainingPomos) : estimate,
      0,
      estimate,
    );
    const nextRemaining = Math.max(0, currentRemaining - 1);
    tx.update(taskRef, { remainingPomos: nextRemaining, updatedAt: Date.now() });
  });
};

export const useTimerStore = create<TimerStore>()(
  persist(
    (set, get) => ({
      ...buildDefaultState(),
      uid: null,
      notifyPromptVisible: false,
      error: null,
      init: (uid: string) => {
        if (firebaseInitError || !db) {
          set({ error: firebaseInitError?.message ?? 'Invalid Firebase configuration' });
          return;
        }
        const state = get();
        if (state.uid && state.uid !== uid) {
          set({ ...buildDefaultState(), uid: null, notifyPromptVisible: false, error: null });
        }
        if (state.uid === uid && unsubscribe) return;
        set({ uid, error: null });

        startTicker(1000);
        if (!tickUnsub) {
          tickUnsub = onTick((now) => get().tick(now));
        }

        if (!visibilityHandler) {
          visibilityHandler = () => get().tick(nowMs());
          document.addEventListener('visibilitychange', visibilityHandler);
        }

        const ref = doc(db!, 'users', uid, 'timerState', 'current');
        unsubscribe = onSnapshot(
          ref,
          (snapshot) => {
          if (!snapshot.exists()) {
            const defaultState = buildDefaultState();
            void saveState(uid, { ...defaultState, updatedAt: Date.now() }).catch((error) => {
              set({ error: getErrorMessage(error) });
            });
            return;
          }
          const data = normalizeState(snapshot.data() as TimerStateDoc);
          const currentUpdated = get().updatedAt ?? 0;
          if (
            data.updatedAt >= currentUpdated - DRIFT_TOLERANCE_MS
            || currentUpdated - data.updatedAt > SKEW_HEAL_MS
          ) {
            set(data);
          }
          },
          (error) => {
            set({ error: error.message });
          },
        );

        getDoc(ref).catch(() => {
          // Ignore read errors for now.
        });
      },
      shutdown: () => {
        unsubscribe?.();
        unsubscribe = null;
        tickUnsub?.();
        tickUnsub = null;
        stopTicker();
        if (visibilityHandler) {
          document.removeEventListener('visibilitychange', visibilityHandler);
          visibilityHandler = null;
        }
        terminateTicker();
        set({ ...buildDefaultState(), uid: null, notifyPromptVisible: false, error: null });
      },
      start: async () => {
        const state = get();
        if (firebaseInitError || !db) {
          set({ error: firebaseInitError?.message ?? 'Invalid Firebase configuration' });
          return;
        }
        if (!state.uid || state.status === 'running') return;
        if (!getIsLeader()) {
          set({ error: 'Action unavailable in this tab (not leader).' });
          return;
        }
        const now = nowMs();
        const durationMs = getDurationMs(state.mode, state.settings);
        const base = pickTimerStateDoc(state);
        const updated: TimerStateDoc = {
          ...base,
          status: 'running',
          endAt: now + durationMs,
          remainingMs: durationMs,
          startedAt: now,
          updatedAt: now,
        };

        if (getNotificationPermission() === 'default') {
          set({ notifyPromptVisible: true });
        }

        set({ ...updated, error: null });
        try {
          await saveState(state.uid, updated);
        } catch (error) {
          set({ error: getErrorMessage(error) });
        }
      },
      pause: async () => {
        const state = get();
        if (firebaseInitError || !db) {
          set({ error: firebaseInitError?.message ?? 'Invalid Firebase configuration' });
          return;
        }
        if (!state.uid || state.status !== 'running' || !state.endAt) return;
        if (!getIsLeader()) {
          set({ error: 'Action unavailable in this tab (not leader).' });
          return;
        }
        const now = nowMs();
        const remainingMs = Math.max(0, state.endAt - now);
        const base = pickTimerStateDoc(state);
        const updated: TimerStateDoc = {
          ...base,
          status: 'paused',
          endAt: null,
          remainingMs,
          updatedAt: now,
        };
        set({ ...updated, error: null });
        try {
          await saveState(state.uid, updated);
        } catch (error) {
          set({ error: getErrorMessage(error) });
        }
      },
      resume: async () => {
        const state = get();
        if (firebaseInitError || !db) {
          set({ error: firebaseInitError?.message ?? 'Invalid Firebase configuration' });
          return;
        }
        if (!state.uid || state.status !== 'paused' || state.remainingMs === null) return;
        if (!getIsLeader()) {
          set({ error: 'Action unavailable in this tab (not leader).' });
          return;
        }
        const now = nowMs();
        const base = pickTimerStateDoc(state);
        const updated: TimerStateDoc = {
          ...base,
          status: 'running',
          endAt: now + state.remainingMs,
          updatedAt: now,
        };
        set({ ...updated, error: null });
        try {
          await saveState(state.uid, updated);
        } catch (error) {
          set({ error: getErrorMessage(error) });
        }
      },
      reset: async () => {
        const state = get();
        if (firebaseInitError || !db) {
          set({ error: firebaseInitError?.message ?? 'Invalid Firebase configuration' });
          return;
        }
        if (!state.uid) return;
        if (!getIsLeader()) {
          set({ error: 'Action unavailable in this tab (not leader).' });
          return;
        }
        const now = nowMs();
        const base = pickTimerStateDoc(state);
        const resetState: TimerStateDoc = {
          ...base,
          status: 'idle',
          mode: 'focus',
          cycle: 1,
          endAt: null,
          remainingMs: getDurationMs('focus', state.settings),
          startedAt: null,
          updatedAt: now,
        };
        set({ ...resetState, error: null });
        try {
          await saveState(state.uid, resetState);
        } catch (error) {
          set({ error: getErrorMessage(error) });
        }
      },
      skip: async () => {
        const state = get();
        if (firebaseInitError || !db) {
          set({ error: firebaseInitError?.message ?? 'Invalid Firebase configuration' });
          return;
        }
        if (!state.uid) return;
        if (!getIsLeader()) {
          set({ error: 'Action unavailable in this tab (not leader).' });
          return;
        }
        const now = nowMs();
        const durationMs = getDurationMs(state.mode, state.settings);
        const next = computeNext(state.mode, state.cycle, state.settings);
        const nextDurationMs = getDurationMs(next.mode, state.settings);
        const base = pickTimerStateDoc(state);
        const updated: TimerStateDoc = {
          ...base,
          status: 'idle',
          mode: next.mode,
          cycle: next.cycle,
          endAt: null,
          remainingMs: nextDurationMs,
          startedAt: null,
          updatedAt: now,
        };

        set({ ...updated, error: null });
        try {
          await saveState(state.uid, updated);
          await logSession(state.uid, {
            mode: state.mode,
            startedAt: state.startedAt,
            endedAt: now,
            durationMs,
            taskId: state.activeTaskId,
            skipped: true,
            cycle: state.cycle,
          });
        } catch (error) {
          set({ error: getErrorMessage(error) });
        }
      },
      setActiveTask: async (taskId) => {
        const state = get();
        if (firebaseInitError || !db) {
          set({ error: firebaseInitError?.message ?? 'Invalid Firebase configuration' });
          return;
        }
        if (!state.uid) return;
        if (!getIsLeader()) {
          set({ error: 'Action unavailable in this tab (not leader).' });
          return;
        }
        const now = nowMs();
        const base = pickTimerStateDoc(state);
        const updated: TimerStateDoc = {
          ...base,
          activeTaskId: taskId,
          updatedAt: now,
        };
        set({ ...updated, error: null });
        try {
          await saveState(state.uid, updated);
        } catch (error) {
          set({ error: getErrorMessage(error) });
        }
      },
      updateSettings: async (next) => {
        const state = get();
        if (firebaseInitError || !db) {
          set({ error: firebaseInitError?.message ?? 'Invalid Firebase configuration' });
          return;
        }
        if (!state.uid) return;
        if (!getIsLeader()) {
          set({ error: 'Action unavailable in this tab (not leader).' });
          return;
        }
        const now = nowMs();
        const settings = {
          ...state.settings,
          ...next,
          focusMinutes: clamp(next.focusMinutes ?? state.settings.focusMinutes, 1, 240),
          breakMinutes: clamp(next.breakMinutes ?? state.settings.breakMinutes, 1, 240),
          longBreakMinutes: clamp(next.longBreakMinutes ?? state.settings.longBreakMinutes, 1, 240),
          longBreakEvery: clamp(next.longBreakEvery ?? state.settings.longBreakEvery, 2, 20),
        };
        const base = pickTimerStateDoc(state);
        const updated: TimerStateDoc = {
          ...base,
          settings,
          remainingMs: state.status === 'running' || state.status === 'paused'
            ? (state.remainingMs ?? getDurationMs(state.mode, settings))
            : getDurationMs(state.mode, settings),
          updatedAt: now,
        };
        set({ ...updated, error: null });
        try {
          await saveState(state.uid, updated);
        } catch (error) {
          set({ error: getErrorMessage(error) });
        }
      },
      hideNotificationPrompt: () => set({ notifyPromptVisible: false }),
      clearError: () => set({ error: null }),
      tick: (now) => {
        const state = get();
        if (state.status !== 'running' || !state.endAt) return;
        const remainingMs = Math.max(0, state.endAt - now);
        if (remainingMs <= 0) {
          if (!getIsLeader()) {
            set({ remainingMs: 0 });
            return;
          }
          const durationMs = getDurationMs(state.mode, state.settings);
          const next = computeNext(state.mode, state.cycle, state.settings);
          const nextDurationMs = getDurationMs(next.mode, state.settings);
          const base = pickTimerStateDoc(state);
          const updated: TimerStateDoc = {
            ...base,
            status: 'idle',
            mode: next.mode,
            cycle: next.cycle,
            endAt: null,
            remainingMs: nextDurationMs,
            startedAt: null,
            updatedAt: now,
          };
          set(updated);
          if (state.uid) {
            saveState(state.uid, updated).catch((error) => set({ error: getErrorMessage(error) }));
            logSession(state.uid, {
              mode: state.mode,
              startedAt: state.startedAt,
              endedAt: now,
              durationMs,
              taskId: state.activeTaskId,
              cycle: state.cycle,
            }).catch((error) => set({ error: getErrorMessage(error) }));
            if (state.mode === 'focus' && state.activeTaskId) {
              decrementTaskRemaining(state.uid, state.activeTaskId)
                .catch((error) => set({ error: getErrorMessage(error) }));
            }
          }
          if (getIsLeader()) {
            notifySessionComplete(state.mode);
            if (state.settings.soundEnabled) {
              playEndSound(state.mode);
            }
          }
          return;
        }
        set({ remainingMs });
      },
    }),
    {
      name: 'ot-timer',
      partialize: (state) => ({
        uid: state.uid,
        status: state.status,
        mode: state.mode,
        cycle: state.cycle,
        endAt: state.endAt,
        remainingMs: state.remainingMs,
        startedAt: state.startedAt,
        activeTaskId: state.activeTaskId,
        settings: state.settings,
        updatedAt: state.updatedAt,
      }),
    },
  ),
);
