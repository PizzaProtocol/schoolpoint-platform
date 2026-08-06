import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { subjectService } from '../api/subjectService';
import { authStorageService } from '../../../../shared/services/auth';
import type { SubjectFilters, CreateSubjectRequest, UpdateSubjectRequest } from '../types/subject';

export const SUBJECTS_KEY = ['subjects'] as const;
const LEARNING_AREAS_KEY = ['learning-areas'] as const;

export function useSubjectsList(filters: SubjectFilters) {
  return useQuery({
    queryKey: [...SUBJECTS_KEY, 'list', filters],
    queryFn: () => subjectService.list(filters),
    enabled: !!authStorageService.getAccessToken(),
  });
}

export function useSubjectTypes(enabled = false) {
  return useQuery({
    queryKey: [...SUBJECTS_KEY, 'types'],
    queryFn: subjectService.getTypes,
    staleTime: 10 * 60 * 1000,
    enabled,
  });
}

export function useSubjectDetails(id: number | null) {
  return useQuery({
    queryKey: [...SUBJECTS_KEY, 'details', id],
    queryFn: () => subjectService.getById(id!),
    enabled: id !== null,
  });
}

export function useCreateSubject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateSubjectRequest) => subjectService.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: SUBJECTS_KEY });
    },
  });
}

export function useUpdateSubject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateSubjectRequest }) => subjectService.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: SUBJECTS_KEY });
    },
  });
}

export function useActiveLearningAreas(enabled = false) {
  return useQuery({
    queryKey: [...LEARNING_AREAS_KEY, 'active'],
    queryFn: subjectService.getActiveLearningAreas,
    staleTime: 10 * 60 * 1000,
    enabled,
  });
}

export function useChangeSubjectActive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, active }: { id: number; active: boolean }) => subjectService.changeActive(id, active),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: SUBJECTS_KEY });
    },
  });
}

export function useDeleteSubject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => subjectService.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: SUBJECTS_KEY });
    },
  });
}
