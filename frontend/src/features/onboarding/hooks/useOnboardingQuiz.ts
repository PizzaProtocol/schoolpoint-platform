import { useQuery } from '@tanstack/react-query';
import { onboardingApi } from '../api/onboarding-api';

export const useOnboardingQuiz = () => {
  return useQuery({
    queryKey: ['onboarding', 'quiz'],
    queryFn: () => onboardingApi.getQuiz(),
    retry: false,
  });
};
