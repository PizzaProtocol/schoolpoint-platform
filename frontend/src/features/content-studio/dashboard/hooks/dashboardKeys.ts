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
};