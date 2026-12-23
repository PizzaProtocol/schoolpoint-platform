import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { userPreferencesApi } from '../api/userPreferences.api';
import { queryKeys } from '../../../../shared/api/query/queryKeys';
import { LOOKUP_STALE_TIME } from '../../../../shared/api/queryTimes';
import { authStorageService } from '../../../../shared/services/auth';
import type {
  UpdateUserPreferencesRequest,
  UserPreferences,
} from '../types/userPreferences';

/**
 * Per-user learning preferences (currently defaultLessonsPerTopic).
 * Uses the dedicated /users/me/preferences contract, not /profile/preferences.
 */
export function useUserPreferences(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.users.preferences,
    queryFn: () => userPreferencesApi.get(),
    staleTime: LOOKUP_STALE_TIME,
    enabled: options?.enabled ?? !!authStorageService.getAccessToken(),
    retry: false,
  });
}

export function useUpdateUserPreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdateUserPreferencesRequest) => userPreferencesApi.update(data),
    onSuccess: (result: UserPreferences) => {
      queryClient.setQueryData(queryKeys.users.preferences, result);
      // Program aggregates (lessonsPlannedTotal) depend on the user's default.
      queryClient.invalidateQueries({ queryKey: ['content', 'programs'] });
      // Subject aggregates (ProgramGradeSubjectResponse) depend on the user's default.
      queryClient.invalidateQueries({ queryKey: ['content', 'program-grade-subjects'] });
      // Topic progress (effectiveTarget) also depends on the user's default.
      queryClient.invalidateQueries({ queryKey: ['content', 'topics'] });
      // Dashboard progress block (program + topic progress) depends on the default.
      queryClient.invalidateQueries({ queryKey: ['content', 'dashboard'] });
    },
  });
}
