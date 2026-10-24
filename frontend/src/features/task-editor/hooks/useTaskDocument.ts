import { useQuery } from '@tanstack/react-query';
import { questionsApi } from '../../content-studio/questions/api/questions.api';

export const questionKeys = {
  all: ['questions'] as const,
  byExercise: (exerciseId: number) =>
    [...questionKeys.all, 'exercise', exerciseId] as const,
};

export function useTaskDocument(exerciseId: number) {
  return useQuery({
    queryKey: questionKeys.byExercise(exerciseId),
    queryFn: () => questionsApi.listByExercise(exerciseId),
    // Never refetch in the background — the TaskEditor manages its own
    // state via autosave. Background refetches would trigger the hydration
    // useEffect and overwrite the user's live canvas with stale server data.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: 'always',
    // Data stays fresh for the entire editor session.  A fresh fetch only
    // happens when the queryKey changes (lesson/activity navigation).
    // refetchOnMount:'always' guarantees that after invalidation (e.g. new Question created)
    // the next mount (opening Activity Editor) gets fresh data even though staleTime is Infinity.
    staleTime: Infinity,
  });
}

/**
 * True when TaskEditor can hydrate this question onto the task canvas.
 * INTERACTIVE_PDF/IMAGE, MATCHING, ORDERING have `content == null` (never
 * serialized to the task document) and must not be treated as an empty
 * exercise — they are listed in ActivityQuestionsPanel instead.
 */
export function canHydrateInTaskEditor(question: {
  currentVersion?: {
    questionType?: string | null;
    content?: unknown;
    sentenceBuilderContent?: { tokens?: unknown[] } | null;
  } | null;
}): boolean {
  const v = question.currentVersion;
  if (!v) return false;
  if (v.questionType === 'SENTENCE_BUILDER') {
    return (v.sentenceBuilderContent?.tokens?.length ?? 0) > 0;
  }
  return v.content != null;
}

/**
 * Which question (if any) to hydrate into TaskEditor.
 * Explicit selection only — opening an activity never auto-opens questions[0].
 */
export function resolveHydrationQuestion<T extends { id?: string | null }>(
  allQuestions: readonly T[],
  selectedQuestionId: string | null,
): T | null {
  if (selectedQuestionId == null) return null;
  return allQuestions.find((q) => q.id === selectedQuestionId) ?? null;
}
