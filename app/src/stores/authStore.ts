import { create } from 'zustand';
import {
  type User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  signInWithPopup,
} from 'firebase/auth';
import { auth, googleProvider, firebaseInitError } from '../firebase';

type AuthState = {
  user: User | null;
  loading: boolean;
  initialized: boolean;
  error: string | null;
  init: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
};

let unsubscribe: (() => void) | null = null;

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  loading: true,
  initialized: false,
  error: null,
  init: () => {
    if (firebaseInitError || !auth) {
      set({ error: firebaseInitError?.message ?? 'Invalid Firebase configuration', loading: false, initialized: true, user: null });
      return;
    }
    set((state) => {
      if (state.initialized) return state;
      return { ...state, initialized: true, loading: true };
    });
    if (unsubscribe) return;
    unsubscribe = onAuthStateChanged(auth, (user) => {
      set({ user, loading: false });
    });
  },
  signIn: async (email, password) => {
    if (firebaseInitError || !auth) {
      set({ error: firebaseInitError?.message ?? 'Invalid Firebase configuration', loading: false });
      return;
    }
    set({ loading: true, error: null });
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
      set({ error: (error as Error).message, loading: false });
      return;
    }
    set({ loading: false });
  },
  signUp: async (email, password) => {
    if (firebaseInitError || !auth) {
      set({ error: firebaseInitError?.message ?? 'Invalid Firebase configuration', loading: false });
      return;
    }
    set({ loading: true, error: null });
    try {
      await createUserWithEmailAndPassword(auth, email, password);
    } catch (error) {
      set({ error: (error as Error).message, loading: false });
      return;
    }
    set({ loading: false });
  },
  signInWithGoogle: async () => {
    if (firebaseInitError || !auth) {
      set({ error: firebaseInitError?.message ?? 'Invalid Firebase configuration', loading: false });
      return;
    }
    set({ loading: true, error: null });
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      set({ error: (error as Error).message, loading: false });
      return;
    }
    set({ loading: false });
  },
  logout: async () => {
    if (firebaseInitError || !auth) {
      set({ error: firebaseInitError?.message ?? 'Invalid Firebase configuration', loading: false });
      return;
    }
    set({ loading: true, error: null });
    try {
      await signOut(auth);
    } catch (error) {
      set({ error: (error as Error).message, loading: false });
      return;
    }
    set({ loading: false });
  },
  clearError: () => set({ error: null }),
}));
