import { useEffect, useState } from 'react';
import { useAuthStore } from '../stores/authStore';
import { useTasksStore } from '../stores/tasksStore';
import { useSessionsStore } from '../stores/sessionsStore';
import { usePreferencesStore } from '../stores/preferencesStore';
import { useTimerStore } from '../stores/timerStore';
import { initLeaderElection, stopLeaderElection } from '../lib/leaderElection';
import Header from './Header';
import TimerPanel from './TimerPanel';
import TaskPanel from './TaskPanel';
import StatsPanel from './StatsPanel';
import SettingsPanel from './SettingsPanel';
import NotificationPrompt from './NotificationPrompt';
import Footer from './Footer';
import { applySeo } from '../lib/seo';

type DashboardView = 'focus' | 'stats';

const normalizePathname = (pathname: string) => {
  if (pathname === '/') return '/';
  return pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
};

const getViewFromPath = (pathname: string): DashboardView | null => {
  const normalized = normalizePathname(pathname);
  if (normalized === '/') return 'focus';
  if (normalized === '/stats') return 'stats';
  return null;
};

const getPathForView = (view: DashboardView) => (view === 'stats' ? '/stats' : '/');

const Dashboard = () => {
  const { user } = useAuthStore();
  const { subscribe, unsubscribe } = useTasksStore();
  const {
    subscribe: subscribeSessions,
    unsubscribe: unsubscribeSessions,
  } = useSessionsStore();
  const {
    subscribe: subscribePreferences,
    unsubscribe: unsubscribePreferences,
  } = usePreferencesStore();
  const { init, shutdown } = useTimerStore();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [view, setView] = useState<DashboardView>(() => getViewFromPath(window.location.pathname) ?? 'focus');

  useEffect(() => {
    if (!user) return;
    initLeaderElection();
    subscribe(user.uid);
    subscribeSessions(user.uid);
    subscribePreferences(user.uid);
    init(user.uid);
    return () => {
      unsubscribe();
      unsubscribeSessions();
      unsubscribePreferences();
      shutdown();
      stopLeaderElection();
    };
  }, [
    user,
    subscribe,
    unsubscribe,
    subscribeSessions,
    unsubscribeSessions,
    subscribePreferences,
    unsubscribePreferences,
    init,
    shutdown,
  ]);

  useEffect(() => {
    const currentView = getViewFromPath(window.location.pathname);
    if (currentView) return;
    window.history.replaceState(null, '', getPathForView('focus'));
  }, []);

  useEffect(() => {
    const isStats = view === 'stats';
    applySeo({
      title: isStats
        ? 'Personal Pomodoro Stats | Temporal Horizon'
        : 'Personal Pomodoro Workspace | Temporal Horizon',
      description: isStats
        ? 'Private statistics dashboard for your pomodoro sessions and task activity.'
        : 'Private pomodoro workspace for focus sessions and task management.',
      path: isStats ? '/stats' : '/',
      robots: 'noindex,nofollow',
      includeStructuredData: false,
    });
  }, [view]);

  useEffect(() => {
    const handlePopState = () => {
      const nextView = getViewFromPath(window.location.pathname);
      if (nextView) {
        setView(nextView);
        return;
      }
      window.history.replaceState(null, '', getPathForView('focus'));
      setView('focus');
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  const navigateToView = (nextView: DashboardView) => {
    const nextPath = getPathForView(nextView);
    if (normalizePathname(window.location.pathname) !== nextPath) {
      window.history.pushState(null, '', nextPath);
    }
    setView(nextView);
  };

  return (
    <div className="dashboard">
      <Header
        view={view}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenStats={() => navigateToView('stats')}
        onOpenFocus={() => navigateToView('focus')}
      />
      {view === 'focus' ? (
        <main className="main-grid">
          <section className="panel surface panel-snap panel-focus">
            <div className="focus-stack">
              <TimerPanel />
            </div>
          </section>
          <section className="panel surface panel--delay-1 panel-snap panel-tasks">
            <TaskPanel />
          </section>
        </main>
      ) : (
        <main className="stats-page">
          <section className="panel surface stats-page-panel panel-stats">
            <StatsPanel />
          </section>
        </main>
      )}
      <Footer />
      <SettingsPanel open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <NotificationPrompt />
    </div>
  );
};

export default Dashboard;
