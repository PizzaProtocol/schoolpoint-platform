import { axiosClient } from '../../../shared/api';
import type { OnboardingQuestion, SubmitRequest, SubmitResponse } from '../types';

export const onboardingApi = {
  getQuiz: async (): Promise<OnboardingQuestion[]> => {
    const response = await axiosClient.get<OnboardingQuestion[]>('/api/v1/onboarding/quiz');
    return response.data;
  },

  submitQuiz: async (data: SubmitRequest): Promise<SubmitResponse> => {
    const response = await axiosClient.post<SubmitResponse>('/api/v1/onboarding/quiz/submit', data);
    return response.data;
  },
};
