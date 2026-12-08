import { apiClient, API_ENDPOINTS } from '../../../shared/api';
import type { StudentLegacyActivityQuestionsResponse, StudentLegacyQuestionResponse } from '../types/StudentLegacyActivity';

/**
 * Student API for legacy Activities (without ExerciseReference).
 *
 * Loads published questions from the live Exercise/Question tables.
 * Each question includes questionVersionId for the Legacy Submit API.
 */
export const studentLegacyActivityApi = {
  getLegacyQuestions: async (
    topicId: number,
    lessonId: number,
    activityId: number,
  ): Promise<StudentLegacyActivityQuestionsResponse> => {
    return apiClient.get<StudentLegacyActivityQuestionsResponse>(
      API_ENDPOINTS.content.legacyActivityQuestions(topicId, lessonId, activityId),
    );
  },
};
