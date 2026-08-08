import { buildContentViewModel } from '../lifecycle/lifecycle-definition';
import type {
  ContentChecklistItem,
  ContentViewModel,
  ContentLifecycleSource,
  PublishBlocker,
} from '../lifecycle/types';
import type { Topic } from './types/Topic';

/** Связывает ключи пунктов чеклиста с кодами блокеров публикации. */
const BLOCKER_BY_KEY: Record<string, PublishBlocker> = {
  title: 'NO_TITLE',
  description: 'NO_DESCRIPTION',
};

/**
 * Строит модель жизненного цикла из конкретного объекта сущности.
 * <p>
 * MVP-правило публикации темы: обязательны только название и описание.
 * Уроки, упражнения и тесты не блокируют публикацию — тему можно опубликовать
 * как контейнер и постепенно дополнять контент после публикации.
 * <p>
 * Для подключения нового типа контента (Lesson, Activity, Quiz, …) достаточно
 * создать аналогичную фабрику: бизнес-правила и UI остаются общими.
 */
export function buildTopicContentViewModel(
  topic: Topic,
  options: { readOnly?: boolean } = {},
): ContentViewModel {
  const source: ContentLifecycleSource = {
    status: topic.status,
    currentVersion: topic.currentVersion,
    publishedVersion: topic.publishedVersion ?? null,
  };

  const checklist: ContentChecklistItem[] = [
    { key: 'title', label: 'Заполнить название', done: Boolean(topic.title?.trim()) },
    { key: 'description', label: 'Добавить описание', done: Boolean(topic.description?.trim()) },
  ];

  const blockers: PublishBlocker[] = checklist
    .filter((item) => !item.done)
    .map((item) => BLOCKER_BY_KEY[item.key])
    .filter((blocker): blocker is PublishBlocker => blocker != null);

  return buildContentViewModel(source, {
    readOnly: options.readOnly,
    publishBlockers: blockers,
    checklist,
    noun: 'тему',
  });
}