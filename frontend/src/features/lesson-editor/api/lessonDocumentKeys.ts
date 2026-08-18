/** Query keys for the lesson document workspace. */
export const lessonDocumentKeys = {
  all: ['lesson-document'] as const,
  document: (lessonId: number) => ['lesson-document', lessonId] as const,
  asset: (assetUuid: string) => ['lesson-asset', assetUuid] as const,
};