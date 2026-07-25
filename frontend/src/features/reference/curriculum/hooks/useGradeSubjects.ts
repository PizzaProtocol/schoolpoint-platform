import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { gradeSubjectApi } from '../api/gradeSubjectApi';
import { QUERY_KEYS } from '../../../../shared/api/queryKeys';
import type {
  GradeSubjectResponse,
  GradeSubjectCreateRequest,
  GradeSubjectUpdateRequest,
  GradeSubjectFilters,
} from '../types/curriculum';

export function useGradeSubjectsList(filters: GradeSubjectFilters) {
  return useQuery({
    queryKey: QUERY_KEYS.gradeSubjects.list(filters as unknown as Record<string, unknown>),
    queryFn: () => gradeSubjectApi.list(filters),
  });
}

export function useGradeSubjectsByProgram(programId: number | null) {
  return useQuery({
    queryKey: QUERY_KEYS.gradeSubjects.byProgram(programId!),
    queryFn: () => gradeSubjectApi.getByProgram(programId!),
    enabled: programId !== null,
  });
}

export function useGradeSubjectDetail(id: number | null) {
  return useQuery({
    queryKey: QUERY_KEYS.gradeSubjects.detail(id!),
    queryFn: () => gradeSubjectApi.getById(id!),
    enabled: id !== null,
  });
}

export function useCreateGradeSubject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: GradeSubjectCreateRequest) => gradeSubjectApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.gradeSubjects.lists() });
    },
  });
}

export function useUpdateGradeSubject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: GradeSubjectUpdateRequest }) =>
      gradeSubjectApi.update(id, data),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.gradeSubjects.detail(data.id) });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.gradeSubjects.lists() });
    },
  });
}

export function useDeleteGradeSubject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => gradeSubjectApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.gradeSubjects.lists() });
    },
  });
}
