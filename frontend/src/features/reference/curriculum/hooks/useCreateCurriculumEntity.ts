import { useMutation, useQueryClient } from '@tanstack/react-query';
import { curriculumEntityApi } from '../api/curriculumEntityApi';
import type { CreateCurriculumEntityRequest } from '../api/curriculumEntityApi';

export function useCreateCurriculumEntity() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateCurriculumEntityRequest) =>
      curriculumEntityApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['curricula'] });
      queryClient.invalidateQueries({ queryKey: ['programs'] });
    },
  });
}
