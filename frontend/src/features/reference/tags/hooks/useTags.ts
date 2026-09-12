import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tagService } from '../api/tagService';
import { authStorageService } from '../../../../shared/services/auth';
import type { CreateTagRequest } from '../types/tag';

const TAGS_KEY = ['tags'] as const;

export function useTagsList() {
  return useQuery({
    queryKey: [...TAGS_KEY, 'list'],
    queryFn: () => tagService.list(),
    enabled: !!authStorageService.getAccessToken(),
  });
}

export function useCreateTag() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateTagRequest) => tagService.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TAGS_KEY });
    },
  });
}

export function useDeleteTag() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => tagService.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TAGS_KEY });
    },
  });
}
