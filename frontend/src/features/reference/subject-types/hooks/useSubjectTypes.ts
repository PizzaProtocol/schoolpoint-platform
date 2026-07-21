import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { subjectTypeService } from '../api/subjectTypeService';
import { authStorageService } from '../../../../shared/services/auth';
import type { SubjectTypeFilters, CreateSubjectTypeRequest, UpdateSubjectTypeRequest } from '../types/subjectType';

const TYPES_KEY = ['subject-types'] as const;

export function useSubjectTypesList(filters: SubjectTypeFilters) {
  return useQuery({
    queryKey: [...TYPES_KEY, 'list', filters],
    queryFn: () => subjectTypeService.list(filters),
    enabled: !!authStorageService.getAccessToken(),
  });
}

export function useSubjectTypeDetails(id: number | null) {
  return useQuery({
    queryKey: [...TYPES_KEY, 'details', id],
    queryFn: () => subjectTypeService.getById(id!),
    enabled: id !== null,
  });
}

export function useCreateSubjectType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateSubjectTypeRequest) => subjectTypeService.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TYPES_KEY });
    },
  });
}

export function useUpdateSubjectType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateSubjectTypeRequest }) => subjectTypeService.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TYPES_KEY });
    },
  });
}

export function useDeleteSubjectType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => subjectTypeService.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TYPES_KEY });
    },
  });
}
