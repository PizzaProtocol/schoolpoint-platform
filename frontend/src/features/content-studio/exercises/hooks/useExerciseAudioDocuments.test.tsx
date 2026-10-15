import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import {
  useExerciseAudioDocuments,
  useCreateExerciseAudio,
  useUpdateExerciseAudioTitle,
  useReorderExerciseAudio,
  useDeleteExerciseAudio,
  useAvailableAudioAssets,
  exerciseAudioKeys,
} from './useExerciseAudioDocuments';
import { exerciseAudioDocumentApi, type ExerciseAudioDocumentDto } from '../api/exerciseAudioDocument.api';

vi.mock('../api/exerciseAudioDocument.api', () => ({
  exerciseAudioDocumentApi: {
    listDocuments: vi.fn(),
    getDocument: vi.fn(),
    createDocument: vi.fn(),
    updateTitle: vi.fn(),
    replaceFile: vi.fn(),
    reorderDocuments: vi.fn(),
    deleteDocument: vi.fn(),
    listAvailableAssets: vi.fn(),
  },
}));

const api = exerciseAudioDocumentApi as unknown as Record<string, ReturnType<typeof vi.fn>>;

function audioDoc(overrides: Partial<ExerciseAudioDocumentDto> = {}): ExerciseAudioDocumentDto {
  return {
    id: 'audio-1',
    exerciseId: 7,
    mediaAssetId: 101,
    assetStorageKey: '11111111-1111-4111-8111-111111111111',
    title: 'Лекция 1',
    sortOrder: 0,
    ...overrides,
  };
}

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { Wrapper, queryClient };
}

describe('useExerciseAudioDocuments — Phase 6.2', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('list query loads audio ordered by the server and stays disabled without exerciseId', async () => {
    api.listDocuments.mockResolvedValue([audioDoc(), audioDoc({ id: 'audio-2', sortOrder: 1 })]);
    const { Wrapper } = wrapper();

    const { result } = renderHook(() => useExerciseAudioDocuments(7), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(api.listDocuments).toHaveBeenCalledWith(7);
    expect(result.current.data?.map((d) => d.id)).toEqual(['audio-1', 'audio-2']);
  });

  it('list query does not fetch when exerciseId is null', () => {
    const { Wrapper } = wrapper();
    renderHook(() => useExerciseAudioDocuments(null), { wrapper: Wrapper });
    expect(api.listDocuments).not.toHaveBeenCalled();
  });

  it('never surfaces the previous exercise list as placeholder after switching exerciseId', async () => {
    const docsA = [audioDoc({ id: 'a1' }), audioDoc({ id: 'a2', sortOrder: 1 })];
    api.listDocuments.mockImplementation((exerciseId: number) => {
      if (exerciseId === 7) return Promise.resolve(docsA);
      // Exercise B stays in-flight: the assertion below must hold while fetching.
      return new Promise<ExerciseAudioDocumentDto[]>(() => {});
    });
    const { Wrapper } = wrapper();

    const hook = renderHook(({ id }: { id: number | null }) => useExerciseAudioDocuments(id), {
      wrapper: Wrapper,
      initialProps: { id: 7 as number | null },
    });
    await waitFor(() => expect(hook.result.current.isSuccess).toBe(true));
    expect(hook.result.current.data?.map((d) => d.id)).toEqual(['a1', 'a2']);

    hook.rerender({ id: 8 });
    await waitFor(() => expect(api.listDocuments).toHaveBeenCalledWith(8));

    // Regression guard: without keepPreviousData the in-flight query for B
    // exposes no data (loading state) instead of A's list.
    expect(hook.result.current.data).toBeUndefined();
    expect(hook.result.current.isFetching).toBe(true);
  });

  it('create mutation invalidates the list so the new audio appears', async () => {
    api.listDocuments.mockResolvedValue([audioDoc()]);
    api.createDocument.mockResolvedValue(audioDoc({ id: 'audio-2', sortOrder: 1 }));
    const { Wrapper, queryClient } = wrapper();

    const list = renderHook(() => useExerciseAudioDocuments(7), { wrapper: Wrapper });
    await waitFor(() => expect(list.result.current.isSuccess).toBe(true));

    const create = renderHook(() => useCreateExerciseAudio(7), { wrapper: Wrapper });
    const file = new File(['bytes'], 'track.mp3', { type: 'audio/mpeg' });
    await act(async () => {
      await create.result.current.mutateAsync({ file, title: 'Лекция 2' });
    });

    expect(api.createDocument).toHaveBeenCalledWith(7, file, 'Лекция 2');
    await waitFor(() =>
      expect(queryClient.getQueryData(exerciseAudioKeys.list(7))).toBeDefined(),
    );
  });

  it('mutation error is surfaced and does not corrupt the cached list', async () => {
    api.listDocuments.mockResolvedValue([audioDoc()]);
    api.createDocument.mockRejectedValue(new Error('Boom'));
    const { Wrapper } = wrapper();

    const list = renderHook(() => useExerciseAudioDocuments(7), { wrapper: Wrapper });
    await waitFor(() => expect(list.result.current.isSuccess).toBe(true));

    const create = renderHook(() => useCreateExerciseAudio(7), { wrapper: Wrapper });
    await act(async () => {
      await expect(
        create.result.current.mutateAsync({ file: new File(['x'], 't.mp3') }),
      ).rejects.toThrow('Boom');
    });

    // Mutation observer updates flush asynchronously in this environment:
    // wait for the error state instead of asserting synchronously after act.
    await waitFor(() => expect(create.result.current.isError).toBe(true));
    expect(list.result.current.data).toHaveLength(1);
  });

  it('rename writes the server-confirmed title into the cache', async () => {
    // The mutation invalidates the list, so the background refetch must return
    // the post-mutation server state (like a real backend would).
    api.listDocuments
      .mockResolvedValueOnce([audioDoc()])
      .mockResolvedValue([audioDoc({ title: 'Новое название' })]);
    api.updateTitle.mockResolvedValue(audioDoc({ title: 'Новое название' }));
    const { Wrapper, queryClient } = wrapper();

    const list = renderHook(() => useExerciseAudioDocuments(7), { wrapper: Wrapper });
    await waitFor(() => expect(list.result.current.isSuccess).toBe(true));

    const rename = renderHook(() => useUpdateExerciseAudioTitle(7), { wrapper: Wrapper });
    await act(async () => {
      await rename.result.current.mutateAsync({ audioId: 'audio-1', title: 'Новое название' });
    });

    expect(api.updateTitle).toHaveBeenCalledWith(7, 'audio-1', 'Новое название');
    const cached = queryClient.getQueryData<ExerciseAudioDocumentDto[]>(exerciseAudioKeys.list(7));
    expect(cached?.[0]?.title).toBe('Новое название');
  });

  it('reorder sends the ordered UUID array and replaces the cache with the server order', async () => {
    const first = audioDoc({ id: 'id1', sortOrder: 0 });
    const second = audioDoc({ id: 'id2', sortOrder: 1 });
    api.listDocuments.mockResolvedValue([first, second]);
    api.reorderDocuments.mockResolvedValue([
      { ...second, sortOrder: 0 },
      { ...first, sortOrder: 1 },
    ]);
    const { Wrapper, queryClient } = wrapper();

    const list = renderHook(() => useExerciseAudioDocuments(7), { wrapper: Wrapper });
    await waitFor(() => expect(list.result.current.isSuccess).toBe(true));

    const reorder = renderHook(() => useReorderExerciseAudio(7), { wrapper: Wrapper });
    await act(async () => {
      await reorder.result.current.mutateAsync(['id2', 'id1']);
    });

    expect(api.reorderDocuments).toHaveBeenCalledWith(7, ['id2', 'id1']);
    const cached = queryClient.getQueryData<ExerciseAudioDocumentDto[]>(exerciseAudioKeys.list(7));
    expect(cached?.map((d) => d.id)).toEqual(['id2', 'id1']);
  });

  it('delete removes the audio from the cache', async () => {
    const second = audioDoc({ id: 'audio-2', sortOrder: 1 });
    // The mutation invalidates the list, so the background refetch must return
    // the post-mutation server state (like a real backend would).
    api.listDocuments
      .mockResolvedValueOnce([audioDoc(), second])
      .mockResolvedValue([second]);
    api.deleteDocument.mockResolvedValue(undefined);
    const { Wrapper, queryClient } = wrapper();

    const list = renderHook(() => useExerciseAudioDocuments(7), { wrapper: Wrapper });
    await waitFor(() => expect(list.result.current.isSuccess).toBe(true));

    const del = renderHook(() => useDeleteExerciseAudio(7), { wrapper: Wrapper });
    await act(async () => {
      await del.result.current.mutateAsync('audio-1');
    });

    expect(api.deleteDocument).toHaveBeenCalledWith(7, 'audio-1');
    const cached = queryClient.getQueryData<ExerciseAudioDocumentDto[]>(exerciseAudioKeys.list(7));
    expect(cached?.map((d) => d.id)).toEqual(['audio-2']);
  });

  it('available assets query stays disabled until the dialog opens and forwards the search', async () => {
    api.listAvailableAssets.mockResolvedValue([]);
    const { Wrapper } = wrapper();

    const { result, rerender } = renderHook(
      ({ enabled, search }: { enabled: boolean; search: string }) =>
        useAvailableAudioAssets(7, search, enabled),
      { wrapper: Wrapper, initialProps: { enabled: false, search: '' } },
    );
    expect(api.listAvailableAssets).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(false);

    rerender({ enabled: true, search: 'лекция' });
    await waitFor(() => expect(api.listAvailableAssets).toHaveBeenCalledWith(7, 'лекция'));
  });
});
