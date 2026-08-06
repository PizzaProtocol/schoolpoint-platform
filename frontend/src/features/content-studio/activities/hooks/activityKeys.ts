export const activityKeys = {
  all: ['content', 'activities'] as const,
  list: (lessonId: number, params?: { search?: string }) =>
    ['content', 'activities', 'by-lesson', lessonId, params] as const,
  detail: (lessonId: number, id: number) =>
    ['content', 'activities', 'by-lesson', lessonId, id] as const,
};
