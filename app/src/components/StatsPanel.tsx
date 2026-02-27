import { useEffect, useMemo, useState } from 'react';
import { useSessionsStore } from '../stores/sessionsStore';
import { useTasksStore } from '../stores/tasksStore';
import { usePreferencesStore } from '../stores/preferencesStore';
import { formatDuration } from '../lib/time';
import { buildWeeklyGoalMetrics } from '../lib/weeklyGoal';
import type { Session } from '../types';

type StatsPeriod = 'day' | 'week' | 'month';

type PeriodRange = {
  start: number;
  end: number;
};

const PERIOD_LABELS: Record<StatsPeriod, string> = {
  day: 'Day',
  week: 'Week',
  month: 'Month',
};

const paceLabelMap = {
  done: 'Target reached',
  'in-line': 'On pace',
  behind: 'Behind pace',
} as const;

const paceClassMap = {
  done: 'weekly-pace-done',
  'in-line': 'weekly-pace-in-line',
  behind: 'weekly-pace-behind',
} as const;

const modeLabelMap = {
  focus: 'Focus',
  break: 'Break',
  long_break: 'Long break',
} as const;

const dateTimeFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
});

const monthFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'long',
  year: 'numeric',
});

const startOfDay = (ts: number) => {
  const date = new Date(ts);
  date.setHours(0, 0, 0, 0);
  return date;
};

const startOfIsoWeek = (ts: number) => {
  const date = startOfDay(ts);
  const day = date.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + diff);
  return date;
};

const startOfMonth = (ts: number) => {
  const date = startOfDay(ts);
  date.setDate(1);
  return date;
};

const getPeriodRange = (period: StatsPeriod, now: number): PeriodRange => {
  if (period === 'day') {
    const start = startOfDay(now);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return { start: start.getTime(), end: end.getTime() };
  }

  if (period === 'week') {
    const start = startOfIsoWeek(now);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    return { start: start.getTime(), end: end.getTime() };
  }

  const start = startOfMonth(now);
  const end = new Date(start);
  end.setMonth(end.getMonth() + 1);
  return { start: start.getTime(), end: end.getTime() };
};

const getRangeLabel = (period: StatsPeriod, range: PeriodRange) => {
  if (period === 'day') {
    return dateFormatter.format(range.start);
  }
  if (period === 'week') {
    return `${dateFormatter.format(range.start)} - ${dateFormatter.format(range.end - 1)}`;
  }
  return monthFormatter.format(range.start);
};

const msToMinutes = (ms: number) => (ms / 60000).toFixed(2);

const toIsoOrEmpty = (value: number | null) => {
  if (value === null) return '';
  return new Date(value).toISOString();
};

const escapeCsv = (value: string) => {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
};

const downloadTextFile = (filename: string, text: string, mime: string) => {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

const buildCsv = (sessions: Session[], taskLookup: Map<string, string>) => {
  const headers = [
    'mode',
    'status',
    'cycle',
    'task_id',
    'task_title',
    'started_at_iso',
    'ended_at_iso',
    'duration_minutes',
    'duration_mmss',
  ];

  const rows = sessions.map((session) => {
    const taskTitle = session.taskId ? (taskLookup.get(session.taskId) ?? 'Deleted task') : 'No task linked';
    const status = session.skipped ? 'skipped' : 'completed';
    return [
      session.mode,
      status,
      String(session.cycle),
      session.taskId ?? '',
      taskTitle,
      toIsoOrEmpty(session.startedAt),
      toIsoOrEmpty(session.endedAt),
      msToMinutes(session.durationMs),
      formatDuration(session.durationMs),
    ].map((item) => escapeCsv(item)).join(',');
  });

  return [headers.join(','), ...rows].join('\n');
};

const StatsPanel = () => {
  const { sessions, loading, error } = useSessionsStore();
  const { tasks } = useTasksStore();
  const {
    weeklyTarget,
    loading: preferencesLoading,
    error: preferencesError,
  } = usePreferencesStore();
  const [period, setPeriod] = useState<StatsPeriod>('day');
  const [rangeAnchor, setRangeAnchor] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setRangeAnchor(Date.now());
    }, 60000);
    return () => {
      window.clearInterval(timer);
    };
  }, []);

  const taskLookup = useMemo(() => {
    return new Map(tasks.map((task) => [task.id, task.title]));
  }, [tasks]);

  const range = useMemo(() => getPeriodRange(period, rangeAnchor), [period, rangeAnchor]);

  const filteredSessions = useMemo(
    () => sessions.filter((session) => session.endedAt >= range.start && session.endedAt < range.end),
    [sessions, range],
  );

  const totals = useMemo(() => {
    let totalDurationMs = 0;
    let focusDurationMs = 0;
    let breakDurationMs = 0;
    let focusCompleted = 0;
    let skippedCount = 0;

    for (const session of filteredSessions) {
      totalDurationMs += session.durationMs;
      if (session.mode === 'focus') {
        focusDurationMs += session.durationMs;
        if (!session.skipped) {
          focusCompleted += 1;
        }
      } else {
        breakDurationMs += session.durationMs;
      }
      if (session.skipped) {
        skippedCount += 1;
      }
    }

    return {
      totalSessions: filteredSessions.length,
      totalDurationMs,
      focusDurationMs,
      breakDurationMs,
      focusCompleted,
      skippedCount,
    };
  }, [filteredSessions]);

  const periodLabel = getRangeLabel(period, range);
  const weeklyGoal = useMemo(
    () => buildWeeklyGoalMetrics(sessions, weeklyTarget, rangeAnchor),
    [sessions, weeklyTarget, rangeAnchor],
  );
  const weeklyProgress = Math.round(weeklyGoal.progressRatio * 100);
  const weeklyRangeLabel = `${dateFormatter.format(weeklyGoal.weekStart)} - ${dateFormatter.format(weeklyGoal.weekEnd - 1)}`;
  const requiredDailyPace = weeklyGoal.requiredPerDay >= 10
    ? weeklyGoal.requiredPerDay.toFixed(0)
    : weeklyGoal.requiredPerDay.toFixed(1);
  const weekDayLabel = weeklyGoal.daysLeft === 1 ? 'day' : 'days';
  const weeklyHint = weeklyGoal.status === 'done'
    ? 'You have already reached the weekly target. Consider stretching it for an extra challenge.'
    : `Missing ${weeklyGoal.remaining} focus sessions. Needed pace: ${requiredDailyPace}/day for the next ${weeklyGoal.daysLeft} ${weekDayLabel}.`;

  const handleExportCsv = () => {
    if (filteredSessions.length === 0) return;
    const content = buildCsv(filteredSessions, taskLookup);
    const filename = `session-stats-${period}-${new Date().toISOString().slice(0, 10)}.csv`;
    downloadTextFile(filename, content, 'text/csv;charset=utf-8');
  };

  const handleExportJson = () => {
    if (filteredSessions.length === 0) return;
    const payload = {
      exportedAtIso: new Date().toISOString(),
      period,
      range: {
        startIso: new Date(range.start).toISOString(),
        endIso: new Date(range.end).toISOString(),
      },
      sessions: filteredSessions.map((session) => ({
        ...session,
        startedAtIso: toIsoOrEmpty(session.startedAt),
        endedAtIso: toIsoOrEmpty(session.endedAt),
        taskTitle: session.taskId ? (taskLookup.get(session.taskId) ?? 'Deleted task') : 'No task linked',
      })),
    };
    const content = JSON.stringify(payload, null, 2);
    const filename = `session-stats-${period}-${new Date().toISOString().slice(0, 10)}.json`;
    downloadTextFile(filename, content, 'application/json;charset=utf-8');
  };

  return (
    <div className="stats-wrap">
      <div className="panel-header">
        <div>
          <h3>Activity Stats</h3>
          <p className="subtle">Review work logs by day, week, and month.</p>
        </div>
      </div>
      <div className="stats-toolbar">
        <div className="stats-filters" role="group" aria-label="Stats period">
          {(Object.keys(PERIOD_LABELS) as StatsPeriod[]).map((item) => (
            <button
              key={item}
              type="button"
              className={`ghost-btn period-btn ${period === item ? 'active' : ''}`}
              aria-pressed={period === item}
              onClick={() => setPeriod(item)}
            >
              {PERIOD_LABELS[item]}
            </button>
          ))}
        </div>
        <div className="stats-export-actions">
          <button className="ghost-btn" type="button" onClick={handleExportCsv} disabled={filteredSessions.length === 0}>
            Export CSV
          </button>
          <button className="ghost-btn" type="button" onClick={handleExportJson} disabled={filteredSessions.length === 0}>
            Export JSON
          </button>
        </div>
      </div>
      <p className="subtle stats-range">Range: {periodLabel}</p>
      {error && (
        <div className="error-banner" role="alert">
          {error}
        </div>
      )}
      <div className="stats-cards">
        <article className="stat-card">
          <p className="overline">Sessions</p>
          <p className="stat-value">{totals.totalSessions}</p>
        </article>
        <article className="stat-card">
          <p className="overline">Focus Time</p>
          <p className="stat-value">{formatDuration(totals.focusDurationMs)}</p>
        </article>
        <article className="stat-card">
          <p className="overline">Break Time</p>
          <p className="stat-value">{formatDuration(totals.breakDurationMs)}</p>
        </article>
        <article className="stat-card">
          <p className="overline">Completed Focus</p>
          <p className="stat-value">{totals.focusCompleted}</p>
        </article>
      </div>
      <section className="stats-goal-insight" aria-labelledby="weekly-goal-insight-title">
        <div className="stats-goal-heading">
          <div>
            <h3 id="weekly-goal-insight-title">Weekly Goal Insight</h3>
            <p className="subtle stats-goal-range">Current window: {weeklyRangeLabel}</p>
          </div>
          <span className={`chip weekly-pace-chip ${paceClassMap[weeklyGoal.status]}`}>{paceLabelMap[weeklyGoal.status]}</span>
        </div>
        <div className="stats-goal-grid">
          <article className="stat-card stats-goal-card">
            <p className="overline">Target</p>
            <p className="stat-value">{weeklyGoal.target}</p>
          </article>
          <article className="stat-card stats-goal-card">
            <p className="overline">Completed</p>
            <p className="stat-value">{weeklyGoal.completed}</p>
          </article>
          <article className="stat-card stats-goal-card">
            <p className="overline">Remaining</p>
            <p className="stat-value">{weeklyGoal.remaining}</p>
          </article>
          <article className="stat-card stats-goal-card">
            <p className="overline">Progress</p>
            <p className="stat-value">{weeklyProgress}%</p>
          </article>
        </div>
        <p className="subtle stats-goal-copy">{weeklyHint}</p>
        {preferencesLoading && (
          <p className="subtle">Syncing weekly objective...</p>
        )}
        {preferencesError && (
          <div className="error-banner" role="alert">
            {preferencesError}
          </div>
        )}
      </section>
      <div className="stats-timeline-header">
        <h3>Timeline</h3>
        <div className="chip">{filteredSessions.length} entries</div>
      </div>
      <div className="stats-list" role="list">
        {loading && <p className="subtle">Loading sessions...</p>}
        {!loading && filteredSessions.length === 0 && (
          <p className="subtle">No sessions found in this period.</p>
        )}
        {!loading && filteredSessions.map((session) => {
          const taskTitle = session.taskId ? (taskLookup.get(session.taskId) ?? 'Deleted task') : 'No task linked';
          const statusLabel = session.skipped ? 'Skipped' : 'Completed';
          return (
            <div className="stats-item" key={session.id} role="listitem">
              <div className="stats-item-main">
                <p className="task-title">{taskTitle}</p>
                <p className="subtle">
                  {modeLabelMap[session.mode]} | {statusLabel} | Cycle {session.cycle}
                </p>
              </div>
              <div className="stats-item-meta">
                <p className="task-title">{dateTimeFormatter.format(session.endedAt)}</p>
                <p className="subtle">Duration {formatDuration(session.durationMs)}</p>
              </div>
            </div>
          );
        })}
      </div>
      <p className="subtle">
        Total tracked time: {formatDuration(totals.totalDurationMs)}. Skipped sessions: {totals.skippedCount}.
      </p>
    </div>
  );
};

export default StatsPanel;
