import { useQuery, useQueryClient, useMutation, keepPreviousData } from '@tanstack/react-query';
import { exerciseAudioDocumentApi, type ExerciseAudioDocumentDto } from '../api/exerciseAudioDocument.api';

export const exerciseAudioKeys = {
  all: ['exercise-audio-documents'] as const,
  list: (exerciseId: number) => [...exerciseAudioKeys.all, exerciseId] as const,
  detail: (exerciseId: number, audioId: string) =>
    [...exerciseAudioKeys.all, exerciseId, audioId] as const,
};

function invalidateAudio(exerciseId: number, queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: exerciseAudioKeys.list(exerciseId) });
}

export function useExerciseAudioDocuments(exerciseId: number | null) {
  return useQuery({
    queryKey: exerciseId != null ? exerciseAudioKeys.list(exerciseId) : ['exercise-audio-documents', 'disabled'],
    queryFn: () => exerciseAudioDocumentApi.listDocuments(exerciseId!),
    enabled: exerciseId != null,
    // No placeholderData: exercise-scoped sidecar data must never leak across exercises.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
    staleTime: Infinity,
  });
}

export function useExerciseAudioDocument(exerciseId: number | null, audioId: string | null) {  return useQuery({
    queryKey:
      audioId != null && exerciseId != null
        ? exerciseAudioKeys.detail(exerciseId, audioId)
        : ['exercise-audio-document', 'disabled'],
    queryFn: () => exerciseAudioDocumentApi.getDocument(exerciseId!, audioId!),
    enabled: exerciseId != null && audioId != null,
  });
}

export function useCreateExerciseAudio(exerciseId: number) {  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { file: File; title?: string | null }) =>
      exerciseAudioDocumentApi.createDocument(exerciseId, payload.file, payload.title),
    onSuccess: () => {
      invalidateAudio(exerciseId, queryClient);
    },
  });
}

export function useReplaceExerciseAudioFile(exerciseId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ audioId, file }: { audioId: string; file: File }) =>
      exerciseAudioDocumentApi.replaceFile(exerciseId, audioId, file),
    onSuccess: (updated) => {
      queryClient.setQueryData<ExerciseAudioDocumentDto[]>(
        exerciseAudioKeys.list(exerciseId),
        (old) => (old ? old.map((d) => (d.id === updated.id ? updated : d)) : old),
      );
      invalidateAudio(exerciseId, queryClient);
      queryClient.invalidateQueries({ queryKey: exerciseAudioKeys.detail(exerciseId, updated.id) });
    },
  });
}

export function useUpdateExerciseAudioTitle(exerciseId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ audioId, title }: { audioId: string; title: string }) =>
      exerciseAudioDocumentApi.updateTitle(exerciseId, audioId, title),
    onSuccess: (updated) => {
      queryClient.setQueryData<ExerciseAudioDocumentDto[]>(
        exerciseAudioKeys.list(exerciseId),
        (old) => (old ? old.map((d) => (d.id === updated.id ? updated : d)) : old),
      );
      invalidateAudio(exerciseId, queryClient);
      queryClient.invalidateQueries({ queryKey: exerciseAudioKeys.detail(exerciseId, updated.id) });
    },
  });
}

export function useReorderExerciseAudio(exerciseId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    // Server-confirmed order only: no optimistic update. The backend assigns dense
    // positions 0..n-1 from this exact UUID array; the UI must not invent sortOrder.
    mutationFn: (audioIds: string[]) =>
      exerciseAudioDocumentApi.reorderDocuments(exerciseId, audioIds),
    onSuccess: (ordered) => {
      queryClient.setQueryData<ExerciseAudioDocumentDto[]>(
        exerciseAudioKeys.list(exerciseId),
        ordered,
      );
    },
  });
}

export function useDeleteExerciseAudio(exerciseId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (audioId: string) =>
      exerciseAudioDocumentApi.deleteDocument(exerciseId, audioId),
    onSuccess: (_, audioId) => {
      queryClient.setQueryData<ExerciseAudioDocumentDto[]>(
        exerciseAudioKeys.list(exerciseId),
        (old) => (old ? old.filter((d) => d.id !== audioId) : old),
      );
      invalidateAudio(exerciseId, queryClient);
    },
  });
}

/**
 * Student-safe read for the solve flow. Shares the exercise-scoped list key
 * with the authoring hooks (same DTO, same order), so authoring mutations
 * refresh execution panels without extra requests. No placeholderData:
 * exercise-scoped sidecar data must never leak across exercises.
 */
export function useStudentExerciseAudioDocuments(exerciseId: number | null) {
  return useQuery({
    queryKey: exerciseId != null ? exerciseAudioKeys.list(exerciseId) : ['exercise-audio-documents', 'disabled'],
    queryFn: () => exerciseAudioDocumentApi.listStudentDocuments(exerciseId!),
    enabled: exerciseId != null,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
    staleTime: Infinity,
  });
}

export function useAttachExerciseAudio(exerciseId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { assetStorageKey: string; title?: string | null }) =>
      exerciseAudioDocumentApi.attachDocument(exerciseId, payload),
    onSuccess: () => {
      invalidateAudio(exerciseId, queryClient);
    },
  });
}

/**
 * Picker for the attach flow. Separate key from the document lists (different
 * endpoint and shape); fetched only while the attach dialog is open.
 * `placeholderData` keeps the previous list visible while the search text
 * changes, so typing never flashes an empty state.
 */
export function useAvailableAudioAssets(
  exerciseId: number | null,
  search: string,
  enabled: boolean,
) {
  const normalized = search.trim();
  return useQuery({
    queryKey:
      exerciseId != null
        ? [...exerciseAudioKeys.all, 'available', exerciseId, normalized]
        : ['exercise-audio-documents', 'available-disabled'],
    queryFn: () => exerciseAudioDocumentApi.listAvailableAssets(exerciseId!, normalized || null),
    enabled: exerciseId != null && enabled,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
}
