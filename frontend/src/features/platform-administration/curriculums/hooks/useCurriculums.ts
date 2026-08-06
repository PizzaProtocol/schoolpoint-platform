import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { curriculumsApi } from '../api/curriculums.api';
import type { Curriculum, CreateCurriculumRequest, UpdateCurriculumRequest } from '../types/Curriculum';

const curriculumKeys = {
  all: ['curriculums'] as const,
  list: (subjectId: number) => ['program-grade-subjects', subjectId, 'curriculums'] as const,
  byProgram: (programId: number) => ['programs', programId, 'curriculums'] as const,
  detail: (id: number) => ['curriculums', 'detail', id] as const,
};

function invalidateCurriculumQueries(queryClient: ReturnType<typeof useQueryClient>, subjectId: number) {
  queryClient.invalidateQueries({ queryKey: curriculumKeys.all });
  queryClient.invalidateQueries({ queryKey: curriculumKeys.list(subjectId) });
}

export function useCurriculums(subjectId: number) {
  return useQuery({
    queryKey: curriculumKeys.list(subjectId),
    queryFn: () => curriculumsApi.listBySubject(subjectId),
  });
}

export function useCurriculumsByProgram(programId: number | null) {
  return useQuery({
    queryKey: curriculumKeys.byProgram(programId!),
    queryFn: () => curriculumsApi.listByProgram(programId!),
    enabled: programId !== null,
  });
}

export function useCurriculum(id: number | null) {
  return useQuery({
    queryKey: curriculumKeys.detail(id!),
    queryFn: () => curriculumsApi.getById(id!),
    enabled: id !== null,
  });
}

export function useCreateCurriculum(subjectId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateCurriculumRequest) => curriculumsApi.create(data),
    onSuccess: () => {
      invalidateCurriculumQueries(queryClient, subjectId);
    },
  });
}

export function useUpdateCurriculum(subjectId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateCurriculumRequest }) =>
      curriculumsApi.update(id, data),
    onSuccess: () => {
      invalidateCurriculumQueries(queryClient, subjectId);
    },
  });
}

export function useDeleteCurriculum(subjectId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => curriculumsApi.delete(id),
    onSuccess: () => {
      invalidateCurriculumQueries(queryClient, subjectId);
    },
  });
}

export function usePublishCurriculum(subjectId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => curriculumsApi.publish(id),
    onSuccess: () => {
      invalidateCurriculumQueries(queryClient, subjectId);
    },
  });
}

export function useArchiveCurriculum(subjectId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => curriculumsApi.archive(id),
    onSuccess: () => {
      invalidateCurriculumQueries(queryClient, subjectId);
    },
  });
}

export function useRestoreCurriculum(subjectId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => curriculumsApi.restore(id),
    onSuccess: () => {
      invalidateCurriculumQueries(queryClient, subjectId);
    },
  });
}

export type { Curriculum };
