import { useAuthStore } from '../stores/authStore';
import Login from './Login';
import Dashboard from './Dashboard';
import { firebaseInitError } from '../firebase';

const AuthGate = () => {
  const { user, loading } = useAuthStore();

  if (firebaseInitError) {
    return (
      <div className="screen center" role="alert" aria-live="assertive">
        <div className="orbital-loader" aria-hidden="true"></div>
        <p className="subtle">Firebase configuration error:</p>
        <p className="task-title">{firebaseInitError.message}</p>
        <p className="subtle">Update your <code>.env</code> keys and rebuild.</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="screen center" role="status" aria-live="polite" aria-busy="true">
        <div className="orbital-loader" aria-label="Loading"></div>
        <p className="subtle">Syncing timeline...</p>
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  return <Dashboard />;
};

export default AuthGate;
