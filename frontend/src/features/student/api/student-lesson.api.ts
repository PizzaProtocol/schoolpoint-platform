import { apiClient, API_ENDPOINTS } from '../../../shared/api';
import type { StudentLessonActivities } from '../types/StudentActivity';

/**
 * Student API for published lesson content.
 *
 * The backend builds this payload exclusively from immutable ExerciseReference
 * snapshots (schema versions 1 and 2) — the live library exercise is not used.
 */
export const studentLessonApi = {
  getLessonActivities: async (
    topicId: number,
    lessonId: number,
  ): Promise<StudentLessonActivities> => {
    return apiClient.get<StudentLessonActivities>(
      API_ENDPOINTS.content.lessonStudentActivities(topicId, lessonId),
    );
  },
};
