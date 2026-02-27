import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useTimerStore } from '../stores/timerStore';

type SettingsPanelProps = {
  open: boolean;
  onClose: () => void;
};

const SettingsPanel = ({ open, onClose }: SettingsPanelProps) => {
  const { settings, updateSettings } = useTimerStore();
  const [draft, setDraft] = useState(settings);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const firstFieldRef = useRef<HTMLInputElement | null>(null);
  const lastActiveRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    lastActiveRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusTimer = window.setTimeout(() => {
      firstFieldRef.current?.focus();
    }, 0);
    return () => {
      window.clearTimeout(focusTimer);
      lastActiveRef.current?.focus();
    };
  }, [open]);

  const handleDialogKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return;
    const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    if (!focusable || focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const handleApply = async () => {
    await updateSettings({
      focusMinutes: Math.max(1, draft.focusMinutes),
      breakMinutes: Math.max(1, draft.breakMinutes),
      longBreakMinutes: Math.max(1, draft.longBreakMinutes),
      longBreakEvery: Math.max(2, draft.longBreakEvery),
      soundEnabled: draft.soundEnabled,
    });
    onClose();
  };

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="panel surface modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        aria-describedby="settings-desc"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={handleDialogKeyDown}
        ref={dialogRef}
      >
        <div className="modal-header">
          <div>
            <h3 id="settings-title">Session settings</h3>
            <p className="subtle" id="settings-desc">Customize your time cycle.</p>
          </div>
          <button className="ghost-btn" type="button" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="settings-grid">
          <label className="field">
            <span>Focus (min)</span>
            <input
              ref={firstFieldRef}
              type="number"
              min={1}
              value={draft.focusMinutes}
              onChange={(event) => setDraft({ ...draft, focusMinutes: Number(event.target.value) })}
            />
          </label>
          <label className="field">
            <span>Break (min)</span>
            <input
              type="number"
              min={1}
              value={draft.breakMinutes}
              onChange={(event) => setDraft({ ...draft, breakMinutes: Number(event.target.value) })}
            />
          </label>
          <label className="field">
            <span>Long break (min)</span>
            <input
              type="number"
              min={1}
              value={draft.longBreakMinutes}
              onChange={(event) => setDraft({ ...draft, longBreakMinutes: Number(event.target.value) })}
            />
          </label>
          <label className="field">
            <span>Long break every</span>
            <input
              type="number"
              min={2}
              value={draft.longBreakEvery}
              onChange={(event) => setDraft({ ...draft, longBreakEvery: Number(event.target.value) })}
            />
          </label>
        </div>
        <label className="toggle">
          <input
            type="checkbox"
            checked={draft.soundEnabled}
            onChange={(event) => setDraft({ ...draft, soundEnabled: event.target.checked })}
          />
          <span>Play sound at end of session</span>
        </label>
        <div className="modal-actions">
          <button className="ghost-btn" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="primary-btn" type="button" onClick={handleApply}>
            Apply settings
          </button>
        </div>
      </div>
    </div>
  );
};

export default SettingsPanel;
