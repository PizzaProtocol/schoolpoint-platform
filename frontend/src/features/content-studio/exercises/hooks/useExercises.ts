import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { exercisesApi, type ExerciseFilters } from '../api/exercises.api';
import { exerciseKeys } from './exerciseKeys';
import type { Exercise, ExerciseCreateRequest, ExerciseUpdateRequest } from '../types/Exercise';

export function useExercises(filters?: ExerciseFilters, page = 0, size = 20, enabled = true) {
  return useQuery({
    queryKey: exerciseKeys.list(filters, page, size),
    queryFn: () => exercisesApi.list({ ...filters, page, size }),
    enabled,
  });
}

export function useExercise(id: number | null) {
  return useQuery({
    queryKey: exerciseKeys.detail(id!),
    queryFn: () => exercisesApi.getById(id!),
    enabled: id != null,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
    staleTime: Infinity,
  });
}

export function useCreateExercise() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: ExerciseCreateRequest) => exercisesApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: exerciseKeys.lists() });
    },
  });
}

export function useUpdateExercise() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data, programId }: { id: number; data: ExerciseUpdateRequest; programId?: number | null }) =>
      exercisesApi.update(id, data, programId),
    onSuccess: (updatedExercise) => {
      queryClient.setQueryData<Exercise>(exerciseKeys.detail(updatedExercise.id), updatedExercise);
      queryClient.invalidateQueries({ queryKey: exerciseKeys.detail(updatedExercise.id) });
      queryClient.invalidateQueries({ queryKey: exerciseKeys.lists() });
    },
  });
}

export function useDeleteExercise() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => exercisesApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: exerciseKeys.lists() });
    },
  });
}

export function usePublishExercise() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => exercisesApi.publish(id),
    onSuccess: (exercise) => {
      queryClient.setQueryData<Exercise>(exerciseKeys.detail(exercise.id), exercise);
      queryClient.invalidateQueries({ queryKey: exerciseKeys.lists() });
    },
  });
}

export function useUnpublishExercise() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => exercisesApi.unpublish(id),
    onSuccess: (exercise) => {
      queryClient.setQueryData<Exercise>(exerciseKeys.detail(exercise.id), exercise);
      queryClient.invalidateQueries({ queryKey: exerciseKeys.lists() });
    },
  });
}

export function useArchiveExercise() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => exercisesApi.archive(id),
    onSuccess: (exercise) => {
      queryClient.setQueryData<Exercise>(exerciseKeys.detail(exercise.id), exercise);
      queryClient.invalidateQueries({ queryKey: exerciseKeys.lists() });
    },
  });
}

export function useRestoreExercise() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => exercisesApi.restore(id),
    onSuccess: (exercise) => {
      queryClient.setQueryData<Exercise>(exerciseKeys.detail(exercise.id), exercise);
      queryClient.invalidateQueries({ queryKey: exerciseKeys.lists() });
    },
  });
}

export function useBulkDeleteExercise() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: number[]) => exercisesApi.bulkDelete(ids),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: exerciseKeys.lists() });
    },
  });
}

export function useCopyExercise() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => exercisesApi.copy(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: exerciseKeys.lists() });
    },
  });
}

export function useRestoreDeletedExercise() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => exercisesApi.restoreDeleted(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: exerciseKeys.lists() });
    },
  });
}

export function useExerciseGrades(id: number | null) {
  return useQuery({
    queryKey: exerciseKeys.grades(id!),
    queryFn: () => exercisesApi.getGrades(id!),
    enabled: id != null,
  });
}

export function useSetExerciseGrades(id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (gradeIds: number[]) => exercisesApi.setGrades(id, gradeIds),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: exerciseKeys.grades(id) });
      queryClient.invalidateQueries({ queryKey: exerciseKeys.detail(id) });
    },
  });
}

export function useExerciseTopics(id: number | null) {
  return useQuery({
    queryKey: exerciseKeys.topics(id!),
    queryFn: () => exercisesApi.getTopics(id!),
    enabled: id != null,
  });
}

export function useSetExerciseTopics(id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (topicIds: number[]) => exercisesApi.setTopics(id, topicIds),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: exerciseKeys.topics(id) });
      queryClient.invalidateQueries({ queryKey: exerciseKeys.detail(id) });
    },
  });
}

export function useExerciseTags(id: number | null) {
  return useQuery({
    queryKey: exerciseKeys.tags(id!),
    queryFn: () => exercisesApi.getTags(id!),
    enabled: id != null,
  });
}

export function useSetExerciseTags(id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (tagIds: string[]) => exercisesApi.setTags(id, tagIds),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: exerciseKeys.tags(id) });
      queryClient.invalidateQueries({ queryKey: exerciseKeys.detail(id) });
    },
  });
}
