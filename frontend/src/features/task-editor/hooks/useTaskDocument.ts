import { useQuery } from '@tanstack/react-query';
import { questionsApi } from '../../content-studio/questions/api/questions.api';

export const questionKeys = {
  all: ['questions'] as const,
  byActivity: (lessonId: number, activityId: number) =>
    [...questionKeys.all, 'activity', lessonId, activityId] as const,
};

export function useTaskDocument(lessonId: number, activityId: number) {
  return useQuery({
    queryKey: questionKeys.byActivity(lessonId, activityId),
    queryFn: () => questionsApi.listByActivity(lessonId, activityId),
  });
}
