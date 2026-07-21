import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { learningAreaService } from '../api/learningAreaService';
import { authStorageService } from '../../../../shared/services/auth';
import type { LearningAreaFilters, CreateLearningAreaRequest, UpdateLearningAreaRequest } from '../types/learningArea';

const LEARNING_AREAS_KEY = ['learning-areas'] as const;

export function useLearningAreasList(filters: LearningAreaFilters) {
  return useQuery({
    queryKey: [...LEARNING_AREAS_KEY, 'list', filters],
    queryFn: () => learningAreaService.list(filters),
    enabled: !!authStorageService.getAccessToken(),
  });
}

export function useLearningAreaDetails(id: number | null) {
  return useQuery({
    queryKey: [...LEARNING_AREAS_KEY, 'details', id],
    queryFn: () => learningAreaService.getById(id!),
    enabled: id !== null,
  });
}

export function useActiveLearningAreas() {
  return useQuery({
    queryKey: [...LEARNING_AREAS_KEY, 'active'],
    queryFn: learningAreaService.getActive,
    staleTime: 10 * 60 * 1000,
    enabled: !!authStorageService.getAccessToken(),
  });
}

export function useCreateLearningArea() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateLearningAreaRequest) => learningAreaService.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: LEARNING_AREAS_KEY });
    },
  });
}

export function useUpdateLearningArea() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateLearningAreaRequest }) => learningAreaService.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: LEARNING_AREAS_KEY });
    },
  });
}

export function usePatchLearningArea() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<UpdateLearningAreaRequest> }) => learningAreaService.patch(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: LEARNING_AREAS_KEY });
    },
  });
}

export function useDeleteLearningArea() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => learningAreaService.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: LEARNING_AREAS_KEY });
    },
  });
}
