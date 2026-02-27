import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../hooks/useAuth';
import { applySeo } from '../lib/seo';
import { getAssetUrl } from '../lib/assetUrl';

const Login = () => {
  const { signIn, signUp, signInWithGoogle, error, clearError, loading } = useAuth();
  const logoSrc = getAssetUrl('/icons/icon.png');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);

  useEffect(() => {
    applySeo({
      title: 'Free Pomodoro Timer | Temporal Horizon by Gabriele Morabito',
      description:
        'Free pomodoro timer (tomato timer) to manage focus sessions, tasks, priorities, and stats export in one app.',
      path: '/',
      robots: 'index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1',
    });
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    clearError();
    if (isSignUp) {
      await signUp(email, password);
      return;
    }
    await signIn(email, password);
  };

  return (
    <div className="screen">
      <div className="void-bg" aria-hidden="true"></div>
      <div className="login-card surface">
        <div className="login-header">
          <div className="brand-icon" aria-hidden="true">
            <img className="brand-logo" src={logoSrc} alt="Temporal Horizon logo" />
          </div>
          <div className="brand-copy">
            <h1 className="brand-title login-title">Temporal</h1>
            <h1 className="brand-title login-title">Horizon</h1>
            <p className="subtle">Access your focus missions.</p>
            <p className="login-seo-copy visually-hidden">
              Free pomodoro timer (tomato timer) by Gabriele Morabito to track tasks, priorities, and focus sessions.
            </p>
          </div>
        </div>
        <form className="form" onSubmit={handleSubmit}>
          <label className="field">
            <span>Email</span>
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              type="password"
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              minLength={6}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          {error && (
            <div className="error-banner" role="alert">
              {error}
            </div>
          )}
          <div className="login-actions">
            <button className="primary-btn" type="submit" disabled={loading}>
              {isSignUp ? 'Create account' : 'Sign in'}
            </button>
            <button className="ghost-btn" type="button" onClick={() => signInWithGoogle()} disabled={loading}>
              Sign in with Google
            </button>
            <button
              className="link-btn"
              type="button"
              onClick={() => setIsSignUp((value) => !value)}
            >
              {isSignUp ? 'Already have an account? Sign in' : 'New here? Create account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default Login;
