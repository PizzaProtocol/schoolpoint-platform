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
  context: {
    tenants: ['tenants'] as const,
    schools: (tenantId?: number | string) => ['tenants', tenantId, 'schools'] as const,
  },
} as const;

export const contextQueryKeys = QUERY_KEYS.context;
