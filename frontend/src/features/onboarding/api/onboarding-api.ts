import { apiClient } from '../../../shared/api';
import type { OnboardingQuestion, SubmitRequest, SubmitResponse } from '../types';

export const onboardingApi = {
  getQuiz: async (): Promise<OnboardingQuestion[]> => {
    return apiClient.get<OnboardingQuestion[]>('/api/v1/onboarding/quiz');
  },

  submitQuiz: async (data: SubmitRequest): Promise<SubmitResponse> => {
    return apiClient.post<SubmitResponse>('/api/v1/onboarding/quiz/submit', data);
  },
};
