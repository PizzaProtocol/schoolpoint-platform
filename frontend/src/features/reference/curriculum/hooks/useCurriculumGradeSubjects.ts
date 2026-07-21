import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { curriculumGradeSubjectApi } from '../api/curriculumGradeSubjectApi';
import type { AddSubjectRequest, UpdateSubjectRequest, ReorderItem } from '../types/curriculum';

export function useCurriculumGradeSubjects(curriculumGradeId: number | null) {
  return useQuery({
    queryKey: ['curriculum-grade-subjects', curriculumGradeId],
    queryFn: () => curriculumGradeSubjectApi.getByCurriculumGrade(curriculumGradeId!),
    enabled: curriculumGradeId !== null,
  });
}

export function useAddCurriculumSubject(curriculumGradeId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: AddSubjectRequest) => curriculumGradeSubjectApi.create(curriculumGradeId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['curriculum-grade-subjects', curriculumGradeId] });
    },
  });
}

export function useUpdateCurriculumSubject(curriculumGradeId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateSubjectRequest }) =>
      curriculumGradeSubjectApi.update(curriculumGradeId, id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['curriculum-grade-subjects', curriculumGradeId] });
    },
  });
}

export function useArchiveCurriculumSubject(curriculumGradeId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => curriculumGradeSubjectApi.archive(curriculumGradeId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['curriculum-grade-subjects', curriculumGradeId] });
    },
  });
}

export function useRestoreCurriculumSubject(curriculumGradeId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => curriculumGradeSubjectApi.restore(curriculumGradeId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['curriculum-grade-subjects', curriculumGradeId] });
    },
  });
}

export function useRemoveCurriculumSubject(curriculumGradeId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => curriculumGradeSubjectApi.remove(curriculumGradeId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['curriculum-grade-subjects', curriculumGradeId] });
    },
  });
}

export function useReorderCurriculumSubjects(curriculumGradeId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (items: ReorderItem[]) => curriculumGradeSubjectApi.reorder(curriculumGradeId, items),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['curriculum-grade-subjects', curriculumGradeId] });
    },
  });
}
