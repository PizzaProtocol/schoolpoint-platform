import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../../../shared/api/query/queryKeys';
import { programsApi } from '../api/programs.api';
import type { AddSubjectRequest } from '../types/Program';

export function useProgramSubjects(programId: number | null) {
  return useQuery({
    queryKey: [...queryKeys.programs.detail(programId!), 'subjects'],
    queryFn: () => programsApi.getSubjects(programId!),
    enabled: programId != null,
  });
}

export function useAddProgramSubject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ programId, data }: { programId: number; data: AddSubjectRequest }) =>
      programsApi.addSubject(programId, data),
    onSuccess: (_, { programId }) => {
      queryClient.invalidateQueries({ queryKey: [...queryKeys.programs.detail(programId), 'subjects'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.programs.all });
    },
  });
}

export function useDeleteProgramSubject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ programId, subjectId }: { programId: number; subjectId: number }) =>
      programsApi.deleteSubject(programId, subjectId),
    onSuccess: (_, { programId }) => {
      queryClient.invalidateQueries({ queryKey: [...queryKeys.programs.detail(programId), 'subjects'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.programs.all });
    },
  });
}
