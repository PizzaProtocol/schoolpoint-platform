import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  lessonAudioApi,
  type AttachLessonAudioRequest,
  type LessonAudioAssetDto,
} from '../api/lessonAudio.api';

export const lessonAudioKeys = {
  all: ['lesson-audio'] as const,
  list: (lessonId: number) => [...lessonAudioKeys.all, 'list', lessonId] as const,
  available: (lessonId: number, search: string) =>
    [...lessonAudioKeys.all, 'available', lessonId, search] as const,
};

/** Attached lesson-owned audio assets (read side, also available to viewers). */
export function useLessonAudioAssets(lessonId: number | null) {
  return useQuery({
    queryKey:
      lessonId != null ? lessonAudioKeys.list(lessonId) : ['lesson-audio', 'list-disabled'],
    queryFn: () => lessonAudioApi.listLessonAudio(lessonId!),
    enabled: lessonId != null,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: 30_000,
  });
}

/**
 * Picker candidates for the attach dialog. Scoped by lessonId (not exerciseId):
 * the backend returns the caller's own lesson-less uploads, AUDIO referenced by
 * visible exercise audio documents, and audio already owned by this lesson.
 */
export function useAvailableLessonAudioAssets(
  lessonId: number | null,
  search: string,
  enabled: boolean,
) {
  const normalized = search.trim();

  const queryFn = async () =>
    lessonAudioApi.listAvailableAudioAssets(lessonId!, normalized || null);

  const options = {
    queryKey:
      lessonId != null
        ? lessonAudioKeys.available(lessonId, normalized)
        : ['lesson-audio', 'available-disabled'],
    queryFn,
    enabled: lessonId != null && enabled,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  };
  return useQuery(options);
}

/** Attach (server-side import) an existing AUDIO asset to the lesson. */
export function useAttachLessonAudio(lessonId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: AttachLessonAudioRequest) => lessonAudioApi.importAudio(lessonId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: lessonAudioKeys.list(lessonId) });
      queryClient.invalidateQueries({
        queryKey: [...lessonAudioKeys.all, 'available', lessonId],
      });
    },
  });
}

export type { LessonAudioAssetDto };
