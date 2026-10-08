import { create } from 'zustand';

/**
 * Expanded PDF panel state (ephemeral UI state, never document state).
 *
 * Exactly one PDF block per lesson can be expanded at a time: `open()`
 * replaces the previous `expandedBlockId` (the previous panel collapses).
 * `dock` selects the panel placement (LEFT / RIGHT / TOP).
 *
 * Persistence (localStorage, per lesson) stores ONLY `{ expandedBlockId,
 * dock }` — plain data, never DOM references (`panelEl` is runtime-only and
 * is excluded by explicit field selection in `persist()`). `isMaximized`
 * (panel takeover of the whole editor area) and `isCollapsed` (header-only
 * strip, content hidden) are likewise presentation-only and intentionally NOT
 * persisted: after reload the panel reopens in the normal split state.
 * Nothing here touches `editorStore`, so expand/collapse/dock/maximize never
 * bump `revision` and never trigger autosave.
 *
 * Visual modes (mutually exclusive `isMaximized` / `isCollapsed`):
 * - NORMAL:    isMaximized = false, isCollapsed = false → panel ~40%.
 * - MAXIMIZED: isMaximized = true,  isCollapsed = false → panel 100%.
 * - COLLAPSED: isMaximized = false, isCollapsed = true  → header only.
 * `isMaximized = true && isCollapsed = true` must never exist: every writer
 * that sets one flag clears the other (see `setMaximized`, `setCollapsed`,
 * `collapsePanel`, `expandPanel`, `toggleMaximized`).
 */

export type PdfPanelDock = 'LEFT' | 'RIGHT' | 'TOP';

export const DEFAULT_PDF_PANEL_DOCK: PdfPanelDock = 'RIGHT';

const STORAGE_PREFIX = 'schoolpoint:lesson-pdf-panel:';

export function pdfPanelStorageKey(lessonId: number): string {
  return `${STORAGE_PREFIX}${lessonId}`;
}

interface PersistedPdfPanel {
  expandedBlockId: string | null;
  dock: PdfPanelDock;
}

function loadPersisted(lessonId: number): PersistedPdfPanel | null {
  try {
    const raw = localStorage.getItem(pdfPanelStorageKey(lessonId));
    if (raw == null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed == null) return null;
    const { expandedBlockId, dock } = parsed as { expandedBlockId?: unknown; dock?: unknown };
    return {
      expandedBlockId: typeof expandedBlockId === 'string' ? expandedBlockId : null,
      dock: dock === 'LEFT' || dock === 'RIGHT' || dock === 'TOP' ? dock : DEFAULT_PDF_PANEL_DOCK,
    };
  } catch {
    return null;
  }
}

function persist(lessonId: number, expandedBlockId: string | null, dock: PdfPanelDock): void {
  try {
    // Explicit field selection: panelEl (DOM) must never reach storage.
    localStorage.setItem(pdfPanelStorageKey(lessonId), JSON.stringify({ expandedBlockId, dock }));
  } catch {
    /* storage full/unavailable — panel state is best-effort */
  }
}

interface PdfPanelState {
  lessonId: number | null;
  expandedBlockId: string | null;
  dock: PdfPanelDock;
  /** Portal target element owned by PdfPanelDock. Runtime-only, never persisted. */
  panelEl: HTMLDivElement | null;
  /**
   * Full-area takeover: the panel fills 100% of the editor area and the
   * canvas is removed from layout (kept mounted, `display: none` — ReactFlow
   * never remounts). Ephemeral presentation state: never persisted, reset
   * on lesson switch and on panel close. Dock-agnostic (shared header).
   */
  isMaximized: boolean;
  /**
   * Header-only strip: the dock header stays visible while the PDF content
   * area is hidden (`display: none`) and the canvas takes the freed space.
   * Presentation-only, never persisted. Mutually exclusive with `isMaximized`.
   */
  isCollapsed: boolean;
  bindLesson: (lessonId: number) => void;
  open: (blockId: string) => void;
  close: () => void;
  setDock: (dock: PdfPanelDock) => void;
  setPanelEl: (el: HTMLDivElement | null) => void;
  setMaximized: (maximized: boolean) => void;
  toggleMaximized: () => void;
  setCollapsed: (collapsed: boolean) => void;
  /** Atomic MAXIMIZED → COLLAPSED: `{ isMaximized: false, isCollapsed: true }`. */
  collapsePanel: () => void;
  /** Atomic COLLAPSED → MAXIMIZED: `{ isCollapsed: false, isMaximized: true }`. */
  expandPanel: () => void;
}

export const usePdfPanelStore = create<PdfPanelState>((set, get) => ({
  lessonId: null,
  expandedBlockId: null,
  dock: DEFAULT_PDF_PANEL_DOCK,
  panelEl: null,
  isMaximized: false,
  isCollapsed: false,
  bindLesson: (lessonId) => {
    if (get().lessonId === lessonId) return;
    const saved = loadPersisted(lessonId);
    set({
      lessonId,
      expandedBlockId: saved?.expandedBlockId ?? null,
      dock: saved?.dock ?? DEFAULT_PDF_PANEL_DOCK,
      panelEl: null,
      isMaximized: false,
      isCollapsed: false,
    });
  },
  open: (blockId) => {
    const { lessonId, dock } = get();
    // NOTE: isMaximized is intentionally kept — opening another document
    // while the panel is maximized shows it in the already-maximized panel.
    set({ expandedBlockId: blockId });
    if (lessonId != null) persist(lessonId, blockId, dock);
  },
  close: () => {
    const { lessonId, dock } = get();
    set({ expandedBlockId: null, isMaximized: false, isCollapsed: false });
    if (lessonId != null) persist(lessonId, null, dock);
  },
  setDock: (dock) => {
    const { lessonId, expandedBlockId } = get();
    set({ dock });
    if (lessonId != null) persist(lessonId, expandedBlockId, dock);
  },
  setPanelEl: (panelEl) => {
    if (get().panelEl === panelEl) return;
    set({ panelEl });
  },
  setMaximized: (isMaximized) => {
    if (get().isMaximized === isMaximized) return;
    // Maximizing always leaves COLLAPSED: MAXIMIZED excludes isCollapsed.
    set(isMaximized ? { isMaximized, isCollapsed: false } : { isMaximized });
  },
  toggleMaximized: () => {
    const next = !get().isMaximized;
    // Same invariant as setMaximized: entering MAXIMIZED clears COLLAPSED.
    set(next ? { isMaximized: next, isCollapsed: false } : { isMaximized: next });
  },
  setCollapsed: (isCollapsed) => {
    if (get().isCollapsed === isCollapsed) return;
    // Collapsing always leaves MAXIMIZED: COLLAPSED excludes isMaximized.
    set(isCollapsed ? { isCollapsed, isMaximized: false } : { isCollapsed });
  },
  collapsePanel: () => {
    set({ isMaximized: false, isCollapsed: true });
  },
  expandPanel: () => {
    set({ isCollapsed: false, isMaximized: true });
  },
}));
