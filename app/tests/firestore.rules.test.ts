import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const projectId = `temporal-horizon-rules-${Date.now()}`;

type TaskPriority = 'low' | 'medium' | 'high';
type TaskCategory = 'reply' | 'call' | 'meeting' | 'deep_work' | 'admin' | 'errands' | 'other';
type TaskCategorySource = 'auto' | 'manual';

const buildValidTask = (
  now = Date.now(),
  priority: TaskPriority = 'medium',
  category: TaskCategory = 'other',
  categorySource: TaskCategorySource = 'auto',
) => ({
  title: 'Focus mission',
  createdAt: now,
  updatedAt: now,
  archivedAt: null,
  estimatePomos: 3,
  remainingPomos: 3,
  priority,
  notes: 'Short note',
  category,
  categorySource,
  dailyWindowStart: '09:00',
  dailyWindowEnd: '11:00',
});

const buildValidTimerState = (now = Date.now()) => ({
  status: 'idle',
  mode: 'focus',
  cycle: 1,
  endAt: null,
  remainingMs: 25 * 60 * 1000,
  startedAt: null,
  activeTaskId: null,
  settings: {
    focusMinutes: 25,
    breakMinutes: 5,
    longBreakMinutes: 15,
    longBreakEvery: 4,
    soundEnabled: true,
  },
  updatedAt: now,
});

const buildValidSession = (now = Date.now()) => ({
  mode: 'focus',
  startedAt: now - 1_500_000,
  endedAt: now,
  durationMs: 1_500_000,
  taskId: null,
  cycle: 1,
  skipped: false,
  createdAt: now,
});

const buildValidWeeklyPreference = (now = Date.now()) => ({
  weeklyTarget: 20,
  updatedAt: now,
});

describe('Firestore security rules', () => {
  let testEnv: RulesTestEnvironment;

  beforeAll(async () => {
    if (!process.env.FIRESTORE_EMULATOR_HOST) {
      throw new Error('FIRESTORE_EMULATOR_HOST is not set. Run `npm run emulators:rules`.');
    }

    testEnv = await initializeTestEnvironment({
      projectId,
      firestore: {
        rules: readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8'),
      },
    });
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  it('allows owner to create and read own task', async () => {
    const aliceDb = testEnv.authenticatedContext('alice').firestore();
    const taskRef = doc(aliceDb, 'users', 'alice', 'tasks', 'task-1');

    await assertSucceeds(setDoc(taskRef, buildValidTask(1)));
    await assertSucceeds(getDoc(taskRef));
  });

  it('denies non-owner reading another user task', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const adminDb = context.firestore();
      await setDoc(doc(adminDb, 'users', 'alice', 'tasks', 'task-1'), buildValidTask(1));
    });

    const bobDb = testEnv.authenticatedContext('bob').firestore();
    await assertFails(getDoc(doc(bobDb, 'users', 'alice', 'tasks', 'task-1')));
  });

  it('allows owner updating allowed task fields', async () => {
    const aliceDb = testEnv.authenticatedContext('alice').firestore();
    const taskRef = doc(aliceDb, 'users', 'alice', 'tasks', 'task-1');
    await assertSucceeds(setDoc(taskRef, buildValidTask(1)));

    await assertSucceeds(
      updateDoc(taskRef, {
        title: 'Updated mission',
        estimatePomos: 4,
        remainingPomos: 2,
        priority: 'high',
        notes: 'Rewritten short note',
        category: 'reply',
        categorySource: 'manual',
        dailyWindowStart: '08:00',
        dailyWindowEnd: '10:30',
        updatedAt: 2,
      }),
    );
  });

  it('denies task with notes longer than 500 chars', async () => {
    const aliceDb = testEnv.authenticatedContext('alice').firestore();
    const taskRef = doc(aliceDb, 'users', 'alice', 'tasks', 'task-too-long-notes');
    const invalidTask = {
      ...buildValidTask(1),
      notes: 'x'.repeat(501),
    };

    await assertFails(setDoc(taskRef, invalidTask));
  });

  it('denies task with invalid category', async () => {
    const aliceDb = testEnv.authenticatedContext('alice').firestore();
    const taskRef = doc(aliceDb, 'users', 'alice', 'tasks', 'task-invalid-category');

    await assertFails(setDoc(taskRef, {
      ...buildValidTask(1),
      category: 'unknown',
    }));
  });

  it('denies task with invalid daily window', async () => {
    const aliceDb = testEnv.authenticatedContext('alice').firestore();
    const taskRef = doc(aliceDb, 'users', 'alice', 'tasks', 'task-invalid-window');

    await assertFails(setDoc(taskRef, {
      ...buildValidTask(1),
      dailyWindowStart: '12:00',
      dailyWindowEnd: '10:00',
    }));
  });

  it('denies owner mutating immutable createdAt field', async () => {
    const aliceDb = testEnv.authenticatedContext('alice').firestore();
    const taskRef = doc(aliceDb, 'users', 'alice', 'tasks', 'task-1');
    await assertSucceeds(setDoc(taskRef, buildValidTask(1)));

    await assertFails(
      updateDoc(taskRef, {
        createdAt: 999_999,
        updatedAt: 2,
      }),
    );
  });

  it('allows compat update for legacy task with extra fields', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const adminDb = context.firestore();
      await setDoc(doc(adminDb, 'users', 'alice', 'tasks', 'legacy-1'), {
        ...buildValidTask(1),
        legacyField: 'keep-for-now',
      });
    });

    const aliceDb = testEnv.authenticatedContext('alice').firestore();
    await assertSucceeds(
      updateDoc(doc(aliceDb, 'users', 'alice', 'tasks', 'legacy-1'), {
        title: 'Legacy title updated',
        updatedAt: 2,
      }),
    );
  });

  it('allows owner writing timerState/current with valid payload', async () => {
    const aliceDb = testEnv.authenticatedContext('alice').firestore();
    const timerRef = doc(aliceDb, 'users', 'alice', 'timerState', 'current');
    await assertSucceeds(setDoc(timerRef, buildValidTimerState(1)));
  });

  it('denies owner writing timerState for docId different from current', async () => {
    const aliceDb = testEnv.authenticatedContext('alice').firestore();
    const invalidTimerRef = doc(aliceDb, 'users', 'alice', 'timerState', 'not-current');
    await assertFails(setDoc(invalidTimerRef, buildValidTimerState(1)));
  });

  it('allows owner writing and reading preferences/weekly', async () => {
    const aliceDb = testEnv.authenticatedContext('alice').firestore();
    const preferenceRef = doc(aliceDb, 'users', 'alice', 'preferences', 'weekly');
    await assertSucceeds(setDoc(preferenceRef, buildValidWeeklyPreference(1)));
    await assertSucceeds(getDoc(preferenceRef));
  });

  it('denies invalid weekly preference payload or doc id', async () => {
    const aliceDb = testEnv.authenticatedContext('alice').firestore();
    const invalidPayloadRef = doc(aliceDb, 'users', 'alice', 'preferences', 'weekly');
    const invalidDocIdRef = doc(aliceDb, 'users', 'alice', 'preferences', 'other');

    await assertFails(setDoc(invalidPayloadRef, { weeklyTarget: 0, updatedAt: 1 }));
    await assertFails(setDoc(invalidDocIdRef, buildValidWeeklyPreference(1)));
  });

  it('allows session create but denies session update', async () => {
    const aliceDb = testEnv.authenticatedContext('alice').firestore();
    const sessionRef = doc(aliceDb, 'users', 'alice', 'sessions', 'session-1');

    await assertSucceeds(setDoc(sessionRef, buildValidSession(1)));
    await assertFails(updateDoc(sessionRef, { durationMs: 123 }));
  });
});
