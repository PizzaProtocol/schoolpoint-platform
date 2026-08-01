export const QUERY_KEYS = {
  gradeLevels: ['grade-levels'],
  classLetters: ['class-letters'],
  classTemplates: ['class-templates'],
  context: {
    context: ['context'] as const,
  },
} as const;

export const contextQueryKeys = QUERY_KEYS.context;
