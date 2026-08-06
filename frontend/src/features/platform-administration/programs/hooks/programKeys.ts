export const programKeys = {
  all: ['content', 'programs'] as const,
  lists: () => ['content', 'programs', 'list'] as const,
  detail: (id: number | null) => ['content', 'programs', 'detail', id] as const,
  grades: (programId: number) => ['content', 'programs', 'detail', programId, 'grades'] as const,
  subjects: (programId: number) => ['content', 'programs', 'detail', programId, 'subjects'] as const,
  structure: (programId: number) => ['content', 'programs', 'detail', programId, 'structure'] as const,
};
