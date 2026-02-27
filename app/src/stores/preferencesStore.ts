import { create } from 'zustand';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db, firebaseInitError } from '../firebase';
import { toUserFacingFirebaseError } from '../lib/firebaseErrors';
import {
  DEFAULT_WEEKLY_TARGET,
  sanitizeWeeklyTarget,
} from '../lib/weeklyGoal';
import type { WeeklyPreferencesDoc } from '../types';

type PreferencesState = {
  weeklyTarget: number;
  loading: boolean;
  error: string | null;
  subscribe: (uid: string) => void;
  unsubscribe: () => void;
  updateWeeklyTarget: (uid: string, target: number) => Promise<void>;
  clearError: () => void;
};

let unsubscribeSnapshot: (() => void) | null = null;
let activeUid: string | null = null;
const initializedPreferenceDoc = new Set<string>();

export const usePreferencesStore = create<PreferencesState>((set, get) => ({
  weeklyTarget: DEFAULT_WEEKLY_TARGET,
  loading: true,
  error: null,
  subscribe: (uid: string) => {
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
    set({ loading: true, error: null });
    const preferenceRef = doc(db, 'users', uid, 'preferences', 'weekly');

    unsubscribeSnapshot = onSnapshot(
      preferenceRef,
      (snapshot) => {
        if (!snapshot.exists()) {
          set({ weeklyTarget: DEFAULT_WEEKLY_TARGET, loading: false, error: null });
          if (!initializedPreferenceDoc.has(uid)) {
            void setDoc(preferenceRef, {
              weeklyTarget: DEFAULT_WEEKLY_TARGET,
              updatedAt: Date.now(),
            } satisfies WeeklyPreferencesDoc, { merge: true })
              .then(() => {
                initializedPreferenceDoc.add(uid);
              })
              .catch((error) => {
                set({
                  error: toUserFacingFirebaseError(error, 'Unable to initialize weekly goal settings.'),
                });
              });
          }
          return;
        }

        const data = snapshot.data() as Partial<WeeklyPreferencesDoc>;
        set({
          weeklyTarget: sanitizeWeeklyTarget(data.weeklyTarget),
          loading: false,
          error: null,
        });
      },
      (error) => {
        set({
          error: toUserFacingFirebaseError(error, 'Unable to load weekly goal settings right now.'),
          loading: false,
        });
      },
    );
  },
  unsubscribe: () => {
    if (unsubscribeSnapshot) {
      unsubscribeSnapshot();
      unsubscribeSnapshot = null;
    }
    activeUid = null;
    set({ weeklyTarget: DEFAULT_WEEKLY_TARGET, loading: false, error: null });
  },
  updateWeeklyTarget: async (uid: string, target: number) => {
    if (firebaseInitError || !db) {
      set({ error: firebaseInitError?.message ?? 'Invalid Firebase configuration' });
      return;
    }
    const nextTarget = sanitizeWeeklyTarget(target);
    const previousTarget = get().weeklyTarget;
    const preferenceRef = doc(db, 'users', uid, 'preferences', 'weekly');

    set({ weeklyTarget: nextTarget, error: null });
    try {
      await setDoc(preferenceRef, {
        weeklyTarget: nextTarget,
        updatedAt: Date.now(),
      } satisfies WeeklyPreferencesDoc, { merge: true });
      initializedPreferenceDoc.add(uid);
      set({ error: null });
    } catch (error) {
      set({
        weeklyTarget: previousTarget,
        error: toUserFacingFirebaseError(error, 'Unable to update weekly target right now.'),
      });
    }
  },
  clearError: () => set({ error: null }),
}));
