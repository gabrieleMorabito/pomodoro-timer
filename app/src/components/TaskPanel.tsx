
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { useAuthStore } from '../stores/authStore';
import { useTasksStore, type ImportTaskInput } from '../stores/tasksStore';
import { useTimerStore } from '../stores/timerStore';
import { clamp } from '../lib/time';
import {
  compareTasksClassic,
  compareTasksSmart,
  detectTaskCategory,
  isTaskCategory,
  isTaskCategorySource,
  isTaskInDailyWindow,
  isTaskWindowTime,
  TASK_CATEGORIES,
  TASK_NOTES_MAX,
  TASK_TITLE_MAX,
} from '../lib/taskSmart';
import type { Task, TaskCategory, TaskCategorySource, TaskPriority } from '../types';

const priorityLabelMap: Record<TaskPriority, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

const categoryLabelMap: Record<TaskCategory, string> = {
  reply: 'Reply',
  call: 'Call',
  meeting: 'Meeting',
  deep_work: 'Deep Work',
  admin: 'Admin',
  errands: 'Errands',
  other: 'Other',
};

const categoryValueOptions = TASK_CATEGORIES.map((category) => ({
  value: category,
  label: categoryLabelMap[category],
}));

const defaultWindowStart = '09:00';
const defaultWindowEnd = '11:00';

const parseRoundedPomos = (value: string) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  return Math.round(parsed);
};

const clampPomos = (value: number) => clamp(value, 1, 10);

const importExample = `[
  {
    "title": "Reply to Laura about launch copy",
    "notes": "Send concise update + next milestone",
    "estimatePomos": 2,
    "remainingPomos": 2,
    "priority": "high",
    "category": "reply",
    "categorySource": "manual",
    "dailyWindowStart": "09:00",
    "dailyWindowEnd": "11:00"
  }
]`;

const isRecord = (value: unknown): value is Record<string, unknown> => (
  typeof value === 'object' && value !== null && !Array.isArray(value)
);

const toFiniteNumber = (value: unknown) => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
};

const parseImportTasks = (rawText: string) => {
  const parsed = JSON.parse(rawText) as unknown;
  let items: unknown[] = [];

  if (Array.isArray(parsed)) {
    items = parsed;
  } else if (isRecord(parsed) && Array.isArray(parsed.tasks)) {
    items = parsed.tasks;
  } else {
    throw new Error('JSON must be an array of tasks or an object with a "tasks" array.');
  }

  const normalized: ImportTaskInput[] = [];
  let skipped = 0;

  for (const item of items) {
    if (!isRecord(item)) {
      skipped += 1;
      continue;
    }

    const rawTitle = typeof item.title === 'string' ? item.title.trim() : '';
    if (!rawTitle) {
      skipped += 1;
      continue;
    }

    const notes = typeof item.notes === 'string' ? item.notes : undefined;
    const priorityRaw = typeof item.priority === 'string' ? item.priority.toLowerCase() : '';
    const safePriority: TaskPriority | undefined =
      priorityRaw === 'high' || priorityRaw === 'medium' || priorityRaw === 'low'
        ? priorityRaw
        : undefined;

    const categoryRaw = typeof item.category === 'string' ? item.category.toLowerCase() : undefined;
    const safeCategory = isTaskCategory(categoryRaw) ? categoryRaw : undefined;
    const categorySourceRaw = typeof item.categorySource === 'string' ? item.categorySource.toLowerCase() : undefined;
    const safeCategorySource = isTaskCategorySource(categorySourceRaw) ? categorySourceRaw : undefined;

    const dailyWindowStartRaw = item.dailyWindowStart;
    const dailyWindowEndRaw = item.dailyWindowEnd;
    const dailyWindowStart = dailyWindowStartRaw === null
      ? null
      : (isTaskWindowTime(dailyWindowStartRaw) ? dailyWindowStartRaw : undefined);
    const dailyWindowEnd = dailyWindowEndRaw === null
      ? null
      : (isTaskWindowTime(dailyWindowEndRaw) ? dailyWindowEndRaw : undefined);

    const estimate = toFiniteNumber(item.estimatePomos);
    const remaining = toFiniteNumber(item.remainingPomos);
    const createdAt = toFiniteNumber(item.createdAt);
    const updatedAt = toFiniteNumber(item.updatedAt);
    const archivedAtRaw = item.archivedAt;
    const archivedAt = archivedAtRaw === null ? null : toFiniteNumber(archivedAtRaw);

    normalized.push({
      title: rawTitle,
      notes,
      estimatePomos: estimate ?? undefined,
      remainingPomos: remaining ?? undefined,
      priority: safePriority,
      category: safeCategorySource === 'manual' ? (safeCategory ?? 'other') : safeCategory,
      categorySource: safeCategorySource,
      dailyWindowStart,
      dailyWindowEnd,
      createdAt: createdAt ?? undefined,
      updatedAt: updatedAt ?? undefined,
      archivedAt: archivedAtRaw === null ? null : (archivedAt ?? undefined),
    });
  }

  if (normalized.length === 0) {
    throw new Error('No valid tasks found in the provided JSON.');
  }

  return { tasks: normalized, skipped };
};

const readFileAsText = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
  reader.onerror = () => reject(reader.error ?? new Error('Cannot read this file.'));
  reader.readAsText(file);
});

const validateDailyWindowInput = (
  enabled: boolean,
  start: string,
  end: string,
) => {
  if (!enabled) {
    return {
      dailyWindowStart: null as string | null,
      dailyWindowEnd: null as string | null,
      error: null as string | null,
    };
  }
  if (!isTaskWindowTime(start) || !isTaskWindowTime(end)) {
    return {
      dailyWindowStart: null,
      dailyWindowEnd: null,
      error: 'Daily time window must use HH:mm format.',
    };
  }
  if (start >= end) {
    return {
      dailyWindowStart: null,
      dailyWindowEnd: null,
      error: 'Daily time window end must be after start.',
    };
  }
  return {
    dailyWindowStart: start,
    dailyWindowEnd: end,
    error: null,
  };
};

const TaskPanel = () => {
  const { user } = useAuthStore();
  const {
    tasks,
    addTask,
    updateTask,
    importTasks,
    archiveTask,
    restoreTask,
    deleteTask,
    loading,
    error,
  } = useTasksStore();
  const { activeTaskId, setActiveTask } = useTimerStore();

  const [smartSortEnabled, setSmartSortEnabled] = useState(false);
  const [smartInfoOpen, setSmartInfoOpen] = useState(false);
  const smartInfoRef = useRef<HTMLDivElement | null>(null);

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [estimate, setEstimate] = useState(1);
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [categorySource, setCategorySource] = useState<TaskCategorySource>('auto');
  const [manualCategory, setManualCategory] = useState<TaskCategory>('other');
  const [dailyWindowEnabled, setDailyWindowEnabled] = useState(false);
  const [dailyWindowStart, setDailyWindowStart] = useState(defaultWindowStart);
  const [dailyWindowEnd, setDailyWindowEnd] = useState(defaultWindowEnd);
  const [createValidationError, setCreateValidationError] = useState<string | null>(null);

  const [showArchived, setShowArchived] = useState(false);
  const [archivedMounted, setArchivedMounted] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editEstimate, setEditEstimate] = useState(1);
  const [editPriority, setEditPriority] = useState<TaskPriority>('medium');
  const [editCategorySource, setEditCategorySource] = useState<TaskCategorySource>('auto');
  const [editManualCategory, setEditManualCategory] = useState<TaskCategory>('other');
  const [editDailyWindowEnabled, setEditDailyWindowEnabled] = useState(false);
  const [editDailyWindowStart, setEditDailyWindowStart] = useState(defaultWindowStart);
  const [editDailyWindowEnd, setEditDailyWindowEnd] = useState(defaultWindowEnd);
  const [editValidationError, setEditValidationError] = useState<string | null>(null);

  const archivedTimeoutRef = useRef<number | null>(null);
  const addToastTimeoutRef = useRef<number | null>(null);
  const importToastTimeoutRef = useRef<number | null>(null);
  const createTitleInputRef = useRef<HTMLInputElement | null>(null);
  const importFileInputRef = useRef<HTMLInputElement | null>(null);
  const [addToastVisible, setAddToastVisible] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [importToastText, setImportToastText] = useState('');
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [dropActive, setDropActive] = useState(false);

  const autoCategory = useMemo(() => detectTaskCategory({ title, notes }), [title, notes]);
  const editAutoCategory = useMemo(() => detectTaskCategory({ title: editTitle, notes: editNotes }), [editTitle, editNotes]);

  const activeTasks = useMemo(() => {
    const source = tasks.filter((task) => !task.archivedAt);
    if (smartSortEnabled) {
      return [...source].sort(compareTasksSmart);
    }
    return [...source].sort(compareTasksClassic);
  }, [tasks, smartSortEnabled]);

  const archivedTasks = useMemo(
    () => [...tasks]
      .filter((task) => task.archivedAt)
      .sort((a, b) => {
        const classicDelta = compareTasksClassic(a, b);
        if (classicDelta !== 0) return classicDelta;
        return (b.archivedAt ?? b.updatedAt) - (a.archivedAt ?? a.updatedAt);
      }),
    [tasks],
  );

  const hasActiveTasks = useMemo(() => activeTasks.length > 0, [activeTasks]);

  useEffect(() => {
    return () => {
      if (archivedTimeoutRef.current !== null) {
        window.clearTimeout(archivedTimeoutRef.current);
      }
      if (addToastTimeoutRef.current !== null) {
        window.clearTimeout(addToastTimeoutRef.current);
      }
      if (importToastTimeoutRef.current !== null) {
        window.clearTimeout(importToastTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!smartInfoOpen) return;
    const handleOutsidePointerDown = (event: PointerEvent) => {
      if (!smartInfoRef.current) return;
      if (!smartInfoRef.current.contains(event.target as Node)) {
        setSmartInfoOpen(false);
      }
    };
    window.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => {
      window.removeEventListener('pointerdown', handleOutsidePointerDown);
    };
  }, [smartInfoOpen]);

  useEffect(() => {
    if (!createModalOpen && !importModalOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (importModalOpen) {
        if (importing) return;
        setImportModalOpen(false);
        setImportError(null);
        setDropActive(false);
        return;
      }
      if (createModalOpen) {
        setCreateModalOpen(false);
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('keydown', handleEscape);
    };
  }, [createModalOpen, importModalOpen, importing]);

  useEffect(() => {
    if (!createModalOpen && !importModalOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [createModalOpen, importModalOpen]);

  useEffect(() => {
    if (!createModalOpen) return;
    const focusTimer = window.setTimeout(() => {
      createTitleInputRef.current?.focus();
    }, 30);

    return () => {
      window.clearTimeout(focusTimer);
    };
  }, [createModalOpen]);

  const resetCreateForm = () => {
    setTitle('');
    setNotes('');
    setEstimate(1);
    setPriority('medium');
    setCategorySource('auto');
    setManualCategory('other');
    setDailyWindowEnabled(false);
    setDailyWindowStart(defaultWindowStart);
    setDailyWindowEnd(defaultWindowEnd);
    setCreateValidationError(null);
  };

  const showAddToast = () => {
    if (addToastTimeoutRef.current !== null) {
      window.clearTimeout(addToastTimeoutRef.current);
      addToastTimeoutRef.current = null;
    }
    setAddToastVisible(true);
    addToastTimeoutRef.current = window.setTimeout(() => {
      setAddToastVisible(false);
      addToastTimeoutRef.current = null;
    }, 2200);
  };

  const showImportToast = (message: string) => {
    if (importToastTimeoutRef.current !== null) {
      window.clearTimeout(importToastTimeoutRef.current);
      importToastTimeoutRef.current = null;
    }
    setImportToastText(message);
    importToastTimeoutRef.current = window.setTimeout(() => {
      setImportToastText('');
      importToastTimeoutRef.current = null;
    }, 3200);
  };

  const handleToggleArchived = () => {
    setShowArchived((value) => {
      const next = !value;
      if (next) {
        if (archivedTimeoutRef.current !== null) {
          window.clearTimeout(archivedTimeoutRef.current);
          archivedTimeoutRef.current = null;
        }
        setArchivedMounted(true);
        return true;
      }

      archivedTimeoutRef.current = window.setTimeout(() => {
        setArchivedMounted(false);
        archivedTimeoutRef.current = null;
      }, 320);
      return false;
    });
  };

  const handleAdd = async (event: FormEvent) => {
    event.preventDefault();
    if (!user) return;

    const nextTitle = title.trim();
    if (!nextTitle) {
      setCreateValidationError('Task title is required.');
      return;
    }

    const safeEstimate = clampPomos(estimate);
    setEstimate(safeEstimate);

    const windowValidation = validateDailyWindowInput(dailyWindowEnabled, dailyWindowStart, dailyWindowEnd);
    if (windowValidation.error) {
      setCreateValidationError(windowValidation.error);
      return;
    }

    setCreateValidationError(null);
    await addTask(user.uid, {
      title: nextTitle,
      notes,
      estimatePomos: safeEstimate,
      priority,
      categorySource,
      category: categorySource === 'manual' ? manualCategory : undefined,
      dailyWindowStart: windowValidation.dailyWindowStart,
      dailyWindowEnd: windowValidation.dailyWindowEnd,
    });

    const { error: latestError } = useTasksStore.getState();
    if (!latestError) {
      setCreateModalOpen(false);
      resetCreateForm();
      showAddToast();
    }
  };

  const startEdit = (task: Task) => {
    setEditingId(task.id);
    setEditTitle(task.title);
    setEditNotes(task.notes);
    setEditEstimate(task.estimatePomos);
    setEditPriority(task.priority);
    setEditCategorySource(task.categorySource);
    setEditManualCategory(task.category);
    const hasWindow = Boolean(task.dailyWindowStart && task.dailyWindowEnd);
    setEditDailyWindowEnabled(hasWindow);
    setEditDailyWindowStart(task.dailyWindowStart ?? defaultWindowStart);
    setEditDailyWindowEnd(task.dailyWindowEnd ?? defaultWindowEnd);
    setEditValidationError(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditTitle('');
    setEditNotes('');
    setEditEstimate(1);
    setEditPriority('medium');
    setEditCategorySource('auto');
    setEditManualCategory('other');
    setEditDailyWindowEnabled(false);
    setEditDailyWindowStart(defaultWindowStart);
    setEditDailyWindowEnd(defaultWindowEnd);
    setEditValidationError(null);
  };

  const handleSaveEdit = async () => {
    if (!user || !editingId) return;

    const nextTitle = editTitle.trim();
    if (!nextTitle) {
      setEditValidationError('Task title is required.');
      return;
    }

    const safeEstimate = clampPomos(editEstimate);
    setEditEstimate(safeEstimate);

    const windowValidation = validateDailyWindowInput(editDailyWindowEnabled, editDailyWindowStart, editDailyWindowEnd);
    if (windowValidation.error) {
      setEditValidationError(windowValidation.error);
      return;
    }

    setEditValidationError(null);
    await updateTask(user.uid, editingId, {
      title: nextTitle,
      notes: editNotes,
      estimatePomos: safeEstimate,
      priority: editPriority,
      categorySource: editCategorySource,
      category: editCategorySource === 'manual' ? editManualCategory : undefined,
      dailyWindowStart: windowValidation.dailyWindowStart,
      dailyWindowEnd: windowValidation.dailyWindowEnd,
    });

    const { error: latestError } = useTasksStore.getState();
    if (!latestError) {
      cancelEdit();
    }
  };

  const handleExport = () => {
    const payload = activeTasks.map((task) => ({
      id: task.id,
      title: task.title,
      notes: task.notes,
      estimatePomos: task.estimatePomos,
      remainingPomos: task.remainingPomos,
      priority: task.priority,
      category: task.category,
      categorySource: task.categorySource,
      dailyWindowStart: task.dailyWindowStart,
      dailyWindowEnd: task.dailyWindowEnd,
      archivedAt: task.archivedAt,
      updatedAt: task.updatedAt,
      createdAt: task.createdAt,
    }));
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `active-tasks-${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const openCreateModal = () => {
    setCreateModalOpen(true);
    setImportModalOpen(false);
    setImportError(null);
    setDropActive(false);
    setCreateValidationError(null);
  };

  const closeCreateModal = () => {
    setCreateModalOpen(false);
    setCreateValidationError(null);
  };

  const openImportModal = () => {
    setCreateModalOpen(false);
    setImportModalOpen(true);
    setImportError(null);
    setDropActive(false);
  };

  const closeImportModal = () => {
    if (importing) return;
    setImportModalOpen(false);
    setImportError(null);
    setDropActive(false);
  };

  const applyFileImport = async (file: File) => {
    try {
      const text = await readFileAsText(file);
      setImportJsonText(text);
      setImportError(null);
    } catch (fileError) {
      const message = fileError instanceof Error ? fileError.message : 'Unable to read file.';
      setImportError(message);
    }
  };

  const handleImportFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const [file] = Array.from(event.target.files ?? []);
    if (!file) return;
    await applyFileImport(file);
    event.target.value = '';
  };

  const handleDropZoneDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDropActive(true);
  };

  const handleDropZoneDragLeave = () => {
    setDropActive(false);
  };

  const handleDropZoneDrop = async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDropActive(false);
    const [file] = Array.from(event.dataTransfer.files ?? []);
    if (!file) return;
    await applyFileImport(file);
  };

  const handleImportTasks = async () => {
    if (!user) return;
    const rawJson = importJsonText.trim();
    if (!rawJson) {
      setImportError('Paste JSON or drop a .json file to import tasks.');
      return;
    }

    let parsed: { tasks: ImportTaskInput[]; skipped: number };
    try {
      parsed = parseImportTasks(rawJson);
    } catch (parseError) {
      const message = parseError instanceof Error ? parseError.message : 'Invalid JSON payload.';
      setImportError(message);
      return;
    }

    setImporting(true);
    setImportError(null);

    const { imported, skipped } = await importTasks(user.uid, parsed.tasks);
    const { error: latestError } = useTasksStore.getState();
    setImporting(false);

    if (latestError) {
      setImportError(latestError);
      return;
    }

    const totalSkipped = skipped + parsed.skipped;
    const suffix = imported === 1 ? '' : 's';
    const skippedInfo = totalSkipped > 0 ? ` Skipped ${totalSkipped}.` : '';
    showImportToast(`Import completed: ${imported} task${suffix}.${skippedInfo}`);
    setImportModalOpen(false);
    setImportJsonText('');
  };

  const createTaskModal = createModalOpen ? (
    <div className="modal-backdrop task-create-modal-backdrop" onClick={closeCreateModal} role="presentation">
      <div
        className="panel surface modal-card task-create-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-task-title"
        aria-describedby="create-task-desc"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3 id="create-task-title">Add task</h3>
            <p className="subtle" id="create-task-desc">
              Create focused tasks with context, category, and optional daily urgency window.
            </p>
          </div>
          <button className="ghost-btn" type="button" onClick={closeCreateModal}>
            Close
          </button>
        </div>
        <form className="task-create-form" onSubmit={handleAdd}>
          <label className="field">
            <div className="field-head">
              <span>Task title</span>
              <span className={`field-counter ${title.length >= TASK_TITLE_MAX ? 'max' : ''}`}>
                {title.length}/{TASK_TITLE_MAX}
              </span>
            </div>
            <input
              ref={createTitleInputRef}
              type="text"
              placeholder="Deep work: roadmap"
              value={title}
              maxLength={TASK_TITLE_MAX}
              onChange={(event) => setTitle(event.target.value)}
              required
            />
          </label>

          <label className="field">
            <div className="field-head">
              <span>Notes</span>
              <span className={`field-counter ${notes.length >= TASK_NOTES_MAX ? 'max' : ''}`}>
                {notes.length}/{TASK_NOTES_MAX}
              </span>
            </div>
            <textarea
              rows={4}
              value={notes}
              maxLength={TASK_NOTES_MAX}
              placeholder="Quick context, constraints, or expected outcome."
              onChange={(event) => setNotes(event.target.value)}
            />
          </label>

          <div className="task-create-secondary-fields">
            <label className="field">
              <span>Estimated pomodoros</span>
              <input
                type="number"
                min={1}
                max={10}
                value={estimate}
                step={1}
                onChange={(event) => {
                  const next = parseRoundedPomos(event.target.value);
                  if (next === null) return;
                  setEstimate(next);
                }}
                onBlur={() => setEstimate((current) => clampPomos(current))}
                aria-label="Estimated pomodoros"
              />
            </label>

            <label className="field">
              <span>Priority</span>
              <select
                value={priority}
                onChange={(event) => setPriority(event.target.value as TaskPriority)}
                aria-label="Task priority"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </label>
          </div>

          <div className="task-create-secondary-fields">
            <label className="field">
              <span>Category mode</span>
              <select
                value={categorySource}
                onChange={(event) => setCategorySource(event.target.value as TaskCategorySource)}
                aria-label="Category mode"
              >
                <option value="auto">Auto (suggested: {categoryLabelMap[autoCategory]})</option>
                <option value="manual">Manual</option>
              </select>
            </label>

            {categorySource === 'manual' ? (
              <label className="field">
                <span>Manual category</span>
                <select
                  value={manualCategory}
                  onChange={(event) => setManualCategory(event.target.value as TaskCategory)}
                  aria-label="Manual category"
                >
                  {categoryValueOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <div className="field task-auto-chip" aria-live="polite">
                <span>Detected category</span>
                <span className={`task-category-badge category-${autoCategory}`}>
                  {categoryLabelMap[autoCategory]}
                </span>
              </div>
            )}
          </div>

          <div className="task-window-controls">
            <label className="task-window-toggle">
              <input
                type="checkbox"
                checked={dailyWindowEnabled}
                onChange={(event) => setDailyWindowEnabled(event.target.checked)}
              />
              <span>Use daily time window</span>
            </label>
            {dailyWindowEnabled && (
              <div className="task-window-fields">
                <label className="field">
                  <span>Start</span>
                  <input
                    type="time"
                    value={dailyWindowStart}
                    onChange={(event) => setDailyWindowStart(event.target.value)}
                    aria-label="Daily window start"
                  />
                </label>
                <label className="field">
                  <span>End</span>
                  <input
                    type="time"
                    value={dailyWindowEnd}
                    onChange={(event) => setDailyWindowEnd(event.target.value)}
                    aria-label="Daily window end"
                  />
                </label>
              </div>
            )}
          </div>

          {createValidationError && (
            <div className="error-banner" role="alert">
              {createValidationError}
            </div>
          )}

          <div className="modal-actions task-create-modal-actions">
            <button className="ghost-btn" type="button" onClick={closeCreateModal}>
              Cancel
            </button>
            <button type="submit" className="primary-btn">
              Create task
            </button>
          </div>
        </form>
      </div>
    </div>
  ) : null;

  const importModal = importModalOpen ? (
    <div className="modal-backdrop import-modal-backdrop" onClick={closeImportModal} role="presentation">
      <div
        className="panel surface modal-card import-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-tasks-title"
        aria-describedby="import-tasks-desc"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3 id="import-tasks-title">Import tasks from JSON</h3>
            <p className="subtle" id="import-tasks-desc">
              Import from exported JSON or paste a tasks array.
            </p>
          </div>
          <button className="ghost-btn" type="button" onClick={closeImportModal} disabled={importing}>
            Close
          </button>
        </div>
        <p className="subtle import-guide">
          Accepted format: array of tasks, or object with <code>tasks</code> array. Fields used: title, notes,
          estimatePomos, remainingPomos, priority, category, categorySource, dailyWindowStart, dailyWindowEnd,
          createdAt, updatedAt, archivedAt.
        </p>
        <pre className="import-example" aria-label="JSON import example">
          {importExample}
        </pre>
        <div
          className={`import-dropzone ${dropActive ? 'active' : ''}`}
          onDragOver={handleDropZoneDragOver}
          onDragLeave={handleDropZoneDragLeave}
          onDrop={handleDropZoneDrop}
        >
          <input
            ref={importFileInputRef}
            className="visually-hidden"
            type="file"
            accept=".json,application/json"
            onChange={handleImportFileChange}
          />
          <p className="subtle">Drag and drop a JSON file here</p>
          <button className="ghost-btn" type="button" onClick={() => importFileInputRef.current?.click()}>
            Choose JSON file
          </button>
        </div>
        <label className="field">
          <span>Paste JSON</span>
          <textarea
            className="import-json-input"
            rows={10}
            value={importJsonText}
            onChange={(event) => setImportJsonText(event.target.value)}
            placeholder='[{"title":"Reply to team","notes":"Need answer before 17:00","categorySource":"auto"}]'
          />
        </label>
        {importError && (
          <div className="error-banner" role="alert">
            {importError}
          </div>
        )}
        {importing && (
          <div className="import-loading" role="status" aria-live="polite">
            <span className="import-loading-spinner" aria-hidden="true" />
            Importing tasks...
          </div>
        )}
        <div className="modal-actions">
          <button className="ghost-btn" type="button" onClick={closeImportModal} disabled={importing}>
            Cancel
          </button>
          <button className="primary-btn" type="button" onClick={handleImportTasks} disabled={importing}>
            {importing ? 'Importing...' : 'Import tasks'}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div className="tasks-wrap">
      <div className="panel-header task-panel-header">
        <div>
          <h3>Tasks</h3>
          <p className="subtle">Plan priorities and track progress.</p>
        </div>
        <div className="panel-header-actions task-panel-header-actions" role="toolbar" aria-label="Task actions">
          <div className="task-smart-controls">
            <label className={`task-smart-switch ${smartSortEnabled ? 'is-on' : ''}`}>
              <span className="task-smart-switch-label">Smart sort</span>
              <span className="task-smart-switch-control">
                <input
                  className="task-smart-switch-input"
                  type="checkbox"
                  role="switch"
                  aria-checked={smartSortEnabled}
                  checked={smartSortEnabled}
                  onChange={(event) => setSmartSortEnabled(event.target.checked)}
                  aria-label="Enable smart sorting"
                />
                <span className="task-smart-switch-track" aria-hidden="true">
                  <span className="task-smart-switch-thumb" />
                  <span className="task-smart-switch-glow" />
                </span>
              </span>
              <span className="task-smart-switch-state" aria-hidden="true">
                {smartSortEnabled ? 'On' : 'Off'}
              </span>
            </label>
            <div className="task-smart-info-wrap" ref={smartInfoRef}>
              <button
                className="task-smart-info-btn"
                type="button"
                onClick={() => setSmartInfoOpen((current) => !current)}
                aria-label="How smart sorting works"
                aria-expanded={smartInfoOpen}
              >
                i
              </button>
              {smartInfoOpen && (
                <div className="task-smart-popover" role="dialog" aria-label="Smart sorting details">
                  <p>
                    Smart sort ranks active tasks by daily window urgency and multilingual category detection
                    (IT/EN/ES/FR).
                  </p>
                  <p>Manual category overrides automatic classification.</p>
                  <p>Saved priority values are never modified automatically.</p>
                </div>
              )}
            </div>
          </div>
          <span className="task-header-count">{activeTasks.length} active</span>
          <button className="task-header-link task-header-link--accent" type="button" onClick={openCreateModal}>
            New task
          </button>
          <button className="task-header-link" type="button" onClick={openImportModal}>
            Import
          </button>
          <button className="task-header-link" type="button" onClick={handleExport} disabled={!hasActiveTasks}>
            Export
          </button>
        </div>
      </div>
      {addToastVisible && (
        <div className="task-add-toast" role="status" aria-live="polite">
          Task added.
        </div>
      )}
      {importToastText && (
        <div className="task-import-toast" role="status" aria-live="polite">
          {importToastText}
        </div>
      )}
      {error && (
        <div className="error-banner" role="alert">
          {error}
        </div>
      )}
      <div className="task-list" role="list">
        {loading && <p className="subtle">Loading tasks...</p>}
        {!loading && activeTasks.length === 0 && !error && (
          <p className="subtle">No tasks yet. Create one to get started.</p>
        )}
        {activeTasks.map((task) => (
          <div
            className={`task-item ${task.id === activeTaskId ? 'active' : ''}`}
            key={task.id}
            role="listitem"
          >
            {editingId === task.id ? (
              <div className="task-edit">
                <div className="task-edit-fields">
                  <label className="field">
                    <div className="field-head">
                      <span>Task title</span>
                      <span className={`field-counter ${editTitle.length >= TASK_TITLE_MAX ? 'max' : ''}`}>
                        {editTitle.length}/{TASK_TITLE_MAX}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={editTitle}
                      maxLength={TASK_TITLE_MAX}
                      onChange={(event) => setEditTitle(event.target.value)}
                      aria-label="Task title"
                    />
                  </label>

                  <label className="field">
                    <div className="field-head">
                      <span>Notes</span>
                      <span className={`field-counter ${editNotes.length >= TASK_NOTES_MAX ? 'max' : ''}`}>
                        {editNotes.length}/{TASK_NOTES_MAX}
                      </span>
                    </div>
                    <textarea
                      rows={3}
                      value={editNotes}
                      maxLength={TASK_NOTES_MAX}
                      onChange={(event) => setEditNotes(event.target.value)}
                      aria-label="Task notes"
                    />
                  </label>

                  <div className="task-edit-secondary-fields">
                    <label className="field">
                      <span>Estimated pomodoros</span>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={editEstimate}
                        step={1}
                        onChange={(event) => {
                          const next = parseRoundedPomos(event.target.value);
                          if (next === null) return;
                          setEditEstimate(next);
                        }}
                        onBlur={() => setEditEstimate((current) => clampPomos(current))}
                        aria-label="Estimated pomodoros"
                      />
                    </label>
                    <label className="field">
                      <span>Priority</span>
                      <select
                        value={editPriority}
                        onChange={(event) => setEditPriority(event.target.value as TaskPriority)}
                        aria-label="Task priority"
                      >
                        <option value="high">High</option>
                        <option value="medium">Medium</option>
                        <option value="low">Low</option>
                      </select>
                    </label>
                  </div>

                  <div className="task-edit-secondary-fields">
                    <label className="field">
                      <span>Category mode</span>
                      <select
                        value={editCategorySource}
                        onChange={(event) => setEditCategorySource(event.target.value as TaskCategorySource)}
                        aria-label="Category mode"
                      >
                        <option value="auto">Auto (suggested: {categoryLabelMap[editAutoCategory]})</option>
                        <option value="manual">Manual</option>
                      </select>
                    </label>
                    {editCategorySource === 'manual' ? (
                      <label className="field">
                        <span>Manual category</span>
                        <select
                          value={editManualCategory}
                          onChange={(event) => setEditManualCategory(event.target.value as TaskCategory)}
                          aria-label="Manual category"
                        >
                          {categoryValueOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      <div className="field task-auto-chip">
                        <span>Detected category</span>
                        <span className={`task-category-badge category-${editAutoCategory}`}>
                          {categoryLabelMap[editAutoCategory]}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="task-window-controls">
                    <label className="task-window-toggle">
                      <input
                        type="checkbox"
                        checked={editDailyWindowEnabled}
                        onChange={(event) => setEditDailyWindowEnabled(event.target.checked)}
                      />
                      <span>Use daily time window</span>
                    </label>
                    {editDailyWindowEnabled && (
                      <div className="task-window-fields">
                        <label className="field">
                          <span>Start</span>
                          <input
                            type="time"
                            value={editDailyWindowStart}
                            onChange={(event) => setEditDailyWindowStart(event.target.value)}
                            aria-label="Daily window start"
                          />
                        </label>
                        <label className="field">
                          <span>End</span>
                          <input
                            type="time"
                            value={editDailyWindowEnd}
                            onChange={(event) => setEditDailyWindowEnd(event.target.value)}
                            aria-label="Daily window end"
                          />
                        </label>
                      </div>
                    )}
                  </div>
                </div>
                {editValidationError && (
                  <div className="error-banner" role="alert">
                    {editValidationError}
                  </div>
                )}
                <div className="task-actions task-edit-actions">
                  <button className="primary-btn" type="button" onClick={handleSaveEdit}>
                    Save
                  </button>
                  <button className="ghost-btn" type="button" onClick={cancelEdit}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div>
                  <p className="task-title">{task.title}</p>
                  {task.notes && (
                    <p className="subtle task-note-preview" title={task.notes}>
                      {task.notes}
                    </p>
                  )}
                  <p className="subtle">Estimated: {task.estimatePomos} pomodoros | Remaining: {task.remainingPomos}</p>
                  <div className="task-meta-line">
                    <span className={`priority-badge priority-${task.priority}`}>Priority {priorityLabelMap[task.priority]}</span>
                    <span className={`task-category-badge category-${task.category}`}>
                      {categoryLabelMap[task.category]}
                    </span>
                    {task.dailyWindowStart && task.dailyWindowEnd && (
                      <span className={`task-window-badge ${isTaskInDailyWindow(task) ? 'active' : ''}`}>
                        Window {task.dailyWindowStart}-{task.dailyWindowEnd}
                      </span>
                    )}
                  </div>
                  {task.remainingPomos === 0 && (
                    <p className="subtle task-ready-hint">Estimated sessions completed. Consider archiving this task.</p>
                  )}
                </div>
                <div className="task-actions">
                  <button
                    className="ghost-btn"
                    type="button"
                    onClick={() => task.id !== activeTaskId && setActiveTask(task.id)}
                    disabled={task.id === activeTaskId}
                    aria-disabled={task.id === activeTaskId}
                  >
                    {task.id === activeTaskId ? 'Active' : 'Set active'}
                  </button>
                  <button
                    className="ghost-btn"
                    type="button"
                    onClick={() => startEdit(task)}
                  >
                    Edit
                  </button>
                  <button className="ghost-btn" type="button" onClick={() => user && archiveTask(user.uid, task.id)}>
                    Archive
                  </button>
                  <button className="ghost-btn danger" type="button" onClick={() => user && deleteTask(user.uid, task.id)}>
                    Delete
                  </button>
                </div>
              </>
            )}
          </div>
        ))}
      </div>
      {archivedTasks.length > 0 && (
        <div className="archived">
          <button className="link-btn" type="button" onClick={handleToggleArchived}>
            {showArchived ? 'Hide archived' : `Show archived (${archivedTasks.length})`}
          </button>
          {archivedMounted && (
            <div className="archived-collapsible" data-open={showArchived ? 'true' : 'false'} aria-hidden={!showArchived}>
              <div className="task-list archived-list" role="list">
                {archivedTasks.map((task) => (
                  <div className="task-item archived" key={task.id} role="listitem">
                    <div>
                      <p className="task-title">{task.title}</p>
                      {task.notes && (
                        <p className="subtle task-note-preview" title={task.notes}>
                          {task.notes}
                        </p>
                      )}
                      <p className="subtle">Archived</p>
                      <div className="task-meta-line">
                        <span className={`priority-badge priority-${task.priority}`}>Priority {priorityLabelMap[task.priority]}</span>
                        <span className={`task-category-badge category-${task.category}`}>
                          {categoryLabelMap[task.category]}
                        </span>
                        {task.dailyWindowStart && task.dailyWindowEnd && (
                          <span className="task-window-badge">
                            Window {task.dailyWindowStart}-{task.dailyWindowEnd}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="task-actions">
                      <button className="ghost-btn" type="button" onClick={() => user && restoreTask(user.uid, task.id)}>
                        Restore
                      </button>
                      <button className="ghost-btn danger" type="button" onClick={() => user && deleteTask(user.uid, task.id)}>
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {createModalOpen && createPortal(createTaskModal, document.body)}
      {importModalOpen && createPortal(importModal, document.body)}
    </div>
  );
};

export default TaskPanel;
