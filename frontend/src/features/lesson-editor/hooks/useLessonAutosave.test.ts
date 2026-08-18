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
    const { result } = renderHook(() => useLessonAutosave({ lessonId: 1 }), { wrapper: createWrapper() });
    expect(result.current.saveState).toBe('idle');

    useEditorStore.getState().insertBlock('TEXT');
    await flush();

    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(saveDraftMock).toHaveBeenCalledTimes(1);
    expect(result.current.saveState).toBe('saved');
  });

  it('does not create a draft for an untouched empty document', async () => {
    const { result } = renderHook(() => useLessonAutosave({ lessonId: 1 }), { wrapper: createWrapper() });
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS * 2);
    await flush();
    expect(saveDraftMock).not.toHaveBeenCalled();
    expect(result.current.saveState).toBe('idle');
  });

  it('stays armed after a React StrictMode mount → unmount → remount cycle', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(1));
    const strictClient = createTestQueryClient();
    const { result } = renderHook(() => useLessonAutosave({ lessonId: 1 }), {
      wrapper: ({ children }) => createElement(QueryClientProvider, { client: strictClient }, createElement(StrictMode, null, children)),
    });

    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(saveDraftMock).toHaveBeenCalledTimes(1);
    expect(result.current.saveState).toBe('saved');
  });

  it('creates the document on first edit with expectedDocumentVersion=null', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(1));
    const { result } = renderHook(() => useLessonAutosave({ lessonId: 1 }), { wrapper: createWrapper() });
    expect(result.current.saveState).toBe('idle');

    // First edit with no server draft: PUT must carry expectedDocumentVersion null.
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(saveDraftMock).toHaveBeenCalledTimes(1);
    expect(saveDraftMock).toHaveBeenNthCalledWith(1, 1, {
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
    const { result } = renderHook(() => useLessonAutosave({ lessonId: 1 }), { wrapper: createWrapper() });
    act(() => result.current.setExpectedVersion(4));

    useEditorStore.getState().insertBlock('DIVIDER');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(saveDraftMock).toHaveBeenNthCalledWith(1, 1, {
      expectedDocumentVersion: 4,
      content: expect.objectContaining({ schemaVersion: 1 }),
    });

    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(saveDraftMock).toHaveBeenNthCalledWith(2, 1, {
      expectedDocumentVersion: 5,
      content: expect.objectContaining({ schemaVersion: 1 }),
    });
  });

  it('enters conflict state on 409 and resolves via keep-mine', async () => {
    saveDraftMock.mockRejectedValueOnce(new ConflictError('conflict'));
    saveDraftMock.mockResolvedValueOnce(draftResponse(2));
    getDocumentMock.mockResolvedValue(draftResponse(2));
    const { result } = renderHook(() => useLessonAutosave({ lessonId: 1 }), { wrapper: createWrapper() });

    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(result.current.conflict).not.toBeNull();
    expect(result.current.saveState).toBe('conflict');

    act(() => result.current.resolveKeepMine());
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(result.current.saveState).toBe('saved');
    expect(saveDraftMock).toHaveBeenCalledTimes(2);
  });

  it('reports retryable network errors', async () => {
    saveDraftMock.mockRejectedValue(new ApiError({ status: 0, code: 'NETWORK', message: 'network down', timestamp: new Date().toISOString() }));
    const { result } = renderHook(() => useLessonAutosave({ lessonId: 1 }), { wrapper: createWrapper() });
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
    const { result } = renderHook(() => useLessonAutosave({ lessonId: 1, enabled: false }), { wrapper: createWrapper() });
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS * 2);
    await flush();
    expect(saveDraftMock).not.toHaveBeenCalled();
    expect(result.current.saveState).toBe('idle');
  });

  it('PUTs the updated document after deleteBlock (deleted block absent from payload)', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(1));
    renderHook(() => useLessonAutosave({ lessonId: 1 }), { wrapper: createWrapper() });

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
    expect(saveDraftMock).toHaveBeenNthCalledWith(2, 1, {
      expectedDocumentVersion: 1,
      content: expect.objectContaining({
        schemaVersion: 1,
        blocks: [expect.objectContaining({ type: 'DIVIDER' })],
      }),
    });
  });

  it('tracks hasUnsavedChanges through edit → save → edit', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(1));
    const { result } = renderHook(() => useLessonAutosave({ lessonId: 1 }), { wrapper: createWrapper() });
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
    const { result } = renderHook(() => useLessonAutosave({ lessonId: 1 }), { wrapper: createWrapper() });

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
    const { result } = renderHook(() => useLessonAutosave({ lessonId: 1 }), { wrapper: createWrapper() });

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
    const { result } = renderHook(() => useLessonAutosave({ lessonId: 1 }), { wrapper: createWrapper() });

    useEditorStore.getState().insertBlock('TEXT');
    await flush();

    let first: Promise<boolean>;
    act(() => {
      first = result.current.flush();
    });
    // edit lands while the save is in flight
    useEditorStore.getState().insertBlock('DIVIDER');
    await flush();

    let second: Promise<boolean>;
    act(() => {
      second = result.current.flush();
    });
    await expect(first).resolves.toBe(true);
    await expect(second).resolves.toBe(true);
    await flush();

    expect(saveDraftMock).toHaveBeenCalledTimes(2);
    expect(saveDraftMock).toHaveBeenNthCalledWith(2, 1, {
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
    const { result } = renderHook(() => useLessonAutosave({ lessonId: 1 }), { wrapper: createWrapper() });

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
    renderHook(() => useLessonAutosave({ lessonId: 1 }), { wrapper: createWrapper() });

    useEditorStore.getState().insertBlock('TEXT');
    await flush();

    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/v1/lessons/1/document');
    expect(init).toMatchObject({ method: 'PUT', keepalive: true });
    const body = JSON.parse(init.body);
    expect(body.expectedDocumentVersion).toBeNull();
    expect(body.content).toBeDefined();
    vi.unstubAllGlobals();
  });

  it('flushes pending edits for an existing document on unmount', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(6));
    const { result, unmount } = renderHook(() => useLessonAutosave({ lessonId: 1 }), { wrapper: createWrapper() });
    act(() => result.current.setExpectedVersion(5));

    useEditorStore.getState().insertBlock('TEXT');
    await flush();

    unmount();
    await flush();

    expect(saveDraftMock).toHaveBeenCalledTimes(1);
    expect(saveDraftMock).toHaveBeenCalledWith(1, {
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
    const { result, rerender } = renderHook(
      ({ lessonId }) => useLessonAutosave({ lessonId }),
      { wrapper: createWrapper(), initialProps: { lessonId: 1 } },
    );

    // Simulate edits on lesson 1
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    expect(result.current.hasUnsavedChanges).toBe(true);
    expect(result.current.saveState).toBe('unsaved');

    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();
    expect(result.current.saveState).toBe('saved');

    // Navigate to lesson 2
    act(() => rerender({ lessonId: 2 }));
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

    const { result, rerender } = renderHook(
      ({ lessonId }) => useLessonAutosave({ lessonId }),
      { wrapper: createWrapper(), initialProps: { lessonId: 1 } },
    );

    // Edit on lesson 1 and trigger save
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    // Save is in flight — navigate to lesson 2
    act(() => rerender({ lessonId: 2 }));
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

    const { rerender } = renderHook(
      ({ lessonId }) => useLessonAutosave({ lessonId }),
      {
        wrapper: ({ children }) => createElement(QueryClientProvider, { client: queryClient }, children),
        initialProps: { lessonId: 1 },
      },
    );

    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    // Cache should have lesson 1's data
    const cacheKey1 = lessonDocumentKeys.document(1);
    expect(queryClient.getQueryData(cacheKey1)).toBeDefined();

    // Navigate to lesson 2
    saveDraftMock.mockResolvedValue({ ...draftResponse(2), lessonId: 2 });
    act(() => rerender({ lessonId: 2 }));
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    // Cache should have lesson 2's data, and lesson 1's data should still exist
    const cacheKey2 = lessonDocumentKeys.document(2);
    expect(queryClient.getQueryData(cacheKey2)).toBeDefined();
    expect(queryClient.getQueryData(cacheKey1)).toBeDefined();
  });

  it('flush on unmount saves the correct lesson before state is reset', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(5));
    const { result, unmount } = renderHook(
      ({ lessonId }) => useLessonAutosave({ lessonId }),
      { wrapper: createWrapper(), initialProps: { lessonId: 1 } },
    );

    act(() => result.current.setExpectedVersion(4));
    useEditorStore.getState().insertBlock('TEXT');
    await flush();

    unmount();
    await flush();

    expect(saveDraftMock).toHaveBeenCalledTimes(1);
    expect(saveDraftMock).toHaveBeenCalledWith(1, {
      expectedDocumentVersion: 4,
      content: expect.objectContaining({ blocks: [expect.objectContaining({ type: 'TEXT' })] }),
    });
  });

  it('new lesson starts with clean expectedVersion (null)', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(1));
    const { rerender } = renderHook(
      ({ lessonId }) => useLessonAutosave({ lessonId }),
      { wrapper: createWrapper(), initialProps: { lessonId: 1 } },
    );

    // Complete a save on lesson 1
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    // Navigate to lesson 2
    saveDraftMock.mockResolvedValue(draftResponse(1));
    act(() => rerender({ lessonId: 2 }));
    await flush();

    // Lesson 2's first save should carry expectedDocumentVersion=null
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(saveDraftMock).toHaveBeenLastCalledWith(2, {
      expectedDocumentVersion: null,
      content: expect.objectContaining({ schemaVersion: 1 }),
    });
  });
});

describe('useLessonAutosave — runtime verification', () => {
  it('error preserves hasUnsavedChanges=true so user never loses data silently', async () => {
    saveDraftMock.mockRejectedValue(new ApiError({ status: 500, code: 'SERVER', message: 'server error', timestamp: new Date().toISOString() }));
    const { result } = renderHook(() => useLessonAutosave({ lessonId: 1 }), { wrapper: createWrapper() });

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
    const { result } = renderHook(() => useLessonAutosave({ lessonId: 1 }), { wrapper: createWrapper() });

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
    const { result } = renderHook(() => useLessonAutosave({ lessonId: 1 }), { wrapper: createWrapper() });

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
    const { result } = renderHook(() => useLessonAutosave({ lessonId: 1 }), { wrapper: createWrapper() });
    expect(result.current.saveState).toBe('idle');

    act(() => result.current.setExpectedVersion(3));
    expect(result.current.saveState).toBe('saved');
    expect(result.current.hasUnsavedChanges).toBe(false);
    expect(saveDraftMock).not.toHaveBeenCalled();
  });

  it('conflict preserves hasUnsavedChanges=true', async () => {
    saveDraftMock.mockRejectedValueOnce(new ConflictError('conflict'));
    const { result } = renderHook(() => useLessonAutosave({ lessonId: 1 }), { wrapper: createWrapper() });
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
    renderHook(() => useLessonAutosave({ lessonId: 1 }), { wrapper: createWrapper() });

    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS * 3);
    await flush();

    expect(saveDraftMock).not.toHaveBeenCalled();
  });
});