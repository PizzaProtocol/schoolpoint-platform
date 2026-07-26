import { useQuery, useMutation, useQueryClient, skipToken } from '@tanstack/react-query';
import { programsApi } from '../api/programs.api';
import type { CreateProgramRequest, UpdateProgramRequest } from '../types/Program';

const PROGRAMS_KEY = ['programs'] as const;

export function usePrograms() {
  return useQuery({
    queryKey: [...PROGRAMS_KEY, 'list'],
    queryFn: () => programsApi.list(),
  });
}

export function useProgram(id: number | null) {
  return useQuery({
    queryKey: [...PROGRAMS_KEY, 'detail', id],
    queryFn: id != null ? () => programsApi.getById(id) : skipToken,
  });
}

export function useCreateProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateProgramRequest) => programsApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PROGRAMS_KEY });
    },
  });
}

export function useUpdateProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateProgramRequest }) => programsApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PROGRAMS_KEY });
    },
  });
}

export function useDeleteProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => programsApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PROGRAMS_KEY });
    },
  });
}

export function usePublishProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => programsApi.publish(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PROGRAMS_KEY });
    },
  });
}

export function useArchiveProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => programsApi.archive(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PROGRAMS_KEY });
    },
  });
}

export function useRestoreProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => programsApi.restore(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PROGRAMS_KEY });
    },
  });
}
