import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { exercisesApi, type ExerciseFilters } from '../api/exercises.api';
import { exerciseKeys } from './exerciseKeys';
import type { Exercise, ExerciseCreateRequest, ExerciseUpdateRequest } from '../types/Exercise';

export function useExercises(filters?: ExerciseFilters, page = 0, size = 20, enabled = true) {
  return useQuery({
    queryKey: exerciseKeys.list(filters),
    queryFn: () => exercisesApi.list({ ...filters, page, size }),
    enabled,
  });
}

export function useExercise(id: number | null) {
  return useQuery({
    queryKey: exerciseKeys.detail(id!),
    queryFn: () => exercisesApi.getById(id!),
    enabled: id != null,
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
    mutationFn: ({ id, data }: { id: number; data: ExerciseUpdateRequest }) =>
      exercisesApi.update(id, data),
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
