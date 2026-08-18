export const lessonKeys = {
  all: ['content', 'lessons'] as const,
  list: (topicId: number, params?: { search?: string }) =>
    ['content', 'lessons', 'by-topic', topicId, params] as const,
  detail: (topicId: number, id: number) =>
    ['content', 'lessons', 'by-topic', topicId, id] as const,
  drafts: ['content', 'lessons', 'drafts'] as const,
};
