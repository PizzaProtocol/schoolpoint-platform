import type { ExerciseFilters } from '../api/exercises.api';

export const exerciseKeys = {
  all: ['exercises'] as const,
  lists: () => [...exerciseKeys.all, 'list'] as const,
  list: (filters?: ExerciseFilters) => [...exerciseKeys.lists(), filters] as const,
  details: () => [...exerciseKeys.all, 'detail'] as const,
  detail: (id: number) => [...exerciseKeys.details(), id] as const,
  grades: (id: number) => [...exerciseKeys.detail(id), 'grades'] as const,
  topics: (id: number) => [...exerciseKeys.detail(id), 'topics'] as const,
  tags: (id: number) => [...exerciseKeys.detail(id), 'tags'] as const,
};
