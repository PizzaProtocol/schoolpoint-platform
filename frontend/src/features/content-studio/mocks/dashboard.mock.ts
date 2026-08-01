export interface ContinueWorkingItem {
  id: number;
  title: string;
  type: 'lesson' | 'topic' | 'test';
  updatedAt: string;
  progress: number;
  status: 'draft' | 'review' | 'approved' | 'published';
  exercisesCount: number;
  exercisesTotal: number;
  testCount: number;
}

export const MOCK_RECENT: ContinueWorkingItem[] = [
  { id: 1, title: 'Сложение и вычитание', type: 'lesson', updatedAt: '10 мин назад', progress: 0.6, status: 'draft', exercisesCount: 3, exercisesTotal: 5, testCount: 1 },
  { id: 2, title: 'Натуральные числа', type: 'topic', updatedAt: '1 час назад', progress: 0.8, status: 'review', exercisesCount: 4, exercisesTotal: 5, testCount: 2 },
  { id: 3, title: 'Входной контроль', type: 'test', updatedAt: '3 часа назад', progress: 1, status: 'published', exercisesCount: 0, exercisesTotal: 0, testCount: 1 },
];

export interface ChangeEventItem {
  id: number;
  entityType: 'lesson' | 'topic' | 'test';
  entityName: string;
  action: string;
  userName: string;
  timestamp: string;
  status: 'draft' | 'review' | 'approved' | 'published' | 'rejected';
  dateGroup: 'today' | 'yesterday' | 'earlier';
}

export const MOCK_EVENTS: ChangeEventItem[] = [
  { id: 1, entityType: 'lesson', entityName: 'Сложение натуральных чисел', action: 'обновлён', userName: 'Иванов И.', timestamp: '10 мин назад', status: 'draft', dateGroup: 'today' },
  { id: 2, entityType: 'topic', entityName: 'Натуральные числа', action: 'создан', userName: 'Петров П.', timestamp: '1 час назад', status: 'published', dateGroup: 'today' },
  { id: 3, entityType: 'test', entityName: 'Входной контроль', action: 'опубликован', userName: 'Сидорова М.', timestamp: '3 часа назад', status: 'published', dateGroup: 'today' },
  { id: 4, entityType: 'lesson', entityName: 'Вычитание', action: 'на approval', userName: 'Иванов И.', timestamp: '2 часа назад', status: 'review', dateGroup: 'yesterday' },
  { id: 5, entityType: 'topic', entityName: 'Дроби', action: 'возвращён', userName: 'Петров П.', timestamp: '5 часов назад', status: 'rejected', dateGroup: 'yesterday' },
];

export interface DraftItem {
  id: number;
  title: string;
  type: 'lesson' | 'topic' | 'test';
  updatedAt: string;
}

export const MOCK_DRAFTS: DraftItem[] = [
  { id: 4, title: 'Десятичные дроби', type: 'lesson', updatedAt: '10 мин назад' },
  { id: 5, title: 'Умножение', type: 'topic', updatedAt: '1 час назад' },
  { id: 6, title: 'Алгебра. Тест 1', type: 'test', updatedAt: '3 часа назад' },
];

export interface TaskItem {
  id: number;
  title: string;
  action: string;
  priority: 'high' | 'medium' | 'low';
  source: string;
  route: string;
}

export const MOCK_TASKS: TaskItem[] = [
  { id: 1, title: 'Завершить упражнения для «Дроби»', action: 'add_exercises', priority: 'high', source: 'lesson', route: '/content/lessons/42' },
  { id: 2, title: 'Доработать тему «Алгебра» (замечания: Иванов И.)', action: 'fix_review', priority: 'high', source: 'topic', route: '/content/topics/7' },
  { id: 3, title: 'Отправить «Числа» на согласование', action: 'send_approval', priority: 'medium', source: 'topic', route: '/content/topics/5' },
  { id: 4, title: 'AI: добавить тест к «Сложение»', action: 'ai_generate_test', priority: 'medium', source: 'ai', route: '/content/lessons/1' },
];

export interface QueueItem {
  id: number;
  title: string;
  type: 'lesson' | 'topic' | 'test';
  sentAt: string;
  reviewer?: string;
  submitter?: string;
}

export const MOCK_QUEUE: QueueItem[] = [
  { id: 10, title: 'Алгебра', type: 'topic', sentAt: '26 июля', reviewer: undefined, submitter: 'Иванов И.' },
  { id: 11, title: 'Числа', type: 'topic', sentAt: '25 июля', reviewer: undefined, submitter: 'Петров П.' },
];

export const MOCK_KPI = {
  drafts: 12,
  pendingReview: 3,
  published: 58,
  archived: 6,
} as const;
