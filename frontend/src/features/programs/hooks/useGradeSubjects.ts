import { useQuery, useMutation, useQueryClient, skipToken } from '@tanstack/react-query';
import { gradeSubjectsApi } from '../api/gradeSubjects.api';
import type { CreateGradeSubjectRequest } from '../types/GradeSubject';

export function useGradeSubjects(programId: number | null) {
  return useQuery({
    queryKey: ['grade-subjects', 'by-program', programId],
    queryFn: programId != null ? () => gradeSubjectsApi.listByProgram(programId) : skipToken,
  });
}

export function useGradeSubject(id: number | null) {
  return useQuery({
    queryKey: ['grade-subjects', 'detail', id],
    queryFn: id != null ? () => gradeSubjectsApi.getById(id) : skipToken,
  });
}

export function useCreateGradeSubject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateGradeSubjectRequest) => gradeSubjectsApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['grade-subjects'] });
    },
  });
}

export function useUpdateGradeSubject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: { title?: string; description?: string | null } }) =>
      gradeSubjectsApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['grade-subjects'] });
    },
  });
}

export function useGradeSubjectsWithCurriculum(programId: number | null) {
  return useQuery({
    queryKey: ['grade-subjects', 'with-curriculum', programId],
    queryFn: programId != null ? () => gradeSubjectsApi.listByProgramFull(programId) : skipToken,
  });
}

export function useDeleteGradeSubject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => gradeSubjectsApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['grade-subjects'] });
    },
  });
}
