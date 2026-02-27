import { useMemo } from 'react';
import { useTasksStore } from '../stores/tasksStore';
import { useTimerStore } from '../stores/timerStore';
import { formatDuration, minutesToMs } from '../lib/time';
import WeeklyGoalCard from './WeeklyGoalCard';

type TimerControlAction = 'start' | 'resume' | 'pause' | 'reset' | 'skip';

const timerControlIconSrcMap: Record<TimerControlAction, string> = {
  start: '/icons/lordicon/timer-play.json',
  resume: '/icons/lordicon/timer-play.json',
  pause: '/icons/lordicon/timer-pause.json',
  reset: '/icons/lordicon/timer-reset.json',
  skip: '/icons/lordicon/timer-skip.json',
};

const timerControlIconColorsByTone = {
  primary: 'primary:#04131c,secondary:#0f3d52,tertiary:#1a667d,quaternary:#021018',
  ghost: 'primary:#eef8ff,secondary:#8af0ff,tertiary:#49d6ff,quaternary:#d8ffef',
} as const;

const timerControlIconColorsByAction: Record<TimerControlAction, string> = {
  start: timerControlIconColorsByTone.primary,
  resume: timerControlIconColorsByTone.primary,
  pause: 'primary:#fff8e7,secondary:#ffd37a,tertiary:#ffb347,quaternary:#fff0c7',
  reset: 'primary:#eef8ff,secondary:#9fd7ff,tertiary:#60b6ff,quaternary:#dff1ff',
  skip: 'primary:#ffffff,secondary:#f2fbff,tertiary:#dff3ff,quaternary:#ecf7ff',
};

type TimerIconButtonProps = {
  action: TimerControlAction;
  label: string;
  tone?: 'primary' | 'ghost';
  onClick: () => void;
  disabled?: boolean;
};

const TimerIconButton = ({
  action,
  label,
  tone = 'ghost',
  onClick,
  disabled = false,
}: TimerIconButtonProps) => (
  <button
    className={`${tone === 'primary' ? 'primary-btn' : 'ghost-btn'} timer-icon-btn timer-icon-btn--${action} ${tone === 'primary' ? 'timer-icon-btn-primary' : ''}`}
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-label={label}
    title={label}
    data-action={action}
  >
    <span className={`timer-btn-icon timer-btn-icon-${action}`} aria-hidden="true">
      <lord-icon
        src={timerControlIconSrcMap[action]}
        trigger="hover"
        target={`.timer-icon-btn--${action}`}
        colors={timerControlIconColorsByAction[action] ?? timerControlIconColorsByTone[tone]}
        stroke="bold"
      />
    </span>
    <span className="visually-hidden">{label}</span>
  </button>
);

const TimerPanel = () => {
  const {
    status,
    mode,
    cycle,
    remainingMs,
    settings,
    error,
    clearError,
    start,
    pause,
    resume,
    reset,
    skip,
    activeTaskId,
  } = useTimerStore();
  const { tasks } = useTasksStore();

  const durationMs = useMemo(() => {
    if (mode === 'focus') return minutesToMs(settings.focusMinutes);
    if (mode === 'break') return minutesToMs(settings.breakMinutes);
    return minutesToMs(settings.longBreakMinutes);
  }, [mode, settings]);

  const liveRemaining = remainingMs ?? durationMs;
  const progress = durationMs > 0 ? Math.min(1, Math.max(0, 1 - liveRemaining / durationMs)) : 0;
  const activeTask = tasks.find((task) => task.id === activeTaskId);

  const modeLabel = mode === 'focus' ? 'Focus' : mode === 'break' ? 'Break' : 'Long break';
  const statusLabel = status === 'running' ? 'Running' : status === 'paused' ? 'Paused' : 'Idle';
  const timerRingClassName = [
    'timer-ring',
    `timer-ring-${mode}`,
    status === 'running' ? 'timer-ring-running' : '',
  ].filter(Boolean).join(' ');
  const timerCoreClassName = ['timer-core', status === 'running' ? 'timer-core-running' : ''].filter(Boolean).join(' ');
  const statusChipClassName = `chip chip-status status-${status}`;

  return (
    <div className="timer-wrap">
      <WeeklyGoalCard variant="toolbar" />
      <div className={timerRingClassName} style={{ ['--progress' as string]: progress.toString() }}>
        <div className={timerCoreClassName}>
          <p className="overline">Mode {modeLabel}</p>
          <div className="timer-display" aria-live="polite">{formatDuration(liveRemaining)}</div>
          <p className="subtle">Cycle {cycle}/{settings.longBreakEvery}</p>
        </div>
      </div>
      <div className="timer-meta">
        <div>
          <p className="overline">Active task</p>
          <p className="task-title">{activeTask?.title || 'No task selected'}</p>
        </div>
        <div className={statusChipClassName}>
          <span>{statusLabel}</span>
        </div>
      </div>
      {error && (
        <div className="error-banner" role="alert">
          {error}{' '}
          <button className="link-btn" type="button" onClick={clearError}>
            Close
          </button>
        </div>
      )}
      <div className="timer-actions">
        {status === 'running' ? (
          <TimerIconButton action="pause" label="Pause timer" onClick={() => pause()} />
        ) : status === 'paused' ? (
          <TimerIconButton action="resume" label="Resume timer" tone="primary" onClick={() => resume()} />
        ) : (
          <TimerIconButton action="start" label="Start timer" tone="primary" onClick={() => start()} />
        )}
        <TimerIconButton action="reset" label="Reset timer" onClick={() => reset()} />
        <TimerIconButton action="skip" label="Skip phase" onClick={() => skip()} />
      </div>
    </div>
  );
};

export default TimerPanel;
