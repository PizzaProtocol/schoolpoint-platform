import type { TopicContext } from '../../topics/types/Topic';

/**
 * Ключи запросов Dashboard строятся только из стабильных идентификаторов
 * AcademicContext (programId → gradeId → subjectId) и статуса темы —
 * programGradeSubjectId остаётся аргументом queryFn, как и в topicKeys.
 */
export const dashboardKeys = {
  all: ['content', 'dashboard'] as const,
  byStatus: (ctx: TopicContext, status: string) =>
    [
      'content',
      'dashboard',
      'by-subject',
      ctx.programId,
      ctx.gradeId,
      ctx.subjectId,
      status,
    ] as const,
  programProgress: (programId: number) =>
    ['content', 'dashboard', 'program-progress', programId] as const,
  /**
   * Агрегаты выбранного предмета. Префикс ['content', 'program-grade-subjects']
   * используется для точечной инвалидации при изменениях тем/уроков и настроек.
   */
  subjectProgress: (programGradeSubjectId: number) =>
    ['content', 'program-grade-subjects', 'progress', programGradeSubjectId] as const,
};