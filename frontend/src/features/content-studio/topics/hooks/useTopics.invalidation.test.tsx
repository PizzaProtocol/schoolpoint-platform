import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useUpdateTopic } from './useTopics';
import { topicKeys } from './topicKeys';

const mocks = vi.hoisted(() => ({
  updateBySubject: vi.fn(),
}));

vi.mock('@/shared/context/academic/useAcademicContext', () => ({
  useAcademicContext: () => ({ programId: 1, gradeId: 2, subjectId: 3 }),
}));

vi.mock('@/shared/hooks/useProgramGradeSubjectId', () => ({
  useProgramGradeSubjectId: () => ({ data: 42 }),
}));

vi.mock('../api/topics.api', () => ({
  topicsApi: {
    updateBySubject: mocks.updateBySubject,
  },
}));

function createWrapper(queryClient: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe('useUpdateTopic cache invalidation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.updateBySubject.mockResolvedValue({ id: 5, title: 'Тема' });
  });

  it('invalidates topics, programs and dashboard after targetLessonsCount update', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    const ctx = { programId: 1, gradeId: 2, subjectId: 3 };

    const { result } = renderHook(() => useUpdateTopic(ctx), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.mutateAsync({
        id: 5,
        data: {
          title: 'Тема',
          sortOrder: 1,
          targetLessonsCount: 4,
        },
      });
    });

    expect(mocks.updateBySubject).toHaveBeenCalledWith(42, 5, {
      title: 'Тема',
      sortOrder: 1,
      targetLessonsCount: 4,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: topicKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['content', 'programs'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['content', 'program-grade-subjects'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['content', 'dashboard'] });
  });
});
