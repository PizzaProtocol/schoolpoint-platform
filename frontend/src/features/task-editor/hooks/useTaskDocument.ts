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
    refetchOnMount: false,
    // Data stays fresh for the entire editor session.  A fresh fetch only
    // happens when the queryKey changes (lesson/activity navigation).
    staleTime: Infinity,
  });
}
