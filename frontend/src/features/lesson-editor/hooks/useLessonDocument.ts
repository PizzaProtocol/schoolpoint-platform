import { useQuery } from '@tanstack/react-query';
import { lessonDocumentApi } from '../api/lessonDocumentApi';
import { lessonDocumentKeys } from '../api/lessonDocumentKeys';

/** Document query — single cache, keyed by topic + lesson. */
export function useLessonDocument(topicId: number | null, lessonId: number | null) {
  return useQuery({
    queryKey: lessonDocumentKeys.document(topicId ?? -1, lessonId ?? -1),
    queryFn: () => lessonDocumentApi.getDocument(topicId as number, lessonId as number),
    enabled: topicId != null && lessonId != null,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}