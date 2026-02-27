import { describe, expect, it } from 'vitest';
import {
  compareTasksSmart,
  detectTaskCategory,
  isTaskInDailyWindow,
  resolveTaskCategory,
  sanitizeDailyWindow,
} from './taskSmart';
import type { Task } from '../types';

const buildTask = (override: Partial<Task>): Task => ({
  id: override.id ?? 'task-1',
  title: override.title ?? 'Default task',
  notes: override.notes ?? '',
  createdAt: override.createdAt ?? 1,
  updatedAt: override.updatedAt ?? 1,
  archivedAt: override.archivedAt ?? null,
  estimatePomos: override.estimatePomos ?? 1,
  remainingPomos: override.remainingPomos ?? 1,
  priority: override.priority ?? 'medium',
  category: override.category ?? 'other',
  categorySource: override.categorySource ?? 'auto',
  dailyWindowStart: override.dailyWindowStart ?? null,
  dailyWindowEnd: override.dailyWindowEnd ?? null,
});

describe('taskSmart', () => {
  it('detects categories using multilingual keywords', () => {
    expect(detectTaskCategory({ title: 'Rispondi al messaggio di Marco', notes: '' })).toBe('reply');
    expect(detectTaskCategory({ title: 'Call customer support', notes: '' })).toBe('call');
    expect(detectTaskCategory({ title: 'Reunion avec le client demain', notes: '' })).toBe('meeting');
    expect(detectTaskCategory({ title: 'Hacer la compra en supermercado', notes: '' })).toBe('errands');
  });

  it('honors manual category override', () => {
    expect(resolveTaskCategory({
      title: 'Reply to Luca',
      notes: '',
      category: 'deep_work',
      categorySource: 'manual',
    })).toBe('deep_work');
    expect(resolveTaskCategory({
      title: 'Reply to Luca',
      notes: '',
      category: undefined,
      categorySource: 'manual',
    })).toBe('other');
  });

  it('sanitizes and evaluates daily windows', () => {
    expect(sanitizeDailyWindow('09:00', '11:00')).toEqual({
      dailyWindowStart: '09:00',
      dailyWindowEnd: '11:00',
    });
    expect(sanitizeDailyWindow('11:00', '09:00')).toEqual({
      dailyWindowStart: null,
      dailyWindowEnd: null,
    });
    expect(sanitizeDailyWindow('9:00', '11:00')).toEqual({
      dailyWindowStart: null,
      dailyWindowEnd: null,
    });

    const now = new Date(2026, 1, 26, 10, 15, 0, 0).getTime();
    expect(isTaskInDailyWindow(buildTask({
      dailyWindowStart: '09:00',
      dailyWindowEnd: '11:00',
    }), now)).toBe(true);
    expect(isTaskInDailyWindow(buildTask({
      dailyWindowStart: '12:00',
      dailyWindowEnd: '14:00',
    }), now)).toBe(false);
  });

  it('sorts urgent window tasks before others in smart mode', () => {
    const now = new Date(2026, 1, 26, 10, 15, 0, 0).getTime();
    const urgentReply = buildTask({
      id: 'urgent',
      title: 'Reply customer email',
      notes: '',
      priority: 'low',
      createdAt: 10,
      categorySource: 'auto',
      dailyWindowStart: '09:00',
      dailyWindowEnd: '11:00',
    });
    const highPriorityNoWindow = buildTask({
      id: 'high',
      title: 'Write docs',
      notes: '',
      priority: 'high',
      createdAt: 1,
      category: 'deep_work',
      categorySource: 'manual',
      dailyWindowStart: null,
      dailyWindowEnd: null,
    });

    const sorted = [highPriorityNoWindow, urgentReply].sort((a, b) => compareTasksSmart(a, b, now));
    expect(sorted[0]?.id).toBe('urgent');
  });
});
