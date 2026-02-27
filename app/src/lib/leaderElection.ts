const LOCK_KEY = 'ot_leader_lock';
const CHANNEL = 'ot_leader_channel';
const HEARTBEAT_MS = 2000;
const EXPIRE_MS = 5000;

const tabId = (globalThis.crypto && 'randomUUID' in globalThis.crypto)
  ? globalThis.crypto.randomUUID()
  : `tab-${Math.random().toString(36).slice(2)}`;

const storageAvailable = (() => {
  try {
    if (typeof window === 'undefined') return false;
    const testKey = '__ot_leader_test__';
    window.localStorage.setItem(testKey, testKey);
    window.localStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
})();

type HelloMessage = { type: 'leader:hello'; tabId: string; ts: number };

let isLeader = false;
let started = false;
let channel: BroadcastChannel | null = null;
let heartbeat: number | null = null;
const listeners = new Set<(value: boolean) => void>();
const peers = new Map<string, number>();

const readLock = () => {
  if (!storageAvailable) return null;
  try {
    const raw = localStorage.getItem(LOCK_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as { tabId: string; ts: number };
  } catch {
    return null;
  }
};

const writeLock = () => {
  if (!storageAvailable) return;
  try {
    const payload = JSON.stringify({ tabId, ts: Date.now() });
    localStorage.setItem(LOCK_KEY, payload);
  } catch {
    // Ignore storage write failures (private mode or quota exceeded).
  }
};

const setLeader = (next: boolean) => {
  if (isLeader === next) return;
  isLeader = next;
  listeners.forEach((listener) => listener(isLeader));
};

const checkLeadershipWithStorage = () => {
  const lock = readLock();
  if (!lock || Date.now() - lock.ts > EXPIRE_MS || lock.tabId === tabId) {
    writeLock();
    setLeader(true);
  } else {
    setLeader(false);
  }
};

const handleStorage = (event: StorageEvent) => {
  if (event.key === LOCK_KEY) {
    checkLeadershipWithStorage();
  }
};

const prunePeers = (now: number) => {
  for (const [peerId, lastSeen] of peers) {
    if (now - lastSeen > EXPIRE_MS) {
      peers.delete(peerId);
    }
  }
};

const computeLeaderFromPeers = (now: number) => {
  prunePeers(now);
  const candidates = [tabId, ...peers.keys()].sort();
  const leaderId = candidates[0];
  setLeader(leaderId === tabId);
};

const broadcastHello = () => {
  channel?.postMessage({ type: 'leader:hello', tabId, ts: Date.now() } satisfies HelloMessage);
};

const checkLeadershipWithChannel = () => {
  const now = Date.now();
  broadcastHello();
  computeLeaderFromPeers(now);
};

const handleChannelMessage = (event: MessageEvent) => {
  if (event.data?.type === 'leader:hello') {
    if (storageAvailable) return;
    const message = event.data as HelloMessage;
    if (message.tabId && message.tabId !== tabId) {
      peers.set(message.tabId, Date.now());
      computeLeaderFromPeers(Date.now());
    }
    return;
  }

  if (!storageAvailable) return;
  if (event.data?.type === 'leader:ping') {
    if (isLeader) {
      channel?.postMessage({ type: 'leader:present', tabId });
    }
  }
  if (event.data?.type === 'leader:present') {
    if (event.data?.tabId !== tabId) {
      setLeader(false);
    }
  }
};

export const initLeaderElection = () => {
  if (started) return;
  started = true;
  channel = 'BroadcastChannel' in window ? new BroadcastChannel(CHANNEL) : null;
  channel?.addEventListener('message', handleChannelMessage);

  if (storageAvailable) {
    checkLeadershipWithStorage();
    window.addEventListener('storage', handleStorage);
    heartbeat = window.setInterval(checkLeadershipWithStorage, HEARTBEAT_MS);
    channel?.postMessage({ type: 'leader:ping', tabId });
    return;
  }

  if (!channel) {
    // No cross-tab coordination possible: act as leader.
    setLeader(true);
    return;
  }

  peers.clear();
  broadcastHello();
  computeLeaderFromPeers(Date.now());
  heartbeat = window.setInterval(checkLeadershipWithChannel, HEARTBEAT_MS);
};

export const onLeaderChange = (listener: (value: boolean) => void) => {
  listeners.add(listener);
  listener(isLeader);
  return () => {
    listeners.delete(listener);
  };
};

export const getIsLeader = () => isLeader;

export const stopLeaderElection = () => {
  if (!started) return;
  started = false;
  if (heartbeat) {
    clearInterval(heartbeat);
  }
  heartbeat = null;
  peers.clear();
  channel?.removeEventListener('message', handleChannelMessage);
  channel?.close();
  channel = null;
  window.removeEventListener('storage', handleStorage);
  setLeader(false);
};
