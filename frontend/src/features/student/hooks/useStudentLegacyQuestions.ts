import { useQuery } from '@tanstack/react-query';
import { studentLegacyActivityApi } from '../api/student-legacy-activity.api';

export const studentLegacyKeys = {
  questions: (topicId: number | undefined, lessonId: number | undefined, activityId: number | undefined) =>
    ['student', 'legacy-questions', topicId, lessonId, activityId] as const,
};

/**
 * Loads published questions for a legacy Activity (without ExerciseReference).
 *
 * Only enabled for activities where snapshotBacked === false and exerciseId is present.
 */
export const useStudentLegacyQuestions = (
  topicId: number | undefined,
  lessonId: number | undefined,
  activityId: number | undefined,
  enabled: boolean = true,
) => {
  return useQuery({
    queryKey: studentLegacyKeys.questions(topicId, lessonId, activityId),
    queryFn: () => studentLegacyActivityApi.getLegacyQuestions(topicId!, lessonId!, activityId!),
    enabled: enabled && Number.isFinite(topicId) && Number.isFinite(lessonId) && Number.isFinite(activityId),
    retry: false,
  });
};
