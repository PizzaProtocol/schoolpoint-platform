import type { ExerciseFilters } from '../api/exercises.api';

export const exerciseKeys = {
  all: ['exercises'] as const,
  lists: () => [...exerciseKeys.all, 'list'] as const,
  // Page/size are part of the key: the fetcher sends them to the backend,
  // so two queries with identical filters but different pagination must not
  // share a cache entry (otherwise a stale page can hide library items).
  list: (filters?: ExerciseFilters, page?: number, size?: number) =>
    [...exerciseKeys.lists(), filters, page, size] as const,
  details: () => [...exerciseKeys.all, 'detail'] as const,
  detail: (id: number) => [...exerciseKeys.details(), id] as const,
  grades: (id: number) => [...exerciseKeys.detail(id), 'grades'] as const,
  topics: (id: number) => [...exerciseKeys.detail(id), 'topics'] as const,
  tags: (id: number) => [...exerciseKeys.detail(id), 'tags'] as const,
};
