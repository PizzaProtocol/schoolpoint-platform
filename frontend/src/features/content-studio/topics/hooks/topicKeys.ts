import type { TopicListParams } from '../api/topics.api';
import type { TopicContext } from '../types/Topic';

export const topicKeys = {
  all: ['content', 'topics'] as const,
  list: (ctx: TopicContext, params?: TopicListParams) =>
    ['content', 'topics', 'by-subject', ctx.programId, ctx.programGradeId, ctx.subjectId, params] as const,
  detail: (ctx: TopicContext, id: number) =>
    ['content', 'topics', 'by-subject', ctx.programId, ctx.programGradeId, ctx.subjectId, id] as const,
};
