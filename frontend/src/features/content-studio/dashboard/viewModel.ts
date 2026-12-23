import type { Topic, TopicStatus } from '../topics/types/Topic';

/**
 * Реальные метрики Dashboard: количество тем текущего ProgramGradeSubject
 * по каждому статусу. Вычисляется backend'ом (totalElements), а не фронтом.
 */
export interface DashboardCounts {
  drafts: number;
  published: number;
  archived: number;
}

export const CONTINUE_WORKING_LIMIT = 5;
export const RECENT_DRAFTS_LIMIT = 5;

/**
 * ViewModel главной страницы Content Studio.
 * Строится исключительно из ответов topics API в контексте текущего
 * program/grade/subject. Метрик, которых backend не предоставляет
 * (задачи, очередь, ревью, прогресс), в модели нет.
 */
export interface DashboardViewModel {
  counts: DashboardCounts;
  /** Темы в работе (только DRAFT) — «Продолжить работу», по updatedAt desc. */
  continueWorking: Topic[];
  /** Активные темы (DRAFT + PUBLISHED) для прогресса наполнения. */
  activeTopics: Topic[];
  /** Черновики — раздел «Черновики», по updatedAt desc. */
  recentDrafts: Topic[];
  /** Архив не входит ни в один рабочий список Dashboard. */
  hasAnyContent: boolean;
}

function byUpdatedAtDesc(a: Topic, b: Topic): number {
  return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
}

export function buildDashboardViewModel(
  byStatus: Record<TopicStatus, Topic[]>,
): DashboardViewModel {
  const drafts = byStatus.DRAFT;
  const published = byStatus.PUBLISHED;
  const archived = byStatus.ARCHIVED;

  const continueWorking = [...drafts]
    .sort(byUpdatedAtDesc)
    .slice(0, CONTINUE_WORKING_LIMIT);
  const recentDrafts = [...drafts].sort(byUpdatedAtDesc).slice(0, RECENT_DRAFTS_LIMIT);

  return {
    counts: {
      drafts: drafts.length,
      published: published.length,
      archived: archived.length,
    },
    continueWorking,
    activeTopics: [...drafts, ...published].sort(byUpdatedAtDesc),
    recentDrafts,
    hasAnyContent: drafts.length > 0 || published.length > 0,
  };
}