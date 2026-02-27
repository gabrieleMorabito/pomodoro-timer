import type { WorkerMessage } from '../workers/timerWorker';

type TickListener = (now: number) => void;

type WorkerReply = { type: 'tick'; now: number };

let worker: Worker | null = null;
const listeners = new Set<TickListener>();
let started = false;

const ensureWorker = () => {
  if (worker) return worker;
  worker = new Worker(new URL('../workers/timerWorker.ts', import.meta.url), { type: 'module' });
  worker.addEventListener('message', (event: MessageEvent<WorkerReply>) => {
    if (event.data?.type === 'tick') {
      listeners.forEach((listener) => listener(event.data.now));
    }
  });
  return worker;
};

export const startTicker = (intervalMs = 1000) => {
  const instance = ensureWorker();
  if (started) return;
  started = true;
  instance.postMessage({ type: 'start', intervalMs } as WorkerMessage);
};

export const stopTicker = () => {
  if (!worker) return;
  if (!started) return;
  started = false;
  worker.postMessage({ type: 'stop' } as WorkerMessage);
};

export const terminateTicker = () => {
  if (!worker) return;
  worker.terminate();
  worker = null;
  started = false;
  listeners.clear();
};

export const onTick = (listener: TickListener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
