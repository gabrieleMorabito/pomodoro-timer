import { createPortal } from 'react-dom';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAuthStore } from '../stores/authStore';
import { usePreferencesStore } from '../stores/preferencesStore';
import { useSessionsStore } from '../stores/sessionsStore';
import {
  buildWeeklyGoalMetrics,
  MAX_WEEKLY_TARGET,
  MIN_WEEKLY_TARGET,
  sanitizeWeeklyTarget,
} from '../lib/weeklyGoal';

type WeeklyGoalCardProps = {
  variant?: 'card' | 'toolbar';
};

const statusLabelMap = {
  done: 'Target reached',
  'in-line': 'On pace',
  behind: 'Behind pace',
} as const;

const statusClassMap = {
  done: 'weekly-pace-done',
  'in-line': 'weekly-pace-in-line',
  behind: 'weekly-pace-behind',
} as const;

const toolbarStatusLabelMap = {
  done: 'Done',
  'in-line': 'On pace',
  behind: 'Behind',
} as const;

const formatDailyPace = (value: number) => (value >= 10 ? value.toFixed(0) : value.toFixed(1));

const WeeklyGoalCard = ({ variant = 'card' }: WeeklyGoalCardProps) => {
  const { user } = useAuthStore();
  const { sessions } = useSessionsStore();
  const {
    weeklyTarget,
    loading,
    error,
    updateWeeklyTarget,
    clearError,
  } = usePreferencesStore();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftTarget, setDraftTarget] = useState(() => String(weeklyTarget));

  const metrics = useMemo(
    () => buildWeeklyGoalMetrics(sessions, weeklyTarget),
    [sessions, weeklyTarget],
  );
  const progressPercent = Math.round(metrics.progressRatio * 100);

  const detailedHint = useMemo(() => {
    if (metrics.status === 'done') {
      return 'Target reached. Keep this pace to sustain consistency.';
    }
    const dailyPace = formatDailyPace(metrics.requiredPerDay);
    const dayLabel = metrics.daysLeft === 1 ? 'day' : 'days';
    return `Need around ${dailyPace}/day for the next ${metrics.daysLeft} ${dayLabel}.`;
  }, [metrics]);

  const openDetails = useCallback((withEdit: boolean) => {
    setDraftTarget(String(weeklyTarget));
    setEditing(withEdit);
    setDetailsOpen(true);
  }, [weeklyTarget]);

  const closeDetails = useCallback(() => {
    setDetailsOpen(false);
    setEditing(false);
    setDraftTarget(String(weeklyTarget));
  }, [weeklyTarget]);

  useEffect(() => {
    if (!detailsOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeDetails();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [detailsOpen, closeDetails]);

  useEffect(() => {
    if (!detailsOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [detailsOpen]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) return;
    const parsed = Number(draftTarget);
    if (!Number.isFinite(parsed)) return;
    const next = sanitizeWeeklyTarget(parsed);
    await updateWeeklyTarget(user.uid, next);
    setDraftTarget(String(next));
    if (!usePreferencesStore.getState().error) {
      setEditing(false);
    }
  };

  const detailsModal = detailsOpen ? createPortal(
    <div className="modal-backdrop weekly-goal-modal-backdrop" role="presentation" onClick={closeDetails}>
      <div
        className="panel surface modal-card weekly-goal-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="weekly-goal-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="weekly-goal-modal-head">
          <div>
            <p className="overline">Weekly Objective</p>
            <h3 id="weekly-goal-modal-title">Mission Pace Details</h3>
            <p className="subtle">{detailedHint}</p>
          </div>
          <button className="ghost-btn" type="button" onClick={closeDetails}>
            Close
          </button>
        </div>

        <div className="weekly-goal-meter" style={{ ['--goal-progress' as string]: metrics.progressRatio.toString() }}>
          <div className="weekly-goal-meter-core">
            <p className="weekly-goal-value">{metrics.completed}</p>
            <p className="subtle">of {metrics.target} focus sessions</p>
          </div>
        </div>

        <div className="weekly-goal-modal-grid">
          <article className="stat-card">
            <p className="overline">Status</p>
            <p className="stat-value">{statusLabelMap[metrics.status]}</p>
          </article>
          <article className="stat-card">
            <p className="overline">Progress</p>
            <p className="stat-value">{progressPercent}%</p>
          </article>
          <article className="stat-card">
            <p className="overline">Remaining</p>
            <p className="stat-value">{metrics.remaining}</p>
          </article>
          <article className="stat-card">
            <p className="overline">Needed/day</p>
            <p className="stat-value">{formatDailyPace(metrics.requiredPerDay)}</p>
          </article>
        </div>

        {editing ? (
          <form className="weekly-target-form" onSubmit={handleSubmit}>
            <label className="field">
              <span>Weekly target</span>
              <input
                type="number"
                min={MIN_WEEKLY_TARGET}
                max={MAX_WEEKLY_TARGET}
                step={1}
                value={draftTarget}
                onChange={(event) => setDraftTarget(event.target.value)}
                onBlur={() => {
                  const parsed = Number(draftTarget);
                  if (!Number.isFinite(parsed)) {
                    setDraftTarget(String(weeklyTarget));
                    return;
                  }
                  setDraftTarget(String(sanitizeWeeklyTarget(parsed)));
                }}
              />
            </label>
            <div className="weekly-target-actions">
              <button className="primary-btn" type="submit" disabled={loading}>
                Save target
              </button>
              <button
                className="ghost-btn"
                type="button"
                onClick={() => {
                  setEditing(false);
                  setDraftTarget(String(weeklyTarget));
                }}
                disabled={loading}
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div className="weekly-target-actions">
            <button className="ghost-btn" type="button" onClick={() => openDetails(true)} disabled={loading || !user}>
              Edit target
            </button>
          </div>
        )}

        {loading && (
          <p className="subtle weekly-goal-loading" aria-live="polite">
            Syncing weekly objective...
          </p>
        )}

        {error && (
          <div className="error-banner" role="alert">
            {error}{' '}
            <button className="link-btn" type="button" onClick={clearError}>
              Close
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  ) : null;

  if (variant === 'toolbar') {
    return (
      <>
        <div className="timer-weekly-toolbar" role="group" aria-label="Weekly objective summary">
          <div className="timer-weekly-toolbar-left">
            <p className="timer-weekly-count">
              <span className="timer-weekly-count-value">{metrics.completed}</span>
              <span className="timer-weekly-count-sep"> / </span>
              <span className="timer-weekly-count-value">{metrics.target}</span>
              <span className="timer-weekly-count-label"> sessions</span>
            </p>
            <span
              className={`timer-weekly-status timer-weekly-status-${metrics.status}`}
              aria-label={`Weekly pace: ${statusLabelMap[metrics.status]}`}
              title={statusLabelMap[metrics.status]}
            >
              {toolbarStatusLabelMap[metrics.status]}
            </span>
          </div>
          <button className="task-header-link timer-weekly-open-link" type="button" onClick={() => openDetails(false)}>
            Weekly details
          </button>
        </div>
        {detailsModal}
      </>
    );
  }

  return (
    <>
      <section className="weekly-goal-card" aria-labelledby="weekly-goal-title">
        <h3 className="visually-hidden" id="weekly-goal-title">
          Weekly objective
        </h3>

        <div className="weekly-goal-inline-stats weekly-goal-inline-stats--compact">
          <p className="weekly-goal-inline-value">
            {metrics.completed}
            <span> / {metrics.target} sessions</span>
          </p>
          <span className={`chip weekly-pace-chip ${statusClassMap[metrics.status]}`}>{statusLabelMap[metrics.status]}</span>
        </div>

        <div className="weekly-progress-track" aria-hidden="true">
          <span style={{ ['--goal-progress' as string]: metrics.progressRatio.toString() }} />
        </div>

        <button className="ghost-btn weekly-goal-open-btn" type="button" onClick={() => openDetails(false)}>
          Weekly details
        </button>
      </section>
      {detailsModal}
    </>
  );
};

export default WeeklyGoalCard;
