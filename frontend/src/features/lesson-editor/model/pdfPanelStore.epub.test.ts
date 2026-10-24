import { beforeEach, describe, expect, it } from 'vitest';

import {
  DEFAULT_PDF_PANEL_DOCK,
  isDocumentPanelKind,
  usePdfPanelStore,
} from './pdfPanelStore';

/**
 * PREPARED, NOT RUN (verification scope forbids test execution):
 * `npx vitest run src/features/lesson-editor/model/pdfPanelStore.epub.test.ts`.
 *
 * Unified document panel (V195): one active document (PDF | EPUB), personal
 * EPUB progress as an optimistic mirror (server truth, never localStorage,
 * never the lesson document). Pre-EPUB PDF behavior is pinned unchanged by
 * `pdfPanelStore.test.ts`; this file covers only the EPUB additions.
 */

const EPUB_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const PDF_ID = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

function resetStore(): void {
  localStorage.clear();
  usePdfPanelStore.setState({
    lessonId: null,
    expandedBlockId: null,
    expandedBlockKind: null,
    epubLocation: null,
    dock: DEFAULT_PDF_PANEL_DOCK,
    panelEl: null,
    syncError: null,
    isMaximized: false,
    isCollapsed: false,
    isToolbarHidden: false,
    epubThemeMode: 'app',
  });
}

beforeEach(() => {
  resetStore();
});

describe('unified document panel — kind', () => {
  it('open() defaults to PDF (pre-EPUB callers unchanged)', () => {
    usePdfPanelStore.getState().open(PDF_ID);
    expect(usePdfPanelStore.getState().expandedBlockId).toBe(PDF_ID);
    expect(usePdfPanelStore.getState().expandedBlockKind).toBe('PDF');
  });

  it('opening EPUB replaces an open PDF (one active document)', () => {
    usePdfPanelStore.getState().open(PDF_ID);
    usePdfPanelStore.getState().open(EPUB_ID, 'EPUB');
    const state = usePdfPanelStore.getState();
    expect(state.expandedBlockId).toBe(EPUB_ID);
    expect(state.expandedBlockKind).toBe('EPUB');
  });

  it('opening PDF replaces an open EPUB and clears its progress', () => {
    usePdfPanelStore.getState().open(EPUB_ID, 'EPUB');
    usePdfPanelStore.getState().setEpubLocation('epubcfi(/6/2)');
    usePdfPanelStore.getState().open(PDF_ID);
    const state = usePdfPanelStore.getState();
    expect(state.expandedBlockKind).toBe('PDF');
    expect(state.epubLocation).toBeNull();
  });

  it('close() clears id, kind and progress (fresh opens start clean)', () => {
    usePdfPanelStore.getState().open(EPUB_ID, 'EPUB');
    usePdfPanelStore.getState().setEpubLocation('epubcfi(/6/2)');
    usePdfPanelStore.getState().close();
    const state = usePdfPanelStore.getState();
    expect(state.expandedBlockId).toBeNull();
    expect(state.expandedBlockKind).toBeNull();
    expect(state.epubLocation).toBeNull();
  });

  it('bindLesson resets kind and progress (per-lesson isolation)', () => {
    usePdfPanelStore.getState().bindLesson(7);
    usePdfPanelStore.getState().open(EPUB_ID, 'EPUB');
    usePdfPanelStore.getState().setEpubLocation('epubcfi(/6/2)');
    usePdfPanelStore.getState().bindLesson(8);
    const state = usePdfPanelStore.getState();
    expect(state.expandedBlockId).toBeNull();
    expect(state.expandedBlockKind).toBeNull();
    expect(state.epubLocation).toBeNull();
  });

  it('reopening the same EPUB keeps its mirrored progress', () => {
    usePdfPanelStore.getState().open(EPUB_ID, 'EPUB');
    usePdfPanelStore.getState().setEpubLocation('epubcfi(/6/2)');
    usePdfPanelStore.getState().open(EPUB_ID, 'EPUB');
    expect(usePdfPanelStore.getState().epubLocation).toBe('epubcfi(/6/2)');
  });
});

describe('unified document panel — personal progress mirror', () => {
  it('setEpubLocation mirrors progress only for an open EPUB', () => {
    // Closed panel: parked viewers must never write progress.
    usePdfPanelStore.getState().setEpubLocation('epubcfi(/6/2)');
    expect(usePdfPanelStore.getState().epubLocation).toBeNull();
    // Open PDF: same guard (a late event from a replaced book).
    usePdfPanelStore.getState().open(PDF_ID);
    usePdfPanelStore.getState().setEpubLocation('epubcfi(/6/2)');
    expect(usePdfPanelStore.getState().epubLocation).toBeNull();
    // Open EPUB: mirrored.
    usePdfPanelStore.getState().open(EPUB_ID, 'EPUB');
    usePdfPanelStore.getState().setEpubLocation('epubcfi(/6/2)');
    expect(usePdfPanelStore.getState().epubLocation).toBe('epubcfi(/6/2)');
  });

  it('overlong and blank locations normalize to null (backend cap 2048)', () => {
    usePdfPanelStore.getState().open(EPUB_ID, 'EPUB');
    usePdfPanelStore.getState().setEpubLocation('x'.repeat(2049));
    expect(usePdfPanelStore.getState().epubLocation).toBeNull();
    usePdfPanelStore.getState().setEpubLocation('');
    expect(usePdfPanelStore.getState().epubLocation).toBeNull();
    usePdfPanelStore.getState().setEpubLocation(null);
    expect(usePdfPanelStore.getState().epubLocation).toBeNull();
  });

  it('an identical location is a no-op (no subscriber churn)', () => {
    usePdfPanelStore.getState().open(EPUB_ID, 'EPUB');
    usePdfPanelStore.getState().setEpubLocation('epubcfi(/6/2)');
    const before = usePdfPanelStore.getState();
    usePdfPanelStore.getState().setEpubLocation('epubcfi(/6/2)');
    expect(usePdfPanelStore.getState()).toBe(before);
  });

  it('progress never reaches localStorage (server truth only)', () => {
    usePdfPanelStore.getState().bindLesson(7);
    usePdfPanelStore.getState().open(EPUB_ID, 'EPUB');
    usePdfPanelStore.getState().setEpubLocation('epubcfi(/6/2)');
    const raw = localStorage.getItem('schoolpoint:lesson-pdf-panel:7');
    expect(raw).not.toContain('epubcfi');
    expect(raw).not.toContain('EPUB');
  });

  it('isDocumentPanelKind guards the kind union', () => {
    expect(isDocumentPanelKind('PDF')).toBe(true);
    expect(isDocumentPanelKind('EPUB')).toBe(true);
    expect(isDocumentPanelKind(null)).toBe(false);
    expect(isDocumentPanelKind('DOC')).toBe(false);
  });
});
