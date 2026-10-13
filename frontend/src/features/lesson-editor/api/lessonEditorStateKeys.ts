/** Query keys for the per-user Lesson Editor state. */
export const lessonEditorStateKeys = {
  all: ['lesson-editor-state'] as const,
  state: (topicId: number, lessonId: number) => ['lesson-editor-state', topicId, lessonId] as const,
};
