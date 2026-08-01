import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../../../shared/api/query/queryKeys';
import { LOOKUP_STALE_TIME } from '../../../shared/api/queryTimes';
import { programsApi } from '../api/programs.api';
import type { CreateProgramRequest, UpdateProgramRequest } from '../types/Program';

export function usePrograms(search?: string, educationSystemId?: number) {
  return useQuery({
    queryKey: [...queryKeys.programs.lists(), search, educationSystemId],
    queryFn: () => programsApi.list(search, educationSystemId),
    staleTime: LOOKUP_STALE_TIME,
  });
}

export function useProgram(id: number | null) {
  return useQuery({
    queryKey: queryKeys.programs.detail(id!),
    queryFn: () => programsApi.getById(id!),
    enabled: id != null,
  });
}

export function useCreateProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateProgramRequest) => programsApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.programs.all });
    },
  });
}

export function useUpdateProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateProgramRequest }) => programsApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.programs.all });
    },
  });
}

export function useDeleteProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => programsApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.programs.all });
    },
  });
}

export function usePublishProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => programsApi.publish(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.programs.all });
    },
  });
}

export function useArchiveProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => programsApi.archive(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.programs.all });
    },
  });
}

export function useRestoreProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => programsApi.restore(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.programs.all });
    },
  });
}
