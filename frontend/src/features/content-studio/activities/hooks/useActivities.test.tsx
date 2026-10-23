import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useUpdateActivity, usePatchActivity } from './useActivities';
import { activitiesApi } from '../api/activities.api';
import type { UpdateActivityRequest, ActivityPatchRequest } from '../types/Activity';

vi.mock('../api/activities.api', () => ({
  activitiesApi: {
    listByLesson: vi.fn(),
    getById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
    reorder: vi.fn(),
  },
}));

const api = activitiesApi as unknown as Record<string, ReturnType<typeof vi.fn>>;

const LESSON_ID = 10;
const ACTIVITY_ID = 7;

const baseUpdate: UpdateActivityRequest = {
  title: 'Title',
  activityType: 'TASK',
  difficulty: 'EASY',
  basePoints: 10,
  sortOrder: 1,
  exerciseId: 9,
};

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { Wrapper, queryClient };
}

function readinessInvalidations(spy: { mock: { calls: unknown[][] } }) {
  return spy.mock.calls.filter((call: unknown[]) => {
    const arg = call[0];
    return arg != null && typeof arg === 'object' && 'predicate' in arg;
  });
}

describe('useUpdateActivity / usePatchActivity — lesson readiness invalidation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('update with exerciseId invalidates the lesson readiness query', async () => {
    api.update.mockResolvedValue({});
    const { Wrapper, queryClient } = wrapper();
    const spy = vi.spyOn(queryClient, 'invalidateQueries');
    const data: UpdateActivityRequest = { ...baseUpdate, exerciseId: 9 };

    const { result } = renderHook(() => useUpdateActivity(LESSON_ID), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ id: ACTIVITY_ID, data });
    });

    expect(api.update).toHaveBeenCalledWith(LESSON_ID, ACTIVITY_ID, data);
    expect(readinessInvalidations(spy)).toHaveLength(1);
  });

  it('update with exerciseId: null invalidates readiness (PUT detach changes the count)', async () => {
    api.update.mockResolvedValue({});
    const { Wrapper, queryClient } = wrapper();
    const spy = vi.spyOn(queryClient, 'invalidateQueries');
    const data: UpdateActivityRequest = { ...baseUpdate, exerciseId: null };

    const { result } = renderHook(() => useUpdateActivity(LESSON_ID), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ id: ACTIVITY_ID, data });
    });

    expect(api.update).toHaveBeenCalledWith(LESSON_ID, ACTIVITY_ID, data);
    expect(readinessInvalidations(spy)).toHaveLength(1);
  });

  it('update always invalidates readiness — the contract guarantees exerciseId in every PUT payload', async () => {
    api.update.mockResolvedValue({});
    const { Wrapper, queryClient } = wrapper();
    const spy = vi.spyOn(queryClient, 'invalidateQueries');

    const { result } = renderHook(() => useUpdateActivity(LESSON_ID), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ id: ACTIVITY_ID, data: baseUpdate });
    });

    expect(readinessInvalidations(spy)).toHaveLength(1);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('patch containing exerciseId: null invalidates readiness (detach changes the count)', async () => {
    api.patch.mockResolvedValue({});
    const { Wrapper, queryClient } = wrapper();
    const spy = vi.spyOn(queryClient, 'invalidateQueries');
    const data: ActivityPatchRequest = { exerciseId: null };

    const { result } = renderHook(() => usePatchActivity(LESSON_ID), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ id: ACTIVITY_ID, data });
    });

    expect(api.patch).toHaveBeenCalledWith(LESSON_ID, ACTIVITY_ID, data);
    expect(readinessInvalidations(spy)).toHaveLength(1);
  });

  it('patch containing exerciseId: 9 invalidates readiness (attach changes the count)', async () => {
    api.patch.mockResolvedValue({});
    const { Wrapper, queryClient } = wrapper();
    const spy = vi.spyOn(queryClient, 'invalidateQueries');
    const data: ActivityPatchRequest = { exerciseId: 9 };

    const { result } = renderHook(() => usePatchActivity(LESSON_ID), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ id: ACTIVITY_ID, data });
    });

    expect(api.patch).toHaveBeenCalledWith(LESSON_ID, ACTIVITY_ID, data);
    expect(readinessInvalidations(spy)).toHaveLength(1);
  });

  it('patch without exerciseId does not invalidate readiness', async () => {
    api.patch.mockResolvedValue({});
    const { Wrapper, queryClient } = wrapper();
    const spy = vi.spyOn(queryClient, 'invalidateQueries');
    const data: ActivityPatchRequest = { title: 'Renamed' };

    const { result } = renderHook(() => usePatchActivity(LESSON_ID), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ id: ACTIVITY_ID, data });
    });

    expect(readinessInvalidations(spy)).toHaveLength(0);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
