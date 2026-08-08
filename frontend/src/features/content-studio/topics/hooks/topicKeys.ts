import type { TopicListParams } from '../api/topics.api';
import type { TopicContext } from '../types/Topic';

/**
 * Ключи тем строятся только из стабильных, синхронно доступных идентификаторов
 * (AcademicContext: programId → grade → subject) и параметров запроса.
 * programGradeSubjectId — результат отдельного async-запроса и потому вход
 * для queryFn, а НЕ часть ключа: ключ никогда не зависит от ещё не загруженных
 * данных. Иначе React Query вычисляет ключ на каждом рендере (независимо от
 * enabled) и падает на null-полях контекста до первого API-запроса.
 */
export const topicKeys = {
  all: ['content', 'topics'] as const,
  list: (ctx: TopicContext, params?: TopicListParams) =>
    ['content', 'topics', 'by-subject', ctx.programId, ctx.gradeId, ctx.subjectId, params] as const,
  detail: (ctx: TopicContext, id: number) =>
    ['content', 'topics', 'by-subject', ctx.programId, ctx.gradeId, ctx.subjectId, id] as const,
};