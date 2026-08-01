import type { GradeLevelFilters } from '../types/gradeLevel';

export const gradeLevelQueryKeys = {
  all: ['grade-levels'] as const,
  lists: () => ['grade-levels', 'list'] as const,
  list: (filters: GradeLevelFilters) => ['grade-levels', 'list', filters] as const,
  detail: (id: number) => ['grade-levels', 'detail', id] as const,
  statistics: (id: number) => ['grade-levels', 'statistics', id] as const,
};
