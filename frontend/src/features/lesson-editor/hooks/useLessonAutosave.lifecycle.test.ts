import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useLessonAutosave, AUTOSAVE_DEBOUNCE_MS } from './useLessonAutosave';
import { useEditorStore } from '../model/editorStore';
import { lessonDocumentApi } from '../api/lessonDocumentApi';
import { lessonDocumentKeys } from '../api/lessonDocumentKeys';
import type { LessonDocumentResponseDto } from '../api/lessonDocumentDto';
import '../registry/index';

vi.mock('../api/lessonDocumentApi', () => ({
  lessonDocumentApi: {
    saveDraft: vi.fn(),
    getDocument: vi.fn(),
  },
}));

const saveDraftMock = vi.mocked(lessonDocumentApi.saveDraft);

function createTestQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function createWrapper() {
  const client = createTestQueryClient();
  return function QueryWrapper({ children }: { children: React.ReactNode }) {
    return createElement(QueryClientProvider, { client }, children);
  };
}

const flush = (): Promise<void> =>
  act(async () => {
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

/** Build a draft response for a specific lesson. */
const draftResponseFor = (lessonId: number, documentVersion: number) => ({
  lessonId,
  publishedVersion: null,
  draft: { documentVersion, lockVersion: 0, schemaVersion: 1, content: { schemaVersion: 1, blocks: [] } },
});

describe('Lesson lifecycle isolation — regression tests', () => {
  // ── Test A: Same documentVersion ────────────────────────────────────────
  it('A. Same documentVersion: cache entries are independent for 403 and 404', async () => {
    const queryClient = createTestQueryClient();

    const { rerender } = renderHook(
      ({ topicId, lessonId }) => useLessonAutosave({ topicId, lessonId }),
      {
        wrapper: ({ children }) => createElement(QueryClientProvider, { client: queryClient }, children),
        initialProps: { topicId: 1, lessonId: 403 },
      },
    );

    // Set cache for both lessons (simulating same documentVersion)
    queryClient.setQueryData(lessonDocumentKeys.document(1, 403), draftResponseFor(403, 1));
    queryClient.setQueryData(lessonDocumentKeys.document(1, 404), draftResponseFor(404, 1));

    // Navigate 403 → 404
    act(() => rerender({ topicId: 1, lessonId: 404 }));
    await flush();

    // Both cache entries exist independently
    const cache403 = queryClient.getQueryData<LessonDocumentResponseDto>(lessonDocumentKeys.document(1, 403));
    const cache404 = queryClient.getQueryData<LessonDocumentResponseDto>(lessonDocumentKeys.document(1, 404));
    expect(cache403).toBeDefined();
    expect(cache404).toBeDefined();
    expect(cache403!.lessonId).toBe(403);
    expect(cache404!.lessonId).toBe(404);
  });

  // ── Test B: SPA return (403 → 404 → 403) ───────────────────────────────
  it('B. SPA return: 403→404→403 restores 403 cache', async () => {
    const queryClient = createTestQueryClient();
    saveDraftMock.mockResolvedValue(draftResponseFor(403, 1));

    const { result, rerender } = renderHook(
      ({ topicId, lessonId }) => useLessonAutosave({ topicId, lessonId }),
      {
        wrapper: ({ children }) => createElement(QueryClientProvider, { client: queryClient }, children),
        initialProps: { topicId: 1, lessonId: 403 },
      },
    );
    // Simulate completed hydration for 403 (no draft yet).
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 403, generation: 0 }));

    // Save lesson 403
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    // Cache should have 403's data
    expect(queryClient.getQueryData(lessonDocumentKeys.document(1, 403))).toBeDefined();

    // Navigate to 404 — state resets
    act(() => rerender({ topicId: 1, lessonId: 404 }));
    await flush();

    // Navigate back to 403
    act(() => rerender({ topicId: 1, lessonId: 403 }));
    await flush();

    // 403's cache is still intact
    const cache403 = queryClient.getQueryData(lessonDocumentKeys.document(1, 403));
    expect(cache403).toBeDefined();
  });

  // ── Test C: Race — 403 GET delayed, 404 GET fast ────────────────────────
  it('C. Race: late 403 response does not overwrite 404 cache', async () => {
    const queryClient = createTestQueryClient();

    const { rerender } = renderHook(
      ({ topicId, lessonId }) => useLessonAutosave({ topicId, lessonId }),
      {
        wrapper: ({ children }) => createElement(QueryClientProvider, { client: queryClient }, children),
        initialProps: { topicId: 1, lessonId: 403 },
      },
    );

    // Navigate to 404 before 403's data arrives
    act(() => rerender({ topicId: 1, lessonId: 404 }));
    await flush();

    // 404 data arrives fast
    queryClient.setQueryData(lessonDocumentKeys.document(1, 404), draftResponseFor(404, 1));

    // 403 data arrives late — this is a separate cache key, no overwrite
    queryClient.setQueryData(lessonDocumentKeys.document(1, 403), draftResponseFor(403, 1));

    // Both cache entries exist independently
    expect(queryClient.getQueryData(lessonDocumentKeys.document(1, 403))).toBeDefined();
    expect(queryClient.getQueryData(lessonDocumentKeys.document(1, 404))).toBeDefined();
  });

  // ── Test D: Reverse race — 404 delayed, 403 fast ───────────────────────
  it('D. Reverse race: 403 cache survives navigation to 404', async () => {
    const queryClient = createTestQueryClient();

    const { rerender } = renderHook(
      ({ topicId, lessonId }) => useLessonAutosave({ topicId, lessonId }),
      {
        wrapper: ({ children }) => createElement(QueryClientProvider, { client: queryClient }, children),
        initialProps: { topicId: 1, lessonId: 403 },
      },
    );

    // 403 data arrives fast
    queryClient.setQueryData(lessonDocumentKeys.document(1, 403), draftResponseFor(403, 1));

    // Navigate to 404
    act(() => rerender({ topicId: 1, lessonId: 404 }));
    await flush();

    // 404 data arrives late
    queryClient.setQueryData(lessonDocumentKeys.document(1, 404), draftResponseFor(404, 1));

    // Navigate back to 403
    act(() => rerender({ topicId: 1, lessonId: 403 }));
    await flush();

    // 403 cache still has its data
    const cache403 = queryClient.getQueryData<LessonDocumentResponseDto>(lessonDocumentKeys.document(1, 403));
    expect(cache403).toBeDefined();
    expect(cache403!.lessonId).toBe(403);
  });

  // ── Test E: Autosave isolation — old in-flight not reused ───────────────
  it('E. Autosave isolation: 403 PUT in flight → navigate 404 → 404 creates new PUT', async () => {
    // Create a deferred promise for 403's PUT
    let resolveFn!: (value: ReturnType<typeof draftResponseFor>) => void;
    const pending = new Promise<ReturnType<typeof draftResponseFor>>((resolve) => { resolveFn = resolve; });
    saveDraftMock.mockReturnValue(pending);

    let gen = 0;
    const { result, rerender } = renderHook(
      ({ topicId, lessonId, lifecycleGeneration }) => useLessonAutosave({ topicId, lessonId, lifecycleGeneration }),
      { wrapper: createWrapper(), initialProps: { topicId: 1, lessonId: 403, lifecycleGeneration: 0 } },
    );

    // Simulate completed hydration for 403 (no draft yet).
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 403, generation: 0 }));
    // Edit on 403 and trigger save
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();
    expect(saveDraftMock).toHaveBeenCalledTimes(1);

    // 403 PUT is in flight — navigate to 404 (bump generation)
    gen += 1;
    act(() => rerender({ topicId: 1, lessonId: 404, lifecycleGeneration: gen }));
    await flush();

    // 404 state should be clean after navigation
    expect(result.current.saveState).toBe('idle');
    expect(result.current.hasUnsavedChanges).toBe(false);

    // Resolve 403's PUT — should not affect 404's state
    act(() => resolveFn(draftResponseFor(403, 1)));
    await flush();

    // 404's state should still be clean (403's response was discarded)
    expect(result.current.saveState).toBe('idle');
    expect(result.current.hasUnsavedChanges).toBe(false);
  });

  // ── Test F: Cache isolation — saving creates independent entries ─────────
  it('F. Cache isolation: saving 403 and 404 creates independent cache entries', async () => {
    const queryClient = createTestQueryClient();
    saveDraftMock.mockResolvedValue(draftResponseFor(403, 1));

    const { result, rerender } = renderHook(
      ({ topicId, lessonId }) => useLessonAutosave({ topicId, lessonId }),
      {
        wrapper: ({ children }) => createElement(QueryClientProvider, { client: queryClient }, children),
        initialProps: { topicId: 1, lessonId: 403 },
      },
    );
    // Simulate completed hydration for 403 (no draft yet).
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 403, generation: 0 }));

    // Save lesson 403
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    // Navigate to 404
    act(() => rerender({ topicId: 1, lessonId: 404 }));
    await flush();
    // Simulate completed hydration for 404 (no draft yet).
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 404, generation: 0 }));

    // Save lesson 404
    saveDraftMock.mockResolvedValueOnce(draftResponseFor(404, 1));
    useEditorStore.getState().insertBlock('DIVIDER');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    // Both cache entries exist with correct lessonIds
    const cache403 = queryClient.getQueryData<LessonDocumentResponseDto>(lessonDocumentKeys.document(1, 403));
    const cache404 = queryClient.getQueryData<LessonDocumentResponseDto>(lessonDocumentKeys.document(1, 404));
    expect(cache403).toBeDefined();
    expect(cache404).toBeDefined();
    expect(cache403!.lessonId).toBe(403);
    expect(cache404!.lessonId).toBe(404);
  });

  // ── Test G: In-flight request isolation ─────────────────────────────────
  it('G. In-flight isolation: old lesson promise not reused for new lesson', async () => {
    // Deferred promise for 403
    let resolveFn!: (value: ReturnType<typeof draftResponseFor>) => void;
    const pending = new Promise<ReturnType<typeof draftResponseFor>>((resolve) => { resolveFn = resolve; });
    saveDraftMock.mockReturnValue(pending);

    let gen = 0;
    const { result, rerender } = renderHook(
      ({ topicId, lessonId, lifecycleGeneration }) => useLessonAutosave({ topicId, lessonId, lifecycleGeneration }),
      { wrapper: createWrapper(), initialProps: { topicId: 1, lessonId: 403, lifecycleGeneration: 0 } },
    );

    // Simulate completed hydration for 403 (no draft yet).
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 403, generation: 0 }));
    // Edit and save 403
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    // Navigate to 404 while 403's PUT is in flight (bump generation)
    gen += 1;
    act(() => rerender({ topicId: 1, lessonId: 404, lifecycleGeneration: gen }));
    await flush();

    // 404 should start fresh — no in-flight from 403
    expect(result.current.saveState).toBe('idle');

    // Resolve 403's PUT — should not change 404's state
    act(() => resolveFn(draftResponseFor(403, 2)));
    await flush();

    // 404 remains idle
    expect(result.current.saveState).toBe('idle');
    expect(result.current.hasUnsavedChanges).toBe(false);
  });

  // ── Test H: Unmount guard — old lesson save skipped ─────────────────────
  it('H. Unmount guard: cleanup does not save when lesson changed', async () => {
    saveDraftMock.mockResolvedValue(draftResponseFor(1, 1));
    let gen = 0;
    const { rerender, unmount } = renderHook(
      ({ topicId, lessonId, lifecycleGeneration }) => useLessonAutosave({ topicId, lessonId, lifecycleGeneration }),
      { wrapper: createWrapper(), initialProps: { topicId: 1, lessonId: 1, lifecycleGeneration: 0 } },
    );

    // Edit lesson 1
    useEditorStore.getState().insertBlock('TEXT');
    await flush();

    // Navigate to lesson 2 (resets state, bump generation)
    // Reset the store like LessonEditorPage does when lessonId changes
    useEditorStore.getState().reset();
    gen += 1;
    act(() => rerender({ topicId: 1, lessonId: 2, lifecycleGeneration: gen }));
    await flush();

    // Unmount — should NOT save lesson 1's changes
    unmount();
    await flush();

    // No PUT should have been sent because the lesson changed before unmount
    expect(saveDraftMock).not.toHaveBeenCalled();
  });

  // ── Test I: flush isolation — old lesson flush returns true (no changes) ─
  it('I. Flush isolation: flushing after lesson change returns true (clean state)', async () => {
    saveDraftMock.mockResolvedValue(draftResponseFor(1, 1));
    let gen = 0;
    const { result, rerender } = renderHook(
      ({ topicId, lessonId, lifecycleGeneration }) => useLessonAutosave({ topicId, lessonId, lifecycleGeneration }),
      { wrapper: createWrapper(), initialProps: { topicId: 1, lessonId: 1, lifecycleGeneration: 0 } },
    );

    // Edit lesson 1
    useEditorStore.getState().insertBlock('TEXT');
    await flush();

    // Navigate to lesson 2 (bump generation, reset store like page does)
    useEditorStore.getState().reset();
    gen += 1;
    act(() => rerender({ topicId: 1, lessonId: 2, lifecycleGeneration: gen }));
    await flush();
    // Simulate completed hydration for lesson 2 (no draft yet).
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 2, generation: gen }));

    // Flush should return true (no unsaved changes for lesson 2)
    const flushResult = await act(async () => result.current.flush());
    expect(flushResult).toBe(true);
    expect(saveDraftMock).not.toHaveBeenCalled();
  });

  // ── Test J: setExpectedVersion isolation ────────────────────────────────
  it('J. setExpectedVersion: setting for old lesson does not affect new lesson', async () => {
    saveDraftMock.mockResolvedValue(draftResponseFor(1, 1));
    const { result, rerender } = renderHook(
      ({ topicId, lessonId }) => useLessonAutosave({ topicId, lessonId }),
      { wrapper: createWrapper(), initialProps: { topicId: 1, lessonId: 1 } },
    );

    // Set expected version for lesson 1
    act(() => result.current.setExpectedVersion(5, { topicId: 1, lessonId: 1, generation: 0 }));
    expect(result.current.saveState).toBe('saved');

    // Navigate to lesson 2 — state resets
    act(() => rerender({ topicId: 1, lessonId: 2 }));
    await flush();

    expect(result.current.saveState).toBe('idle');
    expect(result.current.hasUnsavedChanges).toBe(false);

    // Simulate completed hydration for lesson 2 (no draft yet).
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 2, generation: 0 }));

    // Edit lesson 2 — should use null expectedVersion (fresh lesson)
    saveDraftMock.mockResolvedValueOnce(draftResponseFor(2, 1));
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    // Lesson 2's first save should carry expectedDocumentVersion=null
    expect(saveDraftMock).toHaveBeenLastCalledWith(1, 2, {
      expectedDocumentVersion: null,
      content: expect.objectContaining({ schemaVersion: 1 }),
    });
  });

  // ── Test K: Rapid navigation — no cross-contamination ───────────────────
  it('K. Rapid navigation: 403→404→403 in quick succession — state stays clean', async () => {
    const { result, rerender } = renderHook(
      ({ topicId, lessonId }) => useLessonAutosave({ topicId, lessonId }),
      { wrapper: createWrapper(), initialProps: { topicId: 1, lessonId: 403 } },
    );

    // Rapid navigation: 403 → 404 → 403
    act(() => rerender({ topicId: 1, lessonId: 404 }));
    act(() => rerender({ topicId: 1, lessonId: 403 }));
    await flush();

    // State should be clean for 403
    expect(result.current.saveState).toBe('idle');
    expect(result.current.hasUnsavedChanges).toBe(false);
    expect(result.current.lastError).toBeNull();
    expect(result.current.conflict).toBeNull();
    expect(result.current.lastSavedAt).toBeNull();
  });

  // ── Test L: Conflict guard — 409 for old lesson doesn't affect new ──────
  it('L. Conflict guard: 409 for old lesson does not set conflict on new lesson', async () => {
    const { ConflictError } = await import('../../../shared/api/errors/ConflictError');
    let rejectFn!: (reason: unknown) => void;
    const pending = new Promise<never>((_resolve, reject) => { rejectFn = reject; });
    // Suppress unhandled rejection — we intentionally reject after navigation
    pending.catch(() => {});
    saveDraftMock.mockReturnValue(pending as ReturnType<typeof saveDraftMock>);

    let gen = 0;
    const { result, rerender } = renderHook(
      ({ topicId, lessonId, lifecycleGeneration }) => useLessonAutosave({ topicId, lessonId, lifecycleGeneration }),
      { wrapper: createWrapper(), initialProps: { topicId: 1, lessonId: 1, lifecycleGeneration: 0 } },
    );

    // Simulate completed hydration for lesson 1 (no draft yet).
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));
    // Edit and save lesson 1
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    // Navigate to lesson 2 while lesson 1's PUT is in flight (bump generation)
    gen += 1;
    act(() => rerender({ topicId: 1, lessonId: 2, lifecycleGeneration: gen }));
    await flush();

    // Reject lesson 1's PUT with a conflict error — should not affect lesson 2
    act(() => { rejectFn(new ConflictError('conflict')); });
    await flush();

    // Lesson 2 should be idle, not in conflict
    expect(result.current.saveState).toBe('idle');
    expect(result.current.conflict).toBeNull();
  });

  // ── Test M: error guard — error for old lesson doesn't affect new ───────
  it('M. Error guard: error for old lesson does not set error on new lesson', async () => {
    let rejectFn!: (reason: unknown) => void;
    const pending = new Promise<never>((_resolve, reject) => { rejectFn = reject; });
    pending.catch(() => {});
    saveDraftMock.mockReturnValue(pending as ReturnType<typeof saveDraftMock>);

    let gen = 0;
    const { result, rerender } = renderHook(
      ({ topicId, lessonId, lifecycleGeneration }) => useLessonAutosave({ topicId, lessonId, lifecycleGeneration }),
      { wrapper: createWrapper(), initialProps: { topicId: 1, lessonId: 1, lifecycleGeneration: 0 } },
    );

    // Simulate completed hydration for lesson 1 (no draft yet).
    act(() => result.current.setExpectedVersion(null, { topicId: 1, lessonId: 1, generation: 0 }));
    // Edit and save lesson 1
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    // Navigate to lesson 2 while lesson 1's PUT is in flight (bump generation)
    gen += 1;
    act(() => rerender({ topicId: 1, lessonId: 2, lifecycleGeneration: gen }));
    await flush();

    // Reject lesson 1's PUT with a network error — should not affect lesson 2
    act(() => { rejectFn(new Error('network error')); });
    await flush();

    // Lesson 2 should be idle, not in error
    expect(result.current.saveState).toBe('idle');
    expect(result.current.lastError).toBeNull();
  });

  // ── Test N: Debounce isolation — old lesson timer does not fire for new ──
  it('N. Debounce isolation: old lesson timer cleared on navigation', async () => {
    saveDraftMock.mockResolvedValue(draftResponseFor(1, 1));
    let gen = 0;
    const { result, rerender } = renderHook(
      ({ topicId, lessonId, lifecycleGeneration }) => useLessonAutosave({ topicId, lessonId, lifecycleGeneration }),
      { wrapper: createWrapper(), initialProps: { topicId: 1, lessonId: 1, lifecycleGeneration: 0 } },
    );

    // Edit lesson 1 — debounce timer is scheduled
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    expect(result.current.saveState).toBe('unsaved');

    // Navigate to lesson 2 BEFORE the timer fires (bump generation)
    gen += 1;
    act(() => rerender({ topicId: 1, lessonId: 2, lifecycleGeneration: gen }));
    await flush();

    // State should be reset for lesson 2
    expect(result.current.saveState).toBe('idle');
    expect(result.current.hasUnsavedChanges).toBe(false);

    // Advance past the debounce window — no PUT should fire
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 100);
    await flush();
    await flush();

    expect(saveDraftMock).not.toHaveBeenCalled();
  });
});
