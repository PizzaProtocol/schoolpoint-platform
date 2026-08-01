import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { gradeLevelService } from '../api/gradeLevelService';
import { gradeLevelQueryKeys } from './queryKeys';
import { authStorageService } from '../../../../shared/services/auth';
import type {
  GradeLevelFilters,
  GradeLevelCreateRequest,
  GradeLevelUpdateRequest,
  GradeLevelDetailResponse,
} from '../types/gradeLevel';

export function useGradeLevelsList(filters: GradeLevelFilters) {
  return useQuery({
    queryKey: gradeLevelQueryKeys.list(filters),
    queryFn: ({ signal }) => gradeLevelService.list(filters, { signal }),
    enabled: !!authStorageService.getAccessToken(),
    placeholderData: (prev) => prev,
  });
}

export function useGradeLevel(id: number | null) {
  return useQuery({
    queryKey: gradeLevelQueryKeys.detail(id ?? 0),
    queryFn: () => {
      if (id === null) throw new Error('GradeLevel ID is required');
      return gradeLevelService.getById(id);
    },
    enabled: id !== null,
  });
}

export function useGradeLevelStatistics(id: number | null) {
  return useQuery({
    queryKey: gradeLevelQueryKeys.statistics(id ?? 0),
    queryFn: () => {
      if (id === null) throw new Error('GradeLevel ID is required');
      return gradeLevelService.getDetail(id);
    },
    enabled: id !== null,
  });
}

export function useCreateGradeLevel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: GradeLevelCreateRequest) => gradeLevelService.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: gradeLevelQueryKeys.lists() });
    },
  });
}

export function useUpdateGradeLevel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: GradeLevelUpdateRequest }) =>
      gradeLevelService.update(id, data),
    onSuccess: (data, { id }) => {
      queryClient.invalidateQueries({ queryKey: gradeLevelQueryKeys.lists() });
      queryClient.setQueryData(gradeLevelQueryKeys.detail(id), data);
    },
  });
}

export function useActivateGradeLevel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => gradeLevelService.activate(id),
    onSuccess: (data, id) => {
      queryClient.invalidateQueries({ queryKey: gradeLevelQueryKeys.lists() });
      queryClient.setQueryData(gradeLevelQueryKeys.detail(id), data);
      updateStatisticsIsActive(queryClient, id, true);
    },
  });
}

export function useDeactivateGradeLevel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => gradeLevelService.deactivate(id),
    onSuccess: (data, id) => {
      queryClient.invalidateQueries({ queryKey: gradeLevelQueryKeys.lists() });
      queryClient.setQueryData(gradeLevelQueryKeys.detail(id), data);
      updateStatisticsIsActive(queryClient, id, false);
    },
  });
}

function updateStatisticsIsActive(
  queryClient: ReturnType<typeof useQueryClient>,
  id: number,
  isActive: boolean,
) {
  queryClient.setQueryData<GradeLevelDetailResponse>(
    gradeLevelQueryKeys.statistics(id),
    (old) => {
      if (!old) return old;
      return { ...old, gradeLevel: { ...old.gradeLevel, isActive } };
    },
  );
}

export function useDeleteGradeLevel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => gradeLevelService.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: gradeLevelQueryKeys.lists() });
    },
  });
}

export function useGradeLevels(enabled = true) {
  return useQuery({
    queryKey: gradeLevelQueryKeys.all,
    queryFn: () => gradeLevelService.getAll(),
    staleTime: 10 * 60 * 1000,
    enabled,
  });
}
