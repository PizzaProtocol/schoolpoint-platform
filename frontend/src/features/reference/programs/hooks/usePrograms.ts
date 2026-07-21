import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { programsApi } from '../api/programsApi';
import type { ProgramFilters, CreateProgramRequest, UpdateProgramRequest } from '../types/program';

const PROGRAM_KEY = ['programs'] as const;

export function useProgramsList(filters: ProgramFilters) {
  return useQuery({
    queryKey: [...PROGRAM_KEY, 'list', filters],
    queryFn: () => programsApi.list(filters),
  });
}

export function useProgram(id: number | null) {
  return useQuery({
    queryKey: [...PROGRAM_KEY, 'detail', id],
    queryFn: () => programsApi.getById(id!),
    enabled: id !== null,
  });
}

export function useProgramsByCurriculum(curriculumId: number | null) {
  return useQuery({
    queryKey: [...PROGRAM_KEY, 'byCurriculum', curriculumId],
    queryFn: () => programsApi.getByCurriculum(curriculumId!),
    enabled: curriculumId !== null,
  });
}

export function useCreateProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateProgramRequest) => programsApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PROGRAM_KEY });
    },
  });
}

export function useUpdateProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateProgramRequest }) =>
      programsApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PROGRAM_KEY });
    },
  });
}

export function useDeleteProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => programsApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PROGRAM_KEY });
    },
  });
}
