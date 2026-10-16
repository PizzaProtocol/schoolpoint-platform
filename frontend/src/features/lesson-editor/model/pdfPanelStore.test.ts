import { beforeEach, describe, expect, it } from 'vitest';

import {
  DEFAULT_PDF_PANEL_DOCK,
  pdfPanelStorageKey,
  usePdfPanelStore,
} from './pdfPanelStore';

/**
 * PREPARED, NOT RUN (verification scope forbids test execution):
 * `npx vitest run src/features/lesson-editor/model/pdfPanelStore.test.ts`.
 *
 * Visual panel mode persistence: `bindLesson` restores the stored mode,
 * toggles persist it, `close()` forgets it, legacy/modeless/garbage entries
 * fall back safely, lessons stay isolated.
 */

function resetStore(): void {
  localStorage.clear();
  usePdfPanelStore.setState({
    lessonId: null,
    expandedBlockId: null,
    dock: DEFAULT_PDF_PANEL_DOCK,
    panelEl: null,
    syncError: null,
    isMaximized: false,
    isCollapsed: false,
    isToolbarHidden: false,
    epubThemeMode: 'app',
  });
}

function storedMode(lessonId: number): unknown {
  const raw = localStorage.getItem(pdfPanelStorageKey(lessonId));
  if (raw == null) return undefined;
  return (JSON.parse(raw) as { panelMode?: unknown }).panelMode;
}

beforeEach(() => {
  resetStore();
});

describe('pdfPanelStore — visual mode restore', () => {
  it('restores a stored maximized mode on bindLesson', () => {
    localStorage.setItem(pdfPanelStorageKey(7), JSON.stringify({ dock: 'LEFT', panelMode: 'maximized' }));
    usePdfPanelStore.getState().bindLesson(7);
    const state = usePdfPanelStore.getState();
    expect(state.dock).toBe('LEFT');
    expect(state.isMaximized).toBe(true);
    expect(state.isCollapsed).toBe(false);
  });

  it('restores a stored collapsed mode on bindLesson', () => {
    localStorage.setItem(pdfPanelStorageKey(7), JSON.stringify({ dock: 'RIGHT', panelMode: 'collapsed' }));
    usePdfPanelStore.getState().bindLesson(7);
    const state = usePdfPanelStore.getState();
    expect(state.isMaximized).toBe(false);
    expect(state.isCollapsed).toBe(true);
  });

  it('defaults legacy modeless entries to normal without moving the dock', () => {
    localStorage.setItem(pdfPanelStorageKey(7), JSON.stringify({ dock: 'TOP' }));
    usePdfPanelStore.getState().bindLesson(7);
    const state = usePdfPanelStore.getState();
    expect(state.dock).toBe('TOP');
    expect(state.isMaximized).toBe(false);
    expect(state.isCollapsed).toBe(false);
    expect(storedMode(7)).toBe('normal');
  });

  it('falls back to defaults on garbage payloads', () => {
    localStorage.setItem(pdfPanelStorageKey(7), JSON.stringify({ dock: 'SIDEWAYS', panelMode: 'huge' }));
    usePdfPanelStore.getState().bindLesson(7);
    const state = usePdfPanelStore.getState();
    expect(state.dock).toBe(DEFAULT_PDF_PANEL_DOCK);
    expect(state.isMaximized).toBe(false);
    expect(state.isCollapsed).toBe(false);
    localStorage.setItem(pdfPanelStorageKey(8), '{broken json');
    usePdfPanelStore.getState().bindLesson(8);
    expect(usePdfPanelStore.getState().isMaximized).toBe(false);
    expect(usePdfPanelStore.getState().isCollapsed).toBe(false);
  });

  it('keeps lessons isolated', () => {
    localStorage.setItem(pdfPanelStorageKey(7), JSON.stringify({ dock: 'RIGHT', panelMode: 'maximized' }));
    usePdfPanelStore.getState().bindLesson(8);
    expect(usePdfPanelStore.getState().isMaximized).toBe(false);
    usePdfPanelStore.getState().bindLesson(7);
    expect(usePdfPanelStore.getState().isMaximized).toBe(true);
  });
});

describe('pdfPanelStore — visual mode persistence', () => {
  it('persists maximized on toggleMaximized', () => {
    usePdfPanelStore.getState().bindLesson(7);
    usePdfPanelStore.getState().toggleMaximized();
    expect(usePdfPanelStore.getState().isMaximized).toBe(true);
    expect(storedMode(7)).toBe('maximized');
  });

  it('persists collapsed on collapsePanel and maximized on expandPanel', () => {
    usePdfPanelStore.getState().bindLesson(7);
    usePdfPanelStore.getState().toggleMaximized();
    usePdfPanelStore.getState().collapsePanel();
    expect(usePdfPanelStore.getState().isCollapsed).toBe(true);
    expect(storedMode(7)).toBe('collapsed');
    usePdfPanelStore.getState().expandPanel();
    expect(usePdfPanelStore.getState().isMaximized).toBe(true);
    expect(storedMode(7)).toBe('maximized');
  });

  it('forgets the mode on close (fresh opens start normal)', () => {
    usePdfPanelStore.getState().bindLesson(7);
    usePdfPanelStore.getState().toggleMaximized();
    expect(storedMode(7)).toBe('maximized');
    usePdfPanelStore.getState().close();
    expect(storedMode(7)).toBe('normal');
    expect(usePdfPanelStore.getState().isMaximized).toBe(false);
  });

  it('open() preserves maximized across documents (existing behavior)', () => {
    usePdfPanelStore.getState().bindLesson(7);
    usePdfPanelStore.getState().toggleMaximized();
    usePdfPanelStore.getState().open('block-a');
    usePdfPanelStore.getState().open('block-b');
    expect(usePdfPanelStore.getState().isMaximized).toBe(true);
    expect(usePdfPanelStore.getState().expandedBlockId).toBe('block-b');
  });

  it('setDock keeps the stored mode (no downgrade)', () => {
    usePdfPanelStore.getState().bindLesson(7);
    usePdfPanelStore.getState().toggleMaximized();
    usePdfPanelStore.getState().setDock('TOP');
    const raw = JSON.parse(localStorage.getItem(pdfPanelStorageKey(7))!);
    expect(raw).toEqual({ dock: 'TOP', panelMode: 'maximized', toolbarHidden: false, epubThemeMode: 'app' });
  });

  it('never stores both flags at once', () => {
    usePdfPanelStore.getState().bindLesson(7);
    usePdfPanelStore.getState().toggleMaximized();
    usePdfPanelStore.getState().setCollapsed(true);
    const state = usePdfPanelStore.getState();
    expect(state.isMaximized).toBe(false);
    expect(state.isCollapsed).toBe(true);
    expect(storedMode(7)).toBe('collapsed');
  });
});

describe('pdfPanelStore — toolbar visibility preference', () => {
  function storedEntry(lessonId: number): Record<string, unknown> {
    return JSON.parse(localStorage.getItem(pdfPanelStorageKey(lessonId))!) as Record<string, unknown>;
  }

  it('defaults to visible (toolbar shown)', () => {
    usePdfPanelStore.getState().bindLesson(7);
    expect(usePdfPanelStore.getState().isToolbarHidden).toBe(false);
  });

  it('toggleToolbarHidden flips the flag and persists it without touching dock/mode', () => {
    usePdfPanelStore.getState().bindLesson(7);
    usePdfPanelStore.getState().toggleToolbarHidden();
    expect(usePdfPanelStore.getState().isToolbarHidden).toBe(true);
    expect(storedEntry(7)).toEqual({ dock: 'RIGHT', panelMode: 'normal', toolbarHidden: true, epubThemeMode: 'app' });
    usePdfPanelStore.getState().toggleToolbarHidden();
    expect(usePdfPanelStore.getState().isToolbarHidden).toBe(false);
    expect(storedEntry(7)).toEqual({ dock: 'RIGHT', panelMode: 'normal', toolbarHidden: false, epubThemeMode: 'app' });
  });

  it('restores a hidden toolbar on bindLesson', () => {
    localStorage.setItem(pdfPanelStorageKey(7), JSON.stringify({ dock: 'LEFT', panelMode: 'maximized', toolbarHidden: true }));
    usePdfPanelStore.getState().bindLesson(7);
    const state = usePdfPanelStore.getState();
    expect(state.isToolbarHidden).toBe(true);
    expect(state.dock).toBe('LEFT');
    expect(state.isMaximized).toBe(true);
  });

  it('defaults legacy entries without the flag to visible', () => {
    localStorage.setItem(pdfPanelStorageKey(7), JSON.stringify({ dock: 'TOP', panelMode: 'normal' }));
    usePdfPanelStore.getState().bindLesson(7);
    expect(usePdfPanelStore.getState().isToolbarHidden).toBe(false);
  });

  it('treats garbage flag values as visible', () => {
    localStorage.setItem(
      pdfPanelStorageKey(7),
      JSON.stringify({ dock: 'RIGHT', panelMode: 'normal', toolbarHidden: 'yes' }),
    );
    usePdfPanelStore.getState().bindLesson(7);
    expect(usePdfPanelStore.getState().isToolbarHidden).toBe(false);
  });

  it('close() preserves the toolbar preference (chrome like dock)', () => {
    usePdfPanelStore.getState().bindLesson(7);
    usePdfPanelStore.getState().toggleToolbarHidden();
    usePdfPanelStore.getState().close();
    expect(usePdfPanelStore.getState().isToolbarHidden).toBe(true);
    expect(storedEntry(7)).toEqual({ dock: 'RIGHT', panelMode: 'normal', toolbarHidden: true, epubThemeMode: 'app' });
  });

  it('mode toggles preserve the toolbar preference', () => {
    usePdfPanelStore.getState().bindLesson(7);
    usePdfPanelStore.getState().toggleToolbarHidden();
    usePdfPanelStore.getState().toggleMaximized();
    expect(usePdfPanelStore.getState().isToolbarHidden).toBe(true);
    expect(storedEntry(7)).toEqual({ dock: 'RIGHT', panelMode: 'maximized', toolbarHidden: true, epubThemeMode: 'app' });
  });
});
