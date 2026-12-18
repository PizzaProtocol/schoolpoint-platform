import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StrictMode, createElement } from 'react';
import { renderHook, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useLessonAutosave, AUTOSAVE_DEBOUNCE_MS } from './useLessonAutosave';
import { useEditorStore } from '../model/editorStore';
import { ConflictError } from '../../../shared/api/errors/ConflictError';
import { ApiError } from '../../../shared/api/errors/ApiError';
import { lessonDocumentApi } from '../api/lessonDocumentApi';
import { lessonDocumentKeys } from '../api/lessonDocumentKeys';

vi.mock('../api/lessonDocumentApi', () => ({
  lessonDocumentApi: {
    saveDraft: vi.fn(),
    getDocument: vi.fn(),
  },
}));

const saveDraftMock = vi.mocked(lessonDocumentApi.saveDraft);
const getDocumentMock = vi.mocked(lessonDocumentApi.getDocument);

function createTestQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function createWrapper() {
  const client = createTestQueryClient();
  return function QueryWrapper({ children }: { children: React.ReactNode }) {
    return createElement(QueryClientProvider, { client }, children);
  };
}

/** Flush React work (zustand → effects) and pending microtasks. */
const flush = (): Promise<void> => act(async () => {
  await Promise.resolve();
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
});

afterEach(() => {
  vi.useRealTimers();
});

const draftResponse = (documentVersion: number) => ({
  lessonId: 1,
  publishedVersion: null,
  draft: { documentVersion, lockVersion: 0, schemaVersion: 1, content: { schemaVersion: 1, blocks: [] } },
});

describe('useLessonAutosave', () => {
  it('debounces user mutations into a single PUT', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(1));
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    expect(result.current.saveState).toBe('idle');
    // Simulate completed hydration (no draft yet) before the first edit.
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

    useEditorStore.getState().insertBlock('TEXT');
    await flush();

    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(saveDraftMock).toHaveBeenCalledTimes(1);
    expect(result.current.saveState).toBe('saved');
  });

  it('does not create a draft for an untouched empty document', async () => {
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS * 2);
    await flush();
    expect(saveDraftMock).not.toHaveBeenCalled();
    expect(result.current.saveState).toBe('idle');
  });

  it('stays armed after a React StrictMode mount → unmount → remount cycle', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(1));
    const strictClient = createTestQueryClient();
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), {
      wrapper: ({ children }) => createElement(QueryClientProvider, { client: strictClient }, createElement(StrictMode, null, children)),
    });
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(saveDraftMock).toHaveBeenCalledTimes(1);
    expect(result.current.saveState).toBe('saved');
  });

  it('creates the document on first edit with expectedDocumentVersion=null', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(1));
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    expect(result.current.saveState).toBe('idle');
    // Simulate completed hydration (no draft yet) before the first edit.
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

    // First edit with no server draft: PUT must carry expectedDocumentVersion null.
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(saveDraftMock).toHaveBeenCalledTimes(1);
    expect(saveDraftMock).toHaveBeenNthCalledWith(1, 1, 1, {
      expectedDocumentVersion: null,
      content: expect.objectContaining({
        schemaVersion: 1,
        blocks: [expect.objectContaining({ type: 'TEXT', version: 1 })],
      }),
    });
    expect(result.current.saveState).toBe('saved');
  });

  it('sends the last known server version as expectedDocumentVersion', async () => {
    saveDraftMock.mockResolvedValueOnce(draftResponse(5)).mockResolvedValueOnce(draftResponse(6));
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));
    act(() => result.current.setExpectedVersion(4, { topicId: 1, lessonId: 1, generation: 0 }));

    useEditorStore.getState().insertBlock('DIVIDER');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(saveDraftMock).toHaveBeenNthCalledWith(1, 1, 1, {
      expectedDocumentVersion: 4,
      content: expect.objectContaining({ schemaVersion: 1 }),
    });

    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(saveDraftMock).toHaveBeenNthCalledWith(2, 1, 1, {
      expectedDocumentVersion: 5,
      content: expect.objectContaining({ schemaVersion: 1 }),
    });
  });

  it('enters conflict state on 409 and resolves via keep-mine', async () => {
    saveDraftMock.mockRejectedValueOnce(new ConflictError('conflict'));
    saveDraftMock.mockResolvedValueOnce(draftResponse(2));
    getDocumentMock.mockResolvedValue(draftResponse(2));
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(result.current.conflict).not.toBeNull();
    expect(result.current.saveState).toBe('conflict');

    act(() => result.current.resolveKeepMine());
    // Keep Mine first fetches the fresh server version (async GET), then
    // re-arms the debounce: flush the GET, advance past the debounce, flush
    // the PUT.
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(result.current.saveState).toBe('saved');
    expect(saveDraftMock).toHaveBeenCalledTimes(2);
    // The retry must carry the version from the fresh GET (2), not the
    // stale pre-409 value — otherwise the 409 would repeat.
    expect(saveDraftMock).toHaveBeenLastCalledWith(1, 1, {
      expectedDocumentVersion: 2,
      content: expect.objectContaining({ schemaVersion: 1 }),
    });
    // Keep Mine never replaces the local content with the server draft.
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
  });

  it('keep-mine keeps the conflict open when the fresh version GET fails', async () => {
    saveDraftMock.mockRejectedValueOnce(new ConflictError('conflict'));
    getDocumentMock.mockResolvedValue(draftResponse(2));
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    // Simulate completed hydration (no draft yet) before the first edit.
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(result.current.saveState).toBe('conflict');

    // The recovery GET fails: no version sync happened, so no retry PUT may
    // go out and the conflict must stay open for an explicit retry.
    getDocumentMock.mockRejectedValueOnce(new Error('network down'));
    act(() => result.current.resolveKeepMine());
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(saveDraftMock).toHaveBeenCalledTimes(1);
    expect(result.current.saveState).toBe('conflict');
    expect(result.current.conflict).not.toBeNull();
  });

  it('reports retryable network errors', async () => {
    saveDraftMock.mockRejectedValue(new ApiError({ status: 0, code: 'NETWORK', message: 'network down', timestamp: new Date().toISOString() }));
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();
    await flush();

    expect(result.current.saveState).toBe('error');
    expect(result.current.lastError).toBe('network down');

    saveDraftMock.mockResolvedValueOnce(draftResponse(3));
    act(() => result.current.retrySave());
    vi.advanceTimersByTime(50);
    await flush();
    expect(result.current.saveState).toBe('saved');
  });

  it('does not schedule saves while disabled (read-only)', async () => {
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1, enabled: false }), { wrapper: createWrapper() });
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS * 2);
    await flush();
    expect(saveDraftMock).not.toHaveBeenCalled();
    expect(result.current.saveState).toBe('idle');
  });

  it('PUTs the updated document after deleteBlock (deleted block absent from payload)', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(1));
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

    useEditorStore.getState().insertBlock('TEXT');
    useEditorStore.getState().insertBlock('DIVIDER');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();
    expect(saveDraftMock).toHaveBeenCalledTimes(1);

    const textId = useEditorStore.getState().document.blocks.find((b) => b.type === 'TEXT')!.id;
    useEditorStore.getState().deleteBlock(textId);
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(saveDraftMock).toHaveBeenCalledTimes(2);
    expect(saveDraftMock).toHaveBeenNthCalledWith(2, 1, 1, {
      expectedDocumentVersion: 1,
      content: expect.objectContaining({
        schemaVersion: 1,
        blocks: [expect.objectContaining({ type: 'DIVIDER' })],
      }),
    });
  });

  it('tracks hasUnsavedChanges through edit → save → edit', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(1));
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));
    expect(result.current.hasUnsavedChanges).toBe(false);

    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    expect(result.current.hasUnsavedChanges).toBe(true);
    expect(result.current.saveState).toBe('unsaved');

    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();
    expect(result.current.hasUnsavedChanges).toBe(false);
    expect(result.current.saveState).toBe('saved');
    expect(result.current.lastSavedAt).not.toBeNull();
  });

  it('discardChanges cancels the pending save and marks the state clean', async () => {
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    expect(result.current.hasUnsavedChanges).toBe(true);

    act(() => result.current.discardChanges());
    expect(result.current.hasUnsavedChanges).toBe(false);
    expect(result.current.saveState).toBe('idle');

    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS * 2);
    await flush();
    expect(saveDraftMock).not.toHaveBeenCalled();
  });

  it('flush is a no-op when the document is already saved', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(1));
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();
    expect(saveDraftMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      await expect(result.current.flush()).resolves.toBe(true);
    });
    expect(saveDraftMock).toHaveBeenCalledTimes(1);
  });

  it('awaits the in-flight save and persists edits made during it', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(1));
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

    useEditorStore.getState().insertBlock('TEXT');
    await flush();

    let first!: Promise<boolean>;
    act(() => {
      first = result.current.flush();
    });
    // edit lands while the save is in flight
    useEditorStore.getState().insertBlock('DIVIDER');
    await flush();

    let second!: Promise<boolean>;
    act(() => {
      second = result.current.flush();
    });
    await expect(first).resolves.toBe(true);
    await expect(second).resolves.toBe(true);
    await flush();

    expect(saveDraftMock).toHaveBeenCalledTimes(2);
    expect(saveDraftMock).toHaveBeenNthCalledWith(2, 1, 1, {
      expectedDocumentVersion: 1,
      content: expect.objectContaining({
        blocks: [
          expect.objectContaining({ type: 'TEXT' }),
          expect.objectContaining({ type: 'DIVIDER' }),
        ],
      }),
    });
    expect(result.current.hasUnsavedChanges).toBe(false);
    expect(result.current.saveState).toBe('saved');
  });

  it('prevents browser unload while changes are unsaved, allows it after save', async () => {
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

    useEditorStore.getState().insertBlock('TEXT');
    await flush();

    const dirtyEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirtyEvent);
    expect(dirtyEvent.defaultPrevented).toBe(true);
    expect(result.current.hasUnsavedChanges).toBe(true);

    saveDraftMock.mockResolvedValue(draftResponse(1));
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    const cleanEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(cleanEvent);
    expect(cleanEvent.defaultPrevented).toBe(false);
  });

  it('fires a best-effort keepalive PUT on unload while dirty', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

    useEditorStore.getState().insertBlock('TEXT');
    await flush();

    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/v1/topics/1/lessons/1/document');
    expect(init).toMatchObject({ method: 'PUT', keepalive: true });
    const body = JSON.parse(init.body);
    expect(body.expectedDocumentVersion).toBeNull();
    expect(body.content).toBeDefined();
    vi.unstubAllGlobals();
  });

  it('flushes pending edits for an existing document on unmount', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(6));
    const { result, unmount } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    act(() => result.current.setExpectedVersion(5, { topicId: 1, lessonId: 1, generation: 0 }));

    useEditorStore.getState().insertBlock('TEXT');
    await flush();

    unmount();
    await flush();

    expect(saveDraftMock).toHaveBeenCalledTimes(1);
    expect(saveDraftMock).toHaveBeenCalledWith(1, 1, {
      expectedDocumentVersion: 5,
      content: expect.objectContaining({
        blocks: [expect.objectContaining({ type: 'TEXT' })],
      }),
    });
  });
});

describe('useLessonAutosave — lesson lifecycle isolation', () => {
  it('resets all state when lessonId changes (403 → 404)', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(1));
    let generation = 0;
    const { result, rerender } = renderHook(
      ({ topicId, lessonId, gen }) => useLessonAutosave({ topicId, lessonId, lifecycleGeneration: gen }),
      { wrapper: createWrapper(), initialProps: { topicId: 1, lessonId: 1, gen: 0 } },
    );
    // Simulate completed hydration for lesson 1 (no draft yet).
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

    // Simulate edits on lesson 1
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    expect(result.current.hasUnsavedChanges).toBe(true);
    expect(result.current.saveState).toBe('unsaved');

    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();
    expect(result.current.saveState).toBe('saved');

    // Navigate to lesson 2 (bump generation like LessonEditorPage does)
    generation += 1;
    act(() => rerender({ topicId: 1, lessonId: 2, gen: generation }));
    await flush();

    expect(result.current.saveState).toBe('idle');
    expect(result.current.hasUnsavedChanges).toBe(false);
    expect(result.current.lastError).toBeNull();
    expect(result.current.conflict).toBeNull();
    expect(result.current.lastSavedAt).toBeNull();
  });

  it('discards in-flight PUT result when lesson changes during save', async () => {
    // Create a deferred promise to control when the PUT resolves
    let resolvePut!: (value: { lessonId: number; publishedVersion: null; draft: { documentVersion: number; lockVersion: number; schemaVersion: number; content: { schemaVersion: number; blocks: unknown[] } } }) => void;
    saveDraftMock.mockImplementation(() => new Promise((resolve) => { resolvePut = resolve; }));

    let generation = 0;
    const { result, rerender } = renderHook(
      ({ topicId, lessonId, gen }) => useLessonAutosave({ topicId, lessonId, lifecycleGeneration: gen }),
      { wrapper: createWrapper(), initialProps: { topicId: 1, lessonId: 1, gen: 0 } },
    );
    // Simulate completed hydration for lesson 1 (no draft yet).
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

    // Edit on lesson 1 and trigger save
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    // Save is in flight — navigate to lesson 2 (bump generation)
    generation += 1;
    act(() => rerender({ topicId: 1, lessonId: 2, gen: generation }));
    await flush();

    // Resolve the PUT for lesson 1
    act(() => resolvePut(draftResponse(1)));
    await flush();

    // The result should be discarded — lesson 2 should be idle
    expect(result.current.saveState).toBe('idle');
    expect(result.current.hasUnsavedChanges).toBe(false);
  });

  it('setQueryData uses the correct lessonId (not stale closure)', async () => {
    const queryClient = createTestQueryClient();
    saveDraftMock.mockResolvedValue({ ...draftResponse(1), lessonId: 1 });

    const { result, rerender } = renderHook(
      ({ topicId, lessonId }) => useLessonAutosave({ topicId, lessonId }),
      {
        wrapper: ({ children }) => createElement(QueryClientProvider, { client: queryClient }, children),
        initialProps: { topicId: 1, lessonId: 1 },
      },
    );
    // Simulate completed hydration for lesson 1 (no draft yet).
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    // Cache should have lesson 1's data
    const cacheKey1 = lessonDocumentKeys.document(1, 1);
    expect(queryClient.getQueryData(cacheKey1)).toBeDefined();

    // Navigate to lesson 2
    saveDraftMock.mockResolvedValue({ ...draftResponse(2), lessonId: 2 });
    act(() => rerender({ topicId: 1, lessonId: 2 }));
    // Simulate completed hydration for lesson 2 (no draft yet).
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 2, generation: 0 }));
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    // Cache should have lesson 2's data, and lesson 1's data should still exist
    const cacheKey2 = lessonDocumentKeys.document(1, 2);
    expect(queryClient.getQueryData(cacheKey2)).toBeDefined();
    expect(queryClient.getQueryData(cacheKey1)).toBeDefined();
  });

  it('flush on unmount saves the correct lesson before state is reset', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(5));
    const { result, unmount } = renderHook(
      ({ topicId, lessonId }) => useLessonAutosave({ topicId, lessonId }),
      { wrapper: createWrapper(), initialProps: { topicId: 1, lessonId: 1 } },
    );

    act(() => result.current.setExpectedVersion(4, { topicId: 1, lessonId: 1, generation: 0 }));
    useEditorStore.getState().insertBlock('TEXT');
    await flush();

    unmount();
    await flush();

    expect(saveDraftMock).toHaveBeenCalledTimes(1);
    expect(saveDraftMock).toHaveBeenCalledWith(1, 1, {
      expectedDocumentVersion: 4,
      content: expect.objectContaining({ blocks: [expect.objectContaining({ type: 'TEXT' })] }),
    });
  });

  it('new lesson starts with clean expectedVersion (null)', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(1));
    const { result, rerender } = renderHook(
      ({ topicId, lessonId }) => useLessonAutosave({ topicId, lessonId }),
      { wrapper: createWrapper(), initialProps: { topicId: 1, lessonId: 1 } },
    );
    // Simulate completed hydration for lesson 1 (no draft yet).
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

    // Complete a save on lesson 1
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    // Navigate to lesson 2
    saveDraftMock.mockResolvedValue(draftResponse(1));
    act(() => rerender({ topicId: 1, lessonId: 2 }));
    await flush();
    // Simulate completed hydration for lesson 2 (no draft yet).
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 2, generation: 0 }));

    // Lesson 2's first save should carry expectedDocumentVersion=null
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(saveDraftMock).toHaveBeenLastCalledWith(1, 2, {
      expectedDocumentVersion: null,
      content: expect.objectContaining({ schemaVersion: 1 }),
    });
  });
});

describe('useLessonAutosave — runtime verification', () => {
  it('error preserves hasUnsavedChanges=true so user never loses data silently', async () => {
    saveDraftMock.mockRejectedValue(new ApiError({ status: 500, code: 'SERVER', message: 'server error', timestamp: new Date().toISOString() }));
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

    useEditorStore.getState().insertBlock('TEXT');
    await flush();

    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();
    await flush();

    expect(result.current.saveState).toBe('error');
    expect(result.current.hasUnsavedChanges).toBe(true);
    expect(result.current.lastError).toBe('server error');
  });

  it('rapid edits coalesce into a single PUT (debounce)', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(1));
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    useEditorStore.getState().insertBlock('DIVIDER');
    await flush();
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    useEditorStore.getState().insertBlock('DIVIDER');
    await flush();

    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(saveDraftMock).toHaveBeenCalledTimes(1);
    expect(result.current.saveState).toBe('saved');
  });

  it('consecutive save → mutation → save cycle works correctly', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(1)).mockResolvedValueOnce(draftResponse(2));
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();
    expect(result.current.saveState).toBe('saved');

    useEditorStore.getState().insertBlock('DIVIDER');
    await flush();
    expect(result.current.hasUnsavedChanges).toBe(true);
    expect(result.current.saveState).toBe('unsaved');

    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();
    expect(result.current.saveState).toBe('saved');
    expect(saveDraftMock).toHaveBeenCalledTimes(2);
  });

  it('initial load with setExpectedVersion shows saved state without any PUT', async () => {
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    expect(result.current.saveState).toBe('idle');

    act(() => result.current.setExpectedVersion(3, { topicId: 1, lessonId: 1, generation: 0 }));
    expect(result.current.saveState).toBe('saved');
    expect(result.current.hasUnsavedChanges).toBe(false);
    expect(saveDraftMock).not.toHaveBeenCalled();
  });

  it('conflict preserves hasUnsavedChanges=true', async () => {
    saveDraftMock.mockRejectedValueOnce(new ConflictError('conflict'));
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));
    getDocumentMock.mockResolvedValue(draftResponse(2));

    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(result.current.saveState).toBe('conflict');
    expect(result.current.hasUnsavedChanges).toBe(true);
    expect(result.current.conflict).not.toBeNull();
  });

  it('no PUT is sent when revision stays 0 (untouched document)', async () => {
    renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });

    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS * 3);
    await flush();

    expect(saveDraftMock).not.toHaveBeenCalled();
  });

  describe('flush() after autosave — stale revisionRef race condition', () => {
    it('flush() returns true after a debounce save already persisted the current revision', async () => {
      saveDraftMock.mockResolvedValue(draftResponse(1));
      const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

      // Edit → debounce timer scheduled
      useEditorStore.getState().insertBlock('TEXT');
      await flush();

      // Debounce fires and saves successfully
      vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
      await flush();
      expect(saveDraftMock).toHaveBeenCalledTimes(1);
      expect(result.current.saveState).toBe('saved');

      // Simulate the race: revisionRef may still be stale (the effect
      // that syncs it hasn't run yet).  flush() must still return true
      // because lastSavedRevisionRef was updated synchronously in runSave.
      const flushResult = await act(async () => result.current.flush());
      expect(flushResult).toBe(true);
      // No second PUT should be sent — the revision is already persisted.
      expect(saveDraftMock).toHaveBeenCalledTimes(1);
    });

    it('flush() returns false with lastError when in-flight autosave fails', async () => {
      // First save succeeds (creates the draft)
      saveDraftMock.mockResolvedValueOnce(draftResponse(1));
      const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

      useEditorStore.getState().insertBlock('TEXT');
      await flush();
      vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
      await flush();
      expect(result.current.saveState).toBe('saved');

      // Second edit → server is now down (all subsequent calls fail)
      saveDraftMock.mockRejectedValue(new ApiError({
        status: 500,
        code: 'SERVER',
        message: 'Internal Server Error',
        timestamp: new Date().toISOString(),
      }));
      useEditorStore.getState().insertBlock('DIVIDER');
      await flush();

      // The debounce timer fires and the PUT fails
      vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
      await flush();

      // After the failed autosave, lastError should be set.
      expect(result.current.lastError).toBe('Internal Server Error');
      expect(result.current.saveState).toBe('error');

      // flush() retries the save — it also fails — and returns false.
      const flushResult = await act(async () => result.current.flush());
      expect(flushResult).toBe(false);
      expect(result.current.lastError).toBe('Internal Server Error');
      expect(result.current.saveState).toBe('error');
    });

    it('flush() returns false with conflict state when save gets 409', async () => {
      saveDraftMock.mockResolvedValueOnce(draftResponse(1));
      const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

      useEditorStore.getState().insertBlock('TEXT');
      await flush();
      vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
      await flush();

      // Second edit → 409 conflict
      saveDraftMock.mockRejectedValue(new ConflictError('conflict'));
      getDocumentMock.mockResolvedValue(draftResponse(2));
      useEditorStore.getState().insertBlock('DIVIDER');
      await flush();
      vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
      await flush();

      expect(result.current.saveState).toBe('conflict');

      // flush() retries — gets 409 again — returns false
      const flushResult = await act(async () => result.current.flush());
      expect(flushResult).toBe(false);
      expect(result.current.saveState).toBe('conflict');
    });
  });

  describe('flush() Save & Exit comprehensive scenarios', () => {
    it('Test 1: flush() returns true immediately when idle (no changes)', async () => {
      const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
      expect(result.current.saveState).toBe('idle');
      // Simulate completed hydration (no draft yet).
      act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

      const flushResult = await act(async () => result.current.flush());
      expect(flushResult).toBe(true);
      // No PUT should be sent — nothing to save.
      expect(saveDraftMock).not.toHaveBeenCalled();
    });

    it('Test 2: flush() reuses in-flight PUT instead of sending a duplicate', async () => {
      // First edit triggers autosave
      saveDraftMock.mockResolvedValue(draftResponse(1));
      const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
      act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

      useEditorStore.getState().insertBlock('TEXT');
      await flush();
      vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
      await flush();
      expect(saveDraftMock).toHaveBeenCalledTimes(1);

      // Second edit → debounce timer fires → PUT in flight
      saveDraftMock.mockResolvedValueOnce(draftResponse(2));
      useEditorStore.getState().insertBlock('DIVIDER');
      await flush();
      vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
      await flush();

      // Now call flush() while the save may still be in-flight or just completed.
      // flush should NOT send a second PUT — it should reuse the in-flight or return true.
      const flushResult = await act(async () => result.current.flush());
      expect(flushResult).toBe(true);
      // Only 2 PUTs total (one per edit), not 3.
      expect(saveDraftMock).toHaveBeenCalledTimes(2);
    });

    it('Test 3: flush() returns true after a completed debounce save', async () => {
      saveDraftMock.mockResolvedValue(draftResponse(1));
      const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
      act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

      useEditorStore.getState().insertBlock('TEXT');
      await flush();
      vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
      await flush();
      expect(result.current.saveState).toBe('saved');

      // flush() after a completed save should return true without a new PUT.
      const flushResult = await act(async () => result.current.flush());
      expect(flushResult).toBe(true);
      expect(saveDraftMock).toHaveBeenCalledTimes(1);
    });

    it('Test 4: flush() returns false with error when PUT returns 400 validation error', async () => {
      saveDraftMock.mockResolvedValueOnce(draftResponse(1));
      const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
      act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

      useEditorStore.getState().insertBlock('TEXT');
      await flush();
      vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
      await flush();
      expect(result.current.saveState).toBe('saved');

      // Second edit → PUT fails with 400 validation error
      saveDraftMock.mockRejectedValue(new ApiError({
        status: 400,
        code: 'VALIDATION',
        message: 'Некорректный формат документа',
        timestamp: new Date().toISOString(),
      }));
      useEditorStore.getState().insertBlock('DIVIDER');
      await flush();
      vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
      await flush();

      expect(result.current.saveState).toBe('error');
      expect(result.current.lastError).toBe('Некорректный формат документа');

      // flush() retries — also fails — returns false with the error.
      const flushResult = await act(async () => result.current.flush());
      expect(flushResult).toBe(false);
      expect(result.current.lastError).toBe('Некорректный формат документа');
      expect(result.current.saveState).toBe('error');
    });

    it('Test 5: flush() returns false with conflict state on 409', async () => {
      saveDraftMock.mockResolvedValueOnce(draftResponse(1));
      const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
      act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

      useEditorStore.getState().insertBlock('TEXT');
      await flush();
      vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
      await flush();

      // Second edit → 409 conflict
      saveDraftMock.mockRejectedValue(new ConflictError('conflict'));
      getDocumentMock.mockResolvedValue(draftResponse(2));
      useEditorStore.getState().insertBlock('DIVIDER');
      await flush();
      vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
      await flush();

      expect(result.current.saveState).toBe('conflict');

      // flush() retries — gets 409 again — returns false
      const flushResult = await act(async () => result.current.flush());
      expect(flushResult).toBe(false);
      expect(result.current.saveState).toBe('conflict');
    });

    it('Test 6: flush() returns false with error on network failure', async () => {
      saveDraftMock.mockResolvedValueOnce(draftResponse(1));
      const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
      act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

      useEditorStore.getState().insertBlock('TEXT');
      await flush();
      vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
      await flush();
      expect(result.current.saveState).toBe('saved');

      // Second edit → network failure
      saveDraftMock.mockRejectedValue(new ApiError({
        status: 0,
        code: 'NETWORK',
        message: 'Не удалось сохранить изменения. Проверьте соединение.',
        timestamp: new Date().toISOString(),
      }));
      useEditorStore.getState().insertBlock('DIVIDER');
      await flush();
      vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
      await flush();

      expect(result.current.saveState).toBe('error');
      expect(result.current.lastError).toBe('Не удалось сохранить изменения. Проверьте соединение.');

      // flush() retries — also fails — returns false
      const flushResult = await act(async () => result.current.flush());
      expect(flushResult).toBe(false);
      expect(result.current.saveState).toBe('error');
    });

    it('Test 7: flush() handles revision changes during in-flight save', async () => {
      saveDraftMock.mockResolvedValueOnce(draftResponse(1));
      const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
      act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

      useEditorStore.getState().insertBlock('TEXT');
      await flush();
      // Trigger flush while save is in-flight (or just triggered)
      let firstFlush!: Promise<boolean>;
      act(() => {
        firstFlush = result.current.flush();
      });

      // Edit lands while the save is in-flight
      useEditorStore.getState().insertBlock('DIVIDER');
      await flush();

      // Second flush should trigger a follow-up save
      saveDraftMock.mockResolvedValueOnce(draftResponse(2));
      let secondFlush!: Promise<boolean>;
      act(() => {
        secondFlush = result.current.flush();
      });

      await expect(firstFlush).resolves.toBe(true);
      await expect(secondFlush).resolves.toBe(true);
      await flush();

      // Two PUTs: one for initial edit, one for the edit during in-flight
      expect(saveDraftMock).toHaveBeenCalledTimes(2);
      expect(result.current.hasUnsavedChanges).toBe(false);
      expect(result.current.saveState).toBe('saved');
    });

    it('Test 8: full Save & Exit success flow (edit → flush → proceed)', async () => {
      saveDraftMock.mockResolvedValue(draftResponse(1));
      const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
      act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

      // User edits
      useEditorStore.getState().insertBlock('TEXT');
      await flush();
      expect(result.current.hasUnsavedChanges).toBe(true);
      expect(result.current.saveState).toBe('unsaved');

      // User clicks "Save & Exit" → flush()
      const flushResult = await act(async () => result.current.flush());
      expect(flushResult).toBe(true);
      expect(result.current.saveState).toBe('saved');
      expect(result.current.hasUnsavedChanges).toBe(false);
      expect(result.current.lastSavedAt).not.toBeNull();

      // In the real flow, blocker.proceed() would be called here.
      // The autosave hook has done its job: document is persisted.
    });
  });
});

describe('useLessonAutosave — hydration / dirty-flag regression (PDF autosave-loop)', () => {
  it('hydration (setExpectedVersion) does not arm a spurious PUT for pre-hydration revisions', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(633));
    const { result } = renderHook(() => useLessonAutosave({ topicId: undefined as unknown as number, lessonId: 1 }), {
      wrapper: createWrapper(),
    });

    // Mount-time edits (e.g. CanvasViewport one-shots): revision 0 → 2.
    useEditorStore.getState().insertBlock('TEXT');
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    expect(useEditorStore.getState().revision).toBe(2);

    // Server draft arrived and was applied — baseline the revision.
    // (Covers the prod loop: lastSaved=0 + revision=2 → redundant PUT 633→634.)
    act(() => {
      result.current.setExpectedVersion(633, { topicId: undefined as unknown as number, lessonId: 1, generation: 0 });
    });
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS * 3);
    await flush();

    expect(saveDraftMock).not.toHaveBeenCalled();
    expect(result.current.saveState).toBe('saved');
  });

  it('a successful full save clears the store dirty flag', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(1));
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    expect(useEditorStore.getState().isDirty).toBe(true);

    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(saveDraftMock).toHaveBeenCalledTimes(1);
    expect(useEditorStore.getState().isDirty).toBe(false);
  });

  it('clears isDirty BEFORE publishing the save echo to the query cache', async () => {
    const client = createTestQueryClient();
    saveDraftMock.mockImplementation(async (_topicId, _lessonId, request) => ({
      lessonId: 1,
      publishedVersion: null,
      draft: {
        documentVersion: 1,
        lockVersion: 0,
        schemaVersion: 1,
        content: request.content,
      },
    }));

    const documentKey = lessonDocumentKeys.document(1, 1);
    let dirtyWhenEchoPublished: boolean | null = null;
    const unsub = client.getQueryCache().subscribe((event) => {
      if (
        'query' in event &&
        JSON.stringify(event.query.queryKey) === JSON.stringify(documentKey)
      ) {
        dirtyWhenEchoPublished = useEditorStore.getState().isDirty;
      }
    });

    try {
      const { result } = renderHook(
        () => useLessonAutosave({ topicId: 1, lessonId: 1 }),
        {
          wrapper: ({ children }) =>
            createElement(QueryClientProvider, { client }, children),
        },
      );
      act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

      useEditorStore.getState().insertBlock('TEXT');
      await flush();
      vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
      await flush();

      expect(saveDraftMock).toHaveBeenCalledTimes(1);
      // The echo lands in the query cache after markClean(); otherwise the
      // store-level dirty guard would reject the echo's passive apply.
      expect(dirtyWhenEchoPublished).toBe(false);
      expect(useEditorStore.getState().isDirty).toBe(false);
    } finally {
      unsub();
    }
  });

  it('a save with an asset-less shell keeps the dirty flag (shell never reaches the server)', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(1));
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));

    useEditorStore.getState().insertBlock('TEXT');
    useEditorStore.getState().insertBlock('IMAGE');
    await flush();

    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(saveDraftMock).toHaveBeenCalledTimes(1);
    // The IMAGE shell is omitted from the wire — only the TEXT block is sent.
    const sentContent = saveDraftMock.mock.calls[0]?.[2]?.content as { blocks?: unknown[] };
    expect(sentContent.blocks).toHaveLength(1);
    // …so the store must stay dirty: server-unknown bytes remain locally.
    expect(useEditorStore.getState().isDirty).toBe(true);
  });
});