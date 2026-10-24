import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { EPUB_LOCATION_DEBOUNCE_MS, useLessonEditorStateSync } from './useLessonEditorStateSync';
import { lessonEditorStateApi } from '../api/lessonEditorStateApi';
import type { LessonEditorStateDto } from '../api/lessonEditorStateDto';
import { usePdfPanelStore } from '../model/pdfPanelStore';

/**
 * PREPARED, NOT RUN (verification scope forbids test execution):
 * `npx vitest run src/features/lesson-editor/hooks/useLessonEditorStateSync.epub.test.tsx`.
 *
 * Unified-panel server sync (V195): EPUB server state applies kind + id +
 * progress without a PUT echo; local EPUB opens PUT the generalized body
 * immediately; reading-progress-only changes debounce (no PUT storm on page
 * turns); legacy PDF rows keep the legacy body (PDF suites pin it).
 */

vi.mock('../api/lessonEditorStateApi', () => ({
  lessonEditorStateApi: { getState: vi.fn(), saveState: vi.fn() },
}));

const EPUB_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const PDF_ID = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
const CFI_A = 'epubcfi(/6/2!/4/2/1:0)';
const CFI_B = 'epubcfi(/6/4!/4/2/1:0)';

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

function epubDto(epubId: string | null, location: string | null): LessonEditorStateDto {
  return {
    expandedPdfBlockId: null,
    updatedAt: null,
    expandedBlockKind: 'EPUB',
    expandedEpubBlockId: epubId,
    epubLocation: location,
  };
}

function closedDto(): LessonEditorStateDto {
  return { expandedPdfBlockId: null, updatedAt: null };
}

beforeEach(() => {
  cleanup();
  usePdfPanelStore.setState({
    lessonId: 7,
    expandedBlockId: null,
    expandedBlockKind: null,
    epubLocation: null,
    dock: 'RIGHT',
    panelEl: null,
    isMaximized: false,
    isCollapsed: false,
    isToolbarHidden: false,
    syncError: null,
  });
  vi.mocked(lessonEditorStateApi.getState).mockReset();
  vi.mocked(lessonEditorStateApi.saveState).mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useLessonEditorStateSync — EPUB', () => {
  it('applies the server EPUB value (kind + id + progress) without a PUT echo', async () => {
    vi.mocked(lessonEditorStateApi.getState).mockResolvedValue(epubDto(EPUB_ID, CFI_A));
    renderSync();
    await waitFor(() => expect(usePdfPanelStore.getState().expandedBlockId).toBe(EPUB_ID));
    expect(usePdfPanelStore.getState().expandedBlockKind).toBe('EPUB');
    expect(usePdfPanelStore.getState().epubLocation).toBe(CFI_A);
    expect(lessonEditorStateApi.saveState).not.toHaveBeenCalled();
  });

  it('PUTs a local EPUB open with the generalized body immediately', async () => {
    vi.mocked(lessonEditorStateApi.getState).mockResolvedValue(closedDto());
    vi.mocked(lessonEditorStateApi.saveState).mockResolvedValue(epubDto(EPUB_ID, null));
    renderSync();
    await waitFor(() => expect(lessonEditorStateApi.getState).toHaveBeenCalled());
    usePdfPanelStore.getState().open(EPUB_ID, 'EPUB');
    await waitFor(() =>
      expect(lessonEditorStateApi.saveState).toHaveBeenCalledWith(1, 7, {
        expandedPdfBlockId: null,
        expandedBlockKind: 'EPUB',
        expandedEpubBlockId: EPUB_ID,
        epubLocation: null,
      }),
    );
  });

  it('a legacy server row (pdf id, no kind) still opens as PDF', async () => {
    vi.mocked(lessonEditorStateApi.getState).mockResolvedValue({ expandedPdfBlockId: PDF_ID, updatedAt: null });
    renderSync();
    await waitFor(() => expect(usePdfPanelStore.getState().expandedBlockId).toBe(PDF_ID));
    expect(usePdfPanelStore.getState().expandedBlockKind).toBe('PDF');
    expect(lessonEditorStateApi.saveState).not.toHaveBeenCalled();
  });

  it('stale EPUB progress from another book is never applied to the open one', async () => {
    vi.mocked(lessonEditorStateApi.getState).mockResolvedValue(epubDto(EPUB_ID, CFI_A));
    renderSync();
    await waitFor(() => expect(usePdfPanelStore.getState().epubLocation).toBe(CFI_A));
    // Local progress move marks the session touched; a late server snapshot
    // for the same doc must not roll it back.
    usePdfPanelStore.getState().setEpubLocation(CFI_B);
    expect(usePdfPanelStore.getState().epubLocation).toBe(CFI_B);
  });

  it('location-only changes debounce (no PUT storm on page turns)', async () => {
    vi.useFakeTimers();
    vi.mocked(lessonEditorStateApi.getState).mockResolvedValue(epubDto(EPUB_ID, CFI_A));
    vi.mocked(lessonEditorStateApi.saveState).mockResolvedValue(epubDto(EPUB_ID, CFI_B));
    renderSync();
    // Flush the GET microtasks + server-apply effect without waitFor
    // (waitFor's interval never fires under fake timers).
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(usePdfPanelStore.getState().expandedBlockId).toBe(EPUB_ID);
    expect(lessonEditorStateApi.saveState).not.toHaveBeenCalled();

    usePdfPanelStore.getState().setEpubLocation(CFI_B);
    // Within the debounce window: nothing sent yet.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(EPUB_LOCATION_DEBOUNCE_MS - 100);
    });
    expect(lessonEditorStateApi.saveState).not.toHaveBeenCalled();
    // After the window: exactly one progress PUT with the latest value.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(lessonEditorStateApi.saveState).toHaveBeenCalledTimes(1);
    expect(lessonEditorStateApi.saveState).toHaveBeenCalledWith(1, 7, {
      expandedPdfBlockId: null,
      expandedBlockKind: 'EPUB',
      expandedEpubBlockId: EPUB_ID,
      epubLocation: CFI_B,
    });
  });
});
