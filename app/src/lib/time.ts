export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export const minutesToMs = (minutes: number) => Math.round(minutes * 60 * 1000);

export const formatDuration = (ms: number) => {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

export const nowMs = () => Date.now();
