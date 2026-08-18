import { useQuery } from '@tanstack/react-query';
import { lessonDocumentApi } from '../api/lessonDocumentApi';
import { lessonDocumentKeys } from '../api/lessonDocumentKeys';

/** Document query — single cache, keyed by lesson id. */
export function useLessonDocument(lessonId: number | null) {
  return useQuery({
    queryKey: lessonDocumentKeys.document(lessonId ?? -1),
    queryFn: () => lessonDocumentApi.getDocument(lessonId as number),
    enabled: lessonId != null,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}