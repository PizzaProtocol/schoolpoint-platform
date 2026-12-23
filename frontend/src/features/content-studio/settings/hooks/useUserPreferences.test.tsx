import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useUpdateUserPreferences } from './useUserPreferences';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  update: vi.fn(),
}));

vi.mock('../api/userPreferences.api', () => ({
  userPreferencesApi: {
    get: mocks.get,
    update: mocks.update,
  },
}));

function createWrapper(queryClient: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe('useUpdateUserPreferences', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.update.mockResolvedValue({ defaultLessonsPerTopic: 8 });
  });

  it('invalidates programs, topics and dashboard queries after saving', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const { result } = renderHook(() => useUpdateUserPreferences(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.mutateAsync({ defaultLessonsPerTopic: 8 });
    });

    expect(mocks.update).toHaveBeenCalledWith({ defaultLessonsPerTopic: 8 });
    expect(queryClient.getQueryData(['users', 'me', 'preferences'])).toEqual({
      defaultLessonsPerTopic: 8,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['content', 'programs'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['content', 'program-grade-subjects'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['content', 'topics'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['content', 'dashboard'] });
  });
});
