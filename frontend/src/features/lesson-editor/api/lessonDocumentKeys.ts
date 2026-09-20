/** Query keys for the lesson document workspace. */
export const lessonDocumentKeys = {
  all: ['lesson-document'] as const,
  document: (topicId: number, lessonId: number) => ['lesson-document', topicId, lessonId] as const,
  /** @deprecated use document(topicId, lessonId) */
  documentByLesson: (lessonId: number) => ['lesson-document', lessonId] as const,
  asset: (assetUuid: string) => ['lesson-asset', assetUuid] as const,
};