import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { curriculumApi } from '../api/curriculumApi';
import { QUERY_KEYS } from '../../../../shared/api/queryKeys';
import type {
  CurriculumEntry,
  CreateCurriculumRequest,
  UpdateCurriculumRequest,
  CurriculumFilters,
} from '../types/curriculum';

export function useCurriculumList(filters: CurriculumFilters) {
  return useQuery({
    queryKey: QUERY_KEYS.curriculum.list(filters as unknown as Record<string, unknown>),
    queryFn: () => curriculumApi.list(filters),
  });
}

export function useCurriculumDetail(id: number | null) {
  return useQuery({
    queryKey: QUERY_KEYS.curriculum.detail(id!),
    queryFn: () => curriculumApi.getById(id!),
    enabled: id !== null,
  });
}

export function useCreateCurriculum() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateCurriculumRequest) => curriculumApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.curriculum.lists() });
    },
  });
}

export function useUpdateCurriculum() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateCurriculumRequest }) =>
      curriculumApi.update(id, data),
    onSuccess: (_data, { id }) => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.curriculum.detail(id) });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.curriculum.lists() });
    },
  });
}

export function usePublishCurriculum() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => curriculumApi.publish(id),
    onMutate: async (id: number) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.curriculum.lists() });
      const previousLists = queryClient.getQueriesData<{ content: CurriculumEntry[] }>({
        queryKey: QUERY_KEYS.curriculum.lists(),
      });
      queryClient.setQueriesData<{ content: CurriculumEntry[] }>(
        { queryKey: QUERY_KEYS.curriculum.lists() },
        (old) => {
          if (!old) return old;
          return {
            ...old,
            content: old.content.map((entry) =>
              entry.id === id ? { ...entry, active: true } : entry,
            ),
          };
        },
      );
      return { previousLists };
    },
    onError: (_err, _id, context) => {
      if (context?.previousLists) {
        for (const [key, data] of context.previousLists) {
          queryClient.setQueryData(key, data);
        }
      }
    },
    onSettled: (_data, _err, id) => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.curriculum.detail(id) });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.curriculum.lists() });
    },
  });
}

export function useArchiveCurriculum() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => curriculumApi.archive(id),
    onMutate: async (id: number) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.curriculum.lists() });
      const previousLists = queryClient.getQueriesData<{ content: CurriculumEntry[] }>({
        queryKey: QUERY_KEYS.curriculum.lists(),
      });
      queryClient.setQueriesData<{ content: CurriculumEntry[] }>(
        { queryKey: QUERY_KEYS.curriculum.lists() },
        (old) => {
          if (!old) return old;
          return {
            ...old,
            content: old.content.map((entry) =>
              entry.id === id ? { ...entry, active: false } : entry,
            ),
          };
        },
      );
      return { previousLists };
    },
    onError: (_err, _id, context) => {
      if (context?.previousLists) {
        for (const [key, data] of context.previousLists) {
          queryClient.setQueryData(key, data);
        }
      }
    },
    onSettled: (_data, _err, id) => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.curriculum.detail(id) });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.curriculum.lists() });
    },
  });
}

export function useRestoreCurriculum() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => curriculumApi.restore(id),
    onMutate: async (id: number) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.curriculum.lists() });
      const previousLists = queryClient.getQueriesData<{ content: CurriculumEntry[] }>({
        queryKey: QUERY_KEYS.curriculum.lists(),
      });
      queryClient.setQueriesData<{ content: CurriculumEntry[] }>(
        { queryKey: QUERY_KEYS.curriculum.lists() },
        (old) => {
          if (!old) return old;
          return {
            ...old,
            content: old.content.map((entry) =>
              entry.id === id ? { ...entry, active: true } : entry,
            ),
          };
        },
      );
      return { previousLists };
    },
    onError: (_err, _id, context) => {
      if (context?.previousLists) {
        for (const [key, data] of context.previousLists) {
          queryClient.setQueryData(key, data);
        }
      }
    },
    onSettled: (_data, _err, id) => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.curriculum.detail(id) });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.curriculum.lists() });
    },
  });
}
