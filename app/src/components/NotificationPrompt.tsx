import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { requestNotificationPermission, getNotificationPermission } from '../lib/notifications';
import { useTimerStore } from '../stores/timerStore';

const NotificationPrompt = () => {
  const { notifyPromptVisible, hideNotificationPrompt } = useTimerStore();
  const [busy, setBusy] = useState(false);
  const enableButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!notifyPromptVisible || getNotificationPermission() !== 'default') return;
    enableButtonRef.current?.focus();
  }, [notifyPromptVisible]);

  if (!notifyPromptVisible || getNotificationPermission() !== 'default') {
    return null;
  }

  const handleEnable = async () => {
    setBusy(true);
    await requestNotificationPermission();
    hideNotificationPrompt();
    setBusy(false);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      hideNotificationPrompt();
    }
  };

  return (
    <div
      className="toast"
      role="dialog"
      aria-modal="false"
      aria-labelledby="notify-title"
      aria-describedby="notify-desc"
      onKeyDown={handleKeyDown}
    >
      <div>
        <p className="toast-title" id="notify-title">Enable notifications?</p>
        <p className="subtle" id="notify-desc">Get an alert when a focus session ends.</p>
      </div>
      <div className="toast-actions">
        <button className="ghost-btn" type="button" onClick={hideNotificationPrompt} disabled={busy}>
          Not now
        </button>
        <button className="primary-btn" type="button" onClick={handleEnable} disabled={busy} ref={enableButtonRef}>
          Enable
        </button>
      </div>
    </div>
  );
};

export default NotificationPrompt;
