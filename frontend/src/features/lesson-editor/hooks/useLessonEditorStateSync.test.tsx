import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { useLessonEditorStateSync } from './useLessonEditorStateSync';
import { lessonEditorStateApi } from '../api/lessonEditorStateApi';
import type { LessonEditorStateDto } from '../api/lessonEditorStateDto';
import { usePdfPanelStore } from '../model/pdfPanelStore';

/**
 * PREPARED, NOT RUN (verification scope forbids test execution):
 * `npx vitest run src/features/lesson-editor/hooks/useLessonEditorStateSync.test.tsx`.
 *
 * Server sync for the expanded PDF panel: server value applied once per
 * lesson unless locally touched; local toggles PUT in chain order; responses
 * never overwrite local state; failures surface as syncError and retry on
 * the next toggle.
 */

vi.mock('../api/lessonEditorStateApi', () => ({
  lessonEditorStateApi: { getState: vi.fn(), saveState: vi.fn() },
}));

const BLOCK_X = 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx';
const BLOCK_Y = 'yyyyyyyy-yyyy-4yyy-8yyy-yyyyyyyyyyyy';

function renderSync() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Harness() {
    useLessonEditorStateSync({ topicId: 1, lessonId: 7 });
    return null;
  }
  return render(
    <QueryClientProvider client={queryClient}>
      <Harness />
    </QueryClientProvider>,
  );
}

function stateDto(blockId: string | null): LessonEditorStateDto {
  return { expandedPdfBlockId: blockId, updatedAt: null };
}

beforeEach(() => {
  cleanup();
  usePdfPanelStore.setState({
    lessonId: 7,
    expandedBlockId: null,
    dock: 'RIGHT',
    panelEl: null,
    isMaximized: false,
    isCollapsed: false,
    syncError: null,
  });
  vi.mocked(lessonEditorStateApi.getState).mockReset();
  vi.mocked(lessonEditorStateApi.saveState).mockReset();
});

describe('useLessonEditorStateSync', () => {
  it('applies the server value without a PUT echo', async () => {
    vi.mocked(lessonEditorStateApi.getState).mockResolvedValue(stateDto(BLOCK_X));
    vi.mocked(lessonEditorStateApi.saveState).mockResolvedValue(stateDto(BLOCK_X));
    renderSync();
    await waitFor(() => expect(usePdfPanelStore.getState().expandedBlockId).toBe(BLOCK_X));
    expect(lessonEditorStateApi.saveState).not.toHaveBeenCalled();
  });

  it('PUTs local toggles in chain order (last-wins)', async () => {
    vi.mocked(lessonEditorStateApi.getState).mockResolvedValue(stateDto(null));
    const bodies: Array<string | null> = [];
    let releaseFirst!: () => void;
    vi.mocked(lessonEditorStateApi.saveState).mockImplementation(async (_t, _l, req) => {
      bodies.push(req.expandedPdfBlockId);
      if (bodies.length === 1) await new Promise<void>((resolve) => { releaseFirst = resolve; });
      return stateDto(req.expandedPdfBlockId);
    });
    renderSync();
    await waitFor(() => expect(lessonEditorStateApi.getState).toHaveBeenCalled());
    usePdfPanelStore.getState().open(BLOCK_X);
    usePdfPanelStore.getState().close();
    await waitFor(() => expect(releaseFirst).toBeTypeOf('function'));
    releaseFirst();
    await waitFor(() => expect(bodies).toEqual([BLOCK_X, null]));
    expect(usePdfPanelStore.getState().expandedBlockId).toBeNull();
  });

  it('a late server snapshot never overrides a local toggle', async () => {
    let resolveGet!: (dto: LessonEditorStateDto) => void;
    vi.mocked(lessonEditorStateApi.getState).mockReturnValue(
      new Promise<LessonEditorStateDto>((resolve) => { resolveGet = resolve; }),
    );
    vi.mocked(lessonEditorStateApi.saveState).mockResolvedValue(stateDto(BLOCK_Y));
    renderSync();
    usePdfPanelStore.getState().open(BLOCK_Y);
    resolveGet(stateDto(BLOCK_X));
    await waitFor(() => expect(lessonEditorStateApi.saveState).toHaveBeenCalledWith(1, 7, {
      expandedPdfBlockId: BLOCK_Y,
    }));
    expect(usePdfPanelStore.getState().expandedBlockId).toBe(BLOCK_Y);
  });

  it('a failed PUT surfaces syncError and the next toggle retries', async () => {
    vi.mocked(lessonEditorStateApi.getState).mockResolvedValue(stateDto(null));
    vi.mocked(lessonEditorStateApi.saveState).mockRejectedValueOnce(new Error('offline'));
    renderSync();
    await waitFor(() => expect(lessonEditorStateApi.getState).toHaveBeenCalled());
    usePdfPanelStore.getState().open(BLOCK_X);
    await waitFor(() => expect(usePdfPanelStore.getState().syncError).not.toBeNull());
    vi.mocked(lessonEditorStateApi.saveState).mockResolvedValue(stateDto(null));
    usePdfPanelStore.getState().close();
    await waitFor(() => expect(usePdfPanelStore.getState().syncError).toBeNull());
    expect(lessonEditorStateApi.saveState).toHaveBeenLastCalledWith(1, 7, { expandedPdfBlockId: null });
  });

  it('a server null collapses a pre-opened panel without a PUT echo', async () => {
    usePdfPanelStore.getState().open(BLOCK_X);
    vi.mocked(lessonEditorStateApi.getState).mockResolvedValue(stateDto(null));
    renderSync();
    await waitFor(() => expect(usePdfPanelStore.getState().expandedBlockId).toBeNull());
    expect(lessonEditorStateApi.saveState).not.toHaveBeenCalled();
  });
});
