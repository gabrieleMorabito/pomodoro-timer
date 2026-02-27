import type { TimerMode } from '../types';

let audioContext: AudioContext | null = null;

const toneMap: Record<TimerMode, number> = {
  focus: 440,
  break: 520,
  long_break: 392,
};

export const getNotificationPermission = () => {
  if (!('Notification' in window)) {
    return 'denied';
  }
  return Notification.permission;
};

export const requestNotificationPermission = async () => {
  if (!('Notification' in window)) {
    return 'denied' as const;
  }
  if (Notification.permission !== 'default') {
    return Notification.permission;
  }
  return Notification.requestPermission();
};

export const playEndSound = (mode: TimerMode) => {
  try {
    audioContext = audioContext ?? new AudioContext();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = toneMap[mode];
    gain.gain.value = 0.08;
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + 0.4);
  } catch {
    // Ignore audio failures.
  }
};

export const notifySessionComplete = (mode: TimerMode) => {
  if (!('Notification' in window)) {
    return;
  }
  if (Notification.permission !== 'granted') {
    return;
  }

  const title = mode === 'focus' ? 'Focus complete' : 'Break complete';
  const body = mode === 'long_break'
    ? 'Long break complete. Ready for a new cycle.'
    : mode === 'break'
      ? 'Break complete. Back to focus.'
      : 'Focus session complete. Take a short break.';

  new Notification(title, {
    body,
    icon: '/icons/icon.png',
    badge: '/icons/icon.png',
  });
};
