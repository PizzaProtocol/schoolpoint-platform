import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  useArchiveLesson,
  useCreateLesson,
  useDeleteLesson,
  useMoveLesson,
  usePatchLesson,
  useReorderLessons,
  useRestoreLesson,
} from './useLessons';
import type { Lesson } from '../types/Lesson';

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
  move: vi.fn(),
  reorder: vi.fn(),
  archive: vi.fn(),
  restore: vi.fn(),
}));

vi.mock('../api/lessons.api', () => ({
  lessonsApi: {
    create: mocks.create,
    patch: mocks.patch,
    delete: mocks.delete,
    move: mocks.move,
    reorder: mocks.reorder,
    archive: mocks.archive,
    restore: mocks.restore,
    listByTopic: vi.fn(),
    getById: vi.fn(),
    drafts: vi.fn(),
  },
}));

function createWrapper(queryClient: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

const lessonFixture = { id: 7, topicId: 3 } as Lesson;

describe('lesson mutation cache invalidation', () => {
  let queryClient: QueryClient;
  let invalidateSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    mocks.create.mockResolvedValue(lessonFixture);
    mocks.patch.mockResolvedValue(lessonFixture);
    mocks.delete.mockResolvedValue(undefined);
    mocks.move.mockResolvedValue(lessonFixture);
    mocks.reorder.mockResolvedValue(undefined);
    mocks.archive.mockResolvedValue(lessonFixture);
    mocks.restore.mockResolvedValue(lessonFixture);
  });

  const expectAggregateInvalidation = () => {
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['content', 'programs'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['content', 'program-grade-subjects'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['content', 'dashboard'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['content', 'topics'] });
  };

  it('invalidates aggregates after creating a lesson', async () => {
    const { result } = renderHook(() => useCreateLesson(3), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.mutateAsync();
    });

    expectAggregateInvalidation();
  });

  it('invalidates aggregates after editing a lesson', async () => {
    const { result } = renderHook(() => usePatchLesson(3, 7), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.mutateAsync({ title: 'Новое название' });
    });

    expectAggregateInvalidation();
  });

  it('invalidates aggregates after deleting a lesson', async () => {
    const { result } = renderHook(() => useDeleteLesson(3), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.mutateAsync(7);
    });

    expectAggregateInvalidation();
  });

  it('invalidates aggregates after moving a lesson', async () => {
    const { result } = renderHook(() => useMoveLesson(3, 4), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.mutateAsync(7);
    });

    expectAggregateInvalidation();
  });

  it('invalidates aggregates after reordering lessons', async () => {
    const { result } = renderHook(() => useReorderLessons(3), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.mutateAsync({ ids: [7] });
    });

    expectAggregateInvalidation();
  });

  it('invalidates lesson list and aggregates after archiving a lesson', async () => {
    const { result } = renderHook(() => useArchiveLesson(3), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.mutateAsync(7);
    });

    expect(mocks.archive).toHaveBeenCalledWith(3, 7);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['content', 'lessons', 'by-topic', 3, undefined] });
    expectAggregateInvalidation();
  });

  it('invalidates lesson list and aggregates after restoring a lesson', async () => {
    const { result } = renderHook(() => useRestoreLesson(3), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.mutateAsync(7);
    });

    expect(mocks.restore).toHaveBeenCalledWith(3, 7);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['content', 'lessons', 'by-topic', 3, undefined] });
    expectAggregateInvalidation();
  });
});
