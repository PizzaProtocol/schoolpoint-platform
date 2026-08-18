import { buildContentViewModel } from '../lifecycle/lifecycle-definition';
import type {
  ContentChecklistItem,
  ContentViewModel,
  ContentLifecycleSource,
  PublishBlocker,
} from '../lifecycle/types';
import type { TopicStatus } from '../topics/types/Topic';

const BLOCKER_BY_KEY: Record<string, PublishBlocker> = {
  title: 'NO_TITLE',
  description: 'NO_DESCRIPTION',
  activities: 'NO_ACTIVITY',
};

/**
 * Строит модель жизненного цикла из конкретного урока.
 * <p>
 * Lesson не имеет собственного статуса (нет publish/archive на стороне API —
 * ADR-014: публикация происходит на уровне темы). Поэтому фактическое состояние
 * урока определяется родительской темой ({@link TopicStatus}), передаваемой
 * как {@code parentStatus}. Чек-лист — самостоятельная готовность урока
 * (название, описание, хотя бы одна активность).
 */
export function buildLessonContentViewModel(
  lesson: {
    title: string | null;
    description?: string | null;
    activities?: ReadonlyArray<unknown> | null;
    currentVersion: number;
    publishedVersion?: number | null;
  },
  options: { readOnly?: boolean; parentStatus?: TopicStatus | null } = {},
): ContentViewModel {
  const source: ContentLifecycleSource = {
    status: options.parentStatus ?? 'DRAFT',
    currentVersion: lesson.currentVersion,
    publishedVersion: lesson.publishedVersion ?? null,
  };

  const checklist: ContentChecklistItem[] = [
    { key: 'title', label: 'Заполнить название урока', done: Boolean(lesson.title?.trim()) },
    { key: 'description', label: 'Добавить описание урока', done: Boolean(lesson.description?.trim()) },
    { key: 'activities', label: 'Добавить хотя бы одно упражнение', done: (lesson.activities?.length ?? 0) > 0 },
  ];

  const blockers: PublishBlocker[] = checklist
    .filter((item) => !item.done)
    .map((item) => BLOCKER_BY_KEY[item.key])
    .filter((blocker): blocker is PublishBlocker => blocker != null);

  return buildContentViewModel(source, {
    readOnly: options.readOnly,
    publishBlockers: blockers,
    checklist,
    noun: 'урок',
  });
}