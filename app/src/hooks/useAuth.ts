import { useAuthStore } from '../stores/authStore';

export const useAuth = () => {
  const { user, loading, error, signIn, signUp, signInWithGoogle, logout, clearError } = useAuthStore();
  return { user, loading, error, signIn, signUp, signInWithGoogle, logout, clearError };
};
