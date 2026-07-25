export const QUERY_KEYS = {
  gradeLevels: ['grade-levels'],
  classLetters: ['class-letters'],
  classTemplates: ['class-templates'],
  gradeSubjects: {
    all: ['grade-subjects'] as const,
    lists: () => ['grade-subjects', 'list'] as const,
    list: (filters: Record<string, unknown>) => ['grade-subjects', 'list', filters] as const,
    detail: (id: number) => ['grade-subjects', 'detail', id] as const,
    byProgram: (programId: number) => ['grade-subjects', 'by-program', programId] as const,
  },
  context: {
    context: ['context'] as const,
  },
} as const;

export const contextQueryKeys = QUERY_KEYS.context;
