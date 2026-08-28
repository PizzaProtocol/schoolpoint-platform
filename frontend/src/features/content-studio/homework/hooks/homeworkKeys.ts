export const homeworkKeys = {
  all: ['content', 'homework'] as const,
  byLesson: (lessonId: number) => ['content', 'homework', 'by-lesson', lessonId] as const,
  byId: (homeworkId: number) => ['content', 'homework', 'detail', homeworkId] as const,
};
