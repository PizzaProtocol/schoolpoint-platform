import { useMutation } from '@tanstack/react-query';
import { onboardingApi } from '../api/onboarding-api';
import type { SubmitRequest } from '../types';

export const useSubmitOnboardingQuiz = () => {
  return useMutation({
    mutationFn: (data: SubmitRequest) => onboardingApi.submitQuiz(data),
  });
};
