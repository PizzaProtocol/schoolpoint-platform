import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useLessonAutosave, AUTOSAVE_DEBOUNCE_MS } from './useLessonAutosave';
import { useEditorStore } from '../model/editorStore';
import { lessonDocumentApi } from '../api/lessonDocumentApi';
import { createBlock } from '../registry/blockRegistry';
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

const draftResponse = (documentVersion: number) => ({
  lessonId: 1,
  publishedVersion: null,
  draft: { documentVersion, lockVersion: 0, schemaVersion: 1, content: { schemaVersion: 1, blocks: [] } },
});

const serverDocWithBlock = () => {
  const block = createBlock('TEXT');
  return {
    schemaVersion: 1,
    blocks: [
      { ...block, data: { children: [{ type: 'paragraph', children: [{ type: 'text', text: 'server' }] }] } },
    ],
  };
};

/** Mirrors LessonEditorPage.applyServerDraft. */
const applyServerDraft = (version: number, content: unknown, setExpectedVersion: (v: number | null, capturedLifecycle: { topicId: number; lessonId: number; generation: number }) => void) => {
  useEditorStore.getState().setDocument(content as never);
  setExpectedVersion(version, { topicId: 1, lessonId: 1, generation: 0 });
};

describe('REPRO: page composition — hydration arrives before first edit', () => {
  it('hydrate → edit → PUT fires (reference path)', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(2));
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });

    applyServerDraft(1, serverDocWithBlock(), result.current.setExpectedVersion);
    await flush();

    const id = useEditorStore.getState().document.blocks[0].id;
    act(() => {
      useEditorStore.getState().updateBlock(id, () => ({
        children: [{ type: 'paragraph', children: [{ type: 'text', text: 'edited' }] }],
      }));
    });
    await flush();

    expect(result.current.hasUnsavedChanges).toBe(true);
    expect(useEditorStore.getState().revision).toBe(1);

    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(saveDraftMock).toHaveBeenCalledTimes(1);
    expect(result.current.saveState).toBe('saved');
  });
});

describe('REPRO: page composition — hydration arrives AFTER first edit', () => {
  it('edit → late hydration must NOT swallow the pending PUT', async () => {
    saveDraftMock.mockResolvedValue(draftResponse(2));
    const { result } = renderHook(() => useLessonAutosave({ topicId: 1, lessonId: 1 }), { wrapper: createWrapper() });

    // User adds a block before the document query resolves.
    useEditorStore.getState().insertBlock('TEXT');
    await flush();
    expect(useEditorStore.getState().revision).toBe(1);
    expect(result.current.hasUnsavedChanges).toBe(true);

    // Late hydration (slow GET) while the store is dirty: the page skips the
    // server content (dirty-skip) but installs the server version via the
    // version-only path — explicitly NOT the content-apply baseline of 894.
    act(() => {
      result.current.syncServerVersion(1, { topicId: 1, lessonId: 1, generation: 0 });
    });
    await flush();

    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    // A PUT must still be sent for the local revision (1) — hydration must
    // not mark the stale revision as saved and swallow the debounced save.
    expect(saveDraftMock).toHaveBeenCalledTimes(1);
    expect(saveDraftMock).toHaveBeenCalledWith(1, 1, {
      expectedDocumentVersion: 1,
      content: expect.objectContaining({ schemaVersion: 1 }),
    });
    expect(result.current.saveState).toBe('saved');
    expect(result.current.hasUnsavedChanges).toBe(false);

    // Autosave stays armed after hydration: the next edit saves again.
    useEditorStore.getState().updateBlock(useEditorStore.getState().document.blocks[0].id, () => ({
      children: [{ type: 'paragraph', children: [{ type: 'text', text: 'second edit' }] }],
    }));
    await flush();
    vi.advanceTimersByTime(AUTOSAVE_DEBOUNCE_MS + 50);
    await flush();

    expect(saveDraftMock).toHaveBeenCalledTimes(2);
    expect(result.current.saveState).toBe('saved');
  });
});
