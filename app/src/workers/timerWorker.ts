/// <reference lib="webworker" />

const ctx = self as DedicatedWorkerGlobalScope;

export type WorkerMessage =
  | { type: 'start'; intervalMs?: number }
  | { type: 'stop' };

let intervalId: number | null = null;
let intervalMs = 1000;

const sendTick = () => {
  ctx.postMessage({ type: 'tick', now: Date.now() });
};

const start = () => {
  if (intervalId !== null) return;
  intervalId = setInterval(sendTick, intervalMs);
  sendTick();
};

const stop = () => {
  if (intervalId === null) return;
  clearInterval(intervalId);
  intervalId = null;
};

ctx.addEventListener('message', (event: MessageEvent<WorkerMessage>) => {
  const message = event.data as WorkerMessage;
  if (message.type === 'start') {
    if (typeof message.intervalMs === 'number') {
      intervalMs = message.intervalMs;
    }
    start();
  }
  if (message.type === 'stop') {
    stop();
  }
});

export {};
