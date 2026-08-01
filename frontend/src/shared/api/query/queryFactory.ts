export function queryKeyFactory(domain: string) {
  return {
    all: [domain] as const,
    lists: () => [domain, 'list'] as const,
    list: (filters: Record<string, unknown>) => [domain, 'list', filters] as const,
    details: () => [domain, 'detail'] as const,
    detail: (id: number | string) => [domain, 'detail', id] as const,
    byProgram: (programId: number) => [domain, 'by-program', programId] as const,
    byTopic: (topicId: number) => [domain, 'by-topic', topicId] as const,
    byLesson: (lessonId: number) => [domain, 'by-lesson', lessonId] as const,
  };
}
