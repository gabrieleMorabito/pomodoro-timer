import type { Task, TaskCategory, TaskCategorySource, TaskPriority } from '../types';

export const TASK_TITLE_MAX = 200;
export const TASK_NOTES_MAX = 500;
export const TASK_TIME_PATTERN = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
export const TASK_CATEGORIES: TaskCategory[] = ['reply', 'call', 'meeting', 'deep_work', 'admin', 'errands', 'other'];

const PRIORITY_RANK: Record<TaskPriority, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

const DETECTION_TIE_ORDER: TaskCategory[] = ['reply', 'call', 'meeting', 'admin', 'errands', 'deep_work', 'other'];

const SMART_CATEGORY_WEIGHT: Record<TaskCategory, number> = {
  reply: 72,
  call: 70,
  meeting: 66,
  admin: 44,
  errands: 36,
  deep_work: 28,
  other: 12,
};

const CATEGORY_KEYWORDS: Record<TaskCategory, string[]> = {
  reply: [
    'reply',
    'respond',
    'response',
    'answer',
    'message',
    'messages',
    'email',
    'mail',
    'chat',
    'dm',
    'rispondi',
    'rispondere',
    'risposta',
    'messaggio',
    'messaggi',
    'correo',
    'mensaje',
    'mensajes',
    'responder',
    'respuesta',
    'mail',
    'repondre',
    'reponse',
    'message',
    'messages',
    'courriel',
  ],
  call: [
    'call',
    'phone',
    'ring',
    'voicemail',
    'telephoner',
    'chiama',
    'chiamare',
    'telefonata',
    'telefonare',
    'llamar',
    'llamada',
    'telefono',
    'appel',
    'appeler',
    'telephone',
  ],
  meeting: [
    'meeting',
    'meet',
    'sync',
    'standup',
    'review',
    'zoom',
    'calendar',
    'call with',
    'riunione',
    'incontro',
    'allineamento',
    'retro',
    'reunion',
    'agenda',
    'rendez vous',
    'entretien',
  ],
  deep_work: [
    'deep work',
    'focus',
    'build',
    'implement',
    'coding',
    'programming',
    'study',
    'research',
    'scrivere',
    'sviluppare',
    'progettare',
    'concentrato',
    'desarrollo',
    'programar',
    'estudio',
    'recherche',
    'developper',
  ],
  admin: [
    'admin',
    'invoice',
    'billing',
    'expense',
    'document',
    'docs',
    'organize',
    'organise',
    'planning',
    'paperwork',
    'amministrazione',
    'fattura',
    'documento',
    'organizzare',
    'archivo',
    'factura',
    'administratif',
    'facture',
  ],
  errands: [
    'shopping',
    'grocery',
    'groceries',
    'supermarket',
    'pharmacy',
    'bank',
    'buy',
    'pickup',
    'commissioni',
    'spesa',
    'compra',
    'supermercato',
    'farmacia',
    'banca',
    'comprare',
    'recados',
    'comprar',
    'supermarche',
    'courses',
    'pharmacie',
  ],
  other: [],
};

type SmartSortTask = Pick<
  Task,
  | 'id'
  | 'title'
  | 'notes'
  | 'priority'
  | 'createdAt'
  | 'category'
  | 'categorySource'
  | 'dailyWindowStart'
  | 'dailyWindowEnd'
>;

type CategoryInput = {
  title: string;
  notes: string;
  category?: unknown;
  categorySource?: unknown;
};

export const isTaskCategory = (value: unknown): value is TaskCategory => (
  value === 'reply'
  || value === 'call'
  || value === 'meeting'
  || value === 'deep_work'
  || value === 'admin'
  || value === 'errands'
  || value === 'other'
);

export const isTaskCategorySource = (value: unknown): value is TaskCategorySource => value === 'auto' || value === 'manual';

export const normalizeSmartText = (value: string) => (
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
);

const normalizedKeywordMap: Record<TaskCategory, string[]> = TASK_CATEGORIES.reduce(
  (acc, category) => {
    acc[category] = CATEGORY_KEYWORDS[category].map((value) => normalizeSmartText(value)).filter(Boolean);
    return acc;
  },
  {
    reply: [],
    call: [],
    meeting: [],
    deep_work: [],
    admin: [],
    errands: [],
    other: [],
  } as Record<TaskCategory, string[]>,
);

export const detectTaskCategory = ({ title, notes }: { title: string; notes: string }) => {
  const normalizedTitle = normalizeSmartText(title);
  const normalizedNotes = normalizeSmartText(notes);
  const scores: Record<TaskCategory, number> = {
    reply: 0,
    call: 0,
    meeting: 0,
    deep_work: 0,
    admin: 0,
    errands: 0,
    other: 0,
  };

  for (const category of TASK_CATEGORIES) {
    const keywords = normalizedKeywordMap[category];
    for (const keyword of keywords) {
      if (!keyword) continue;
      if (normalizedTitle.includes(keyword)) scores[category] += 4;
      if (normalizedNotes.includes(keyword)) scores[category] += 2;
    }
  }

  let bestCategory: TaskCategory = 'other';
  let bestScore = 0;

  for (const category of DETECTION_TIE_ORDER) {
    const score = scores[category];
    if (score > bestScore) {
      bestScore = score;
      bestCategory = category;
    }
  }

  return bestCategory;
};

export const resolveTaskCategory = ({ title, notes, category, categorySource }: CategoryInput): TaskCategory => {
  const source: TaskCategorySource = isTaskCategorySource(categorySource) ? categorySource : 'auto';
  if (source === 'manual') {
    return isTaskCategory(category) ? category : 'other';
  }
  if (isTaskCategory(category)) return category;
  return detectTaskCategory({ title, notes });
};

export const isTaskWindowTime = (value: unknown): value is string => typeof value === 'string' && TASK_TIME_PATTERN.test(value);

const minutesOfDayFromTime = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  return (hours * 60) + minutes;
};

export const sanitizeDailyWindow = (start: unknown, end: unknown) => {
  if (!isTaskWindowTime(start) || !isTaskWindowTime(end)) {
    return { dailyWindowStart: null, dailyWindowEnd: null };
  }
  if (start >= end) {
    return { dailyWindowStart: null, dailyWindowEnd: null };
  }
  return { dailyWindowStart: start, dailyWindowEnd: end };
};

export const isTaskInDailyWindow = (
  task: Pick<Task, 'dailyWindowStart' | 'dailyWindowEnd'>,
  now: number = Date.now(),
) => {
  if (!isTaskWindowTime(task.dailyWindowStart) || !isTaskWindowTime(task.dailyWindowEnd)) return false;
  if (task.dailyWindowStart >= task.dailyWindowEnd) return false;
  const nowDate = new Date(now);
  const nowMinutes = (nowDate.getHours() * 60) + nowDate.getMinutes();
  const startMinutes = minutesOfDayFromTime(task.dailyWindowStart);
  const endMinutes = minutesOfDayFromTime(task.dailyWindowEnd);
  return nowMinutes >= startMinutes && nowMinutes < endMinutes;
};

export const compareTasksClassic = (a: Pick<Task, 'id' | 'priority' | 'createdAt'>, b: Pick<Task, 'id' | 'priority' | 'createdAt'>) => {
  const priorityDelta = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
  if (priorityDelta !== 0) return priorityDelta;
  const createdAtDelta = a.createdAt - b.createdAt;
  if (createdAtDelta !== 0) return createdAtDelta;
  return a.id.localeCompare(b.id);
};

export const compareTasksSmart = (a: SmartSortTask, b: SmartSortTask, now: number = Date.now()) => {
  const aUrgent = isTaskInDailyWindow(a, now) ? 1 : 0;
  const bUrgent = isTaskInDailyWindow(b, now) ? 1 : 0;
  if (aUrgent !== bUrgent) return bUrgent - aUrgent;

  const aCategory = resolveTaskCategory(a);
  const bCategory = resolveTaskCategory(b);
  const categoryDelta = SMART_CATEGORY_WEIGHT[bCategory] - SMART_CATEGORY_WEIGHT[aCategory];
  if (categoryDelta !== 0) return categoryDelta;

  const priorityDelta = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
  if (priorityDelta !== 0) return priorityDelta;

  const createdAtDelta = a.createdAt - b.createdAt;
  if (createdAtDelta !== 0) return createdAtDelta;

  return a.id.localeCompare(b.id);
};
