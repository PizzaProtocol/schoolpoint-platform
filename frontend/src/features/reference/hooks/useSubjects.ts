import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { subjectService } from '../api/subjectService';
import type { CreateSubjectRequest, UpdateSubjectRequest } from '../types/subject';

const SUBJECTS_QUERY_KEY = ['subjects'] as const;
const SUBJECT_TYPES_QUERY_KEY = ['subject-types'] as const;

export function useSubjects(search?: string, page = 0, size = 20) {
  return useQuery({
    queryKey: [...SUBJECTS_QUERY_KEY, search, page, size],
    queryFn: () => subjectService.list(search, page, size),
  });
}

export function useSubject(id: number) {
  return useQuery({
    queryKey: [...SUBJECTS_QUERY_KEY, id],
    queryFn: () => subjectService.getById(id),
    enabled: !!id,
  });
}

export function useSubjectTypes() {
  return useQuery({
    queryKey: SUBJECT_TYPES_QUERY_KEY,
    queryFn: subjectService.listTypes,
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreateSubject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateSubjectRequest) => subjectService.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: SUBJECTS_QUERY_KEY });
    },
  });
}

export function useUpdateSubject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateSubjectRequest }) =>
      subjectService.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: SUBJECTS_QUERY_KEY });
    },
  });
}

export function useDeleteSubject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => subjectService.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: SUBJECTS_QUERY_KEY });
    },
  });
}
