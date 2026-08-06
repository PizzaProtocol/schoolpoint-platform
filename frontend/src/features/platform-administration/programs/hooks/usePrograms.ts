import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { programKeys } from './programKeys';
import { LOOKUP_STALE_TIME } from '../../../../shared/api/queryTimes';
import { programsApi } from '../api/programs.api';
import type { CreateProgramRequest, UpdateProgramRequest } from '../types/Program';

export function usePrograms() {
  return useQuery({
    queryKey: programKeys.lists(),
    queryFn: () => programsApi.list(),
    staleTime: LOOKUP_STALE_TIME,
  });
}

export function useProgram(id: number | null) {
  return useQuery({
    queryKey: programKeys.detail(id!),
    queryFn: () => programsApi.getById(id!),
    enabled: id != null,
  });
}

export function useCreateProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateProgramRequest) => programsApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: programKeys.all });
    },
  });
}

export function useUpdateProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateProgramRequest }) => programsApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: programKeys.all });
    },
  });
}

export function useDeleteProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => programsApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: programKeys.all });
    },
  });
}

export function usePublishProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => programsApi.publish(id),
    onSuccess: (updatedProgram, id) => {
      queryClient.setQueryData(programKeys.detail(id), updatedProgram);
      queryClient.invalidateQueries({ queryKey: programKeys.all });
      queryClient.invalidateQueries({ queryKey: programKeys.structure(id) });
    },
  });
}

export function useCreateProgramDraft() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => programsApi.createDraft(id),
    onSuccess: (newDraft) => {
      queryClient.setQueryData(programKeys.detail(newDraft.id), newDraft);
      queryClient.invalidateQueries({ queryKey: programKeys.all });
    },
  });
}

export function useArchiveProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => programsApi.archive(id),
    onSuccess: (updatedProgram, id) => {
      queryClient.setQueryData(programKeys.detail(id), updatedProgram);
      queryClient.invalidateQueries({ queryKey: programKeys.all });
    },
  });
}

export function useRestoreProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => programsApi.restore(id),
    onSuccess: (updatedProgram, id) => {
      queryClient.setQueryData(programKeys.detail(id), updatedProgram);
      queryClient.invalidateQueries({ queryKey: programKeys.all });
    },
  });
}
