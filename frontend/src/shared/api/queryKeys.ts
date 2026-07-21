export const QUERY_KEYS = {
  gradeLevels: ['grade-levels'],
  classLetters: ['class-letters'],
  classTemplates: ['class-templates'],
  curriculum: {
    all: ['curriculum'] as const,
    lists: () => ['curriculum', 'list'] as const,
    list: (filters: Record<string, unknown>) => ['curriculum', 'list', filters] as const,
    detail: (id: number) => ['curriculum', 'detail', id] as const,
  },
} as const;
