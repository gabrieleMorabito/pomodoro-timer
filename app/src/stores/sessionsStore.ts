import { create } from 'zustand';
import {
  collection,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { db, firebaseInitError } from '../firebase';
import type { Session, SessionDoc } from '../types';

type SessionsState = {
  sessions: Session[];
  loading: boolean;
  error: string | null;
  subscribe: (uid: string) => void;
  unsubscribe: () => void;
};

let unsubscribeSnapshot: (() => void) | null = null;
let activeUid: string | null = null;

export const useSessionsStore = create<SessionsState>((set) => ({
  sessions: [],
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
    set({ loading: true, sessions: [], error: null });
    const sessionsRef = collection(db, 'users', uid, 'sessions');
    const q = query(sessionsRef, orderBy('endedAt', 'desc'));
    unsubscribeSnapshot = onSnapshot(
      q,
      (snapshot) => {
        const sessions = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as SessionDoc),
        }));
        set({ sessions, loading: false });
      },
      (error) => {
        set({ error: error.message, loading: false });
      },
    );
  },
  unsubscribe: () => {
    if (unsubscribeSnapshot) {
      unsubscribeSnapshot();
      unsubscribeSnapshot = null;
    }
    activeUid = null;
    set({ sessions: [], loading: false, error: null });
  },
}));
