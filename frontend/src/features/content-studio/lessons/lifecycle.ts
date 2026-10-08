import { buildContentViewModel } from '../lifecycle/lifecycle-definition';
import type {
  ContentChecklistItem,
  ContentViewModel,
  ContentLifecycleSource,
  PublishBlocker,
} from '../lifecycle/types';
import type { LessonStatus } from './types/Lesson';

const BLOCKER_BY_KEY: Record<string, PublishBlocker> = {
  title: 'NO_TITLE',
  description: 'NO_DESCRIPTION',
  activities: 'NO_ACTIVITY',
};

/**
 * Строит модель жизненного цикла из конкретного урока.
 * <p>
 * Lesson имеет собственный lifecycle status ({@code DRAFT / PUBLISHED / ARCHIVED}),
 * управляемый backend publish/unpublish/archive/restore. Именно он является
 * источником истины для бейджа и действий на странице урока.
 * Topic имеет независимый lifecycle — {@code topic.status} здесь не используется
 * и никогда не должен подменять статус урока.
 * Чек-лист — самостоятельная готовность урока к публикации
 * (название, описание, хотя бы одна активность) и не является Lesson Readiness
 * (backend systemReady / authorReady — отдельный домен).
 */
export function buildLessonContentViewModel(
  lesson: {
    status: LessonStatus;
    title: string | null;
    description?: string | null;
    activities?: ReadonlyArray<unknown> | null;
    currentVersion: number;
    publishedVersion?: number | null;
  },
  options: { readOnly?: boolean } = {},
): ContentViewModel {
  const source: ContentLifecycleSource = {
    status: lesson.status,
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