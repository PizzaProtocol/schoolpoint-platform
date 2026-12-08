import { useQuery } from '@tanstack/react-query';
import { studentLessonApi } from '../api/student-lesson.api';

export const studentLessonKeys = {
  activities: (topicId: number | undefined, lessonId: number | undefined) =>
    ['student', 'lesson-activities', topicId, lessonId] as const,
};

/**
 * Loads the student-facing content of a published lesson
 * (activities + snapshot-derived questions, V1/V2).
 */
export const useStudentLessonActivities = (
  topicId: number | undefined,
  lessonId: number | undefined,
) => {
  return useQuery({
    queryKey: studentLessonKeys.activities(topicId, lessonId),
    queryFn: () => studentLessonApi.getLessonActivities(topicId!, lessonId!),
    enabled: Number.isFinite(topicId) && Number.isFinite(lessonId),
    retry: false,
  });
};
