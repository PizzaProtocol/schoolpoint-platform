import { create } from 'zustand';
import { MAX_EPUB_LOCATION_LENGTH } from './types';

/**
 * Unified document panel state (PDF + EPUB, V195).
 *
 * The panel shows exactly ONE active document: opening an EPUB replaces the
 * PDF and vice versa (`open()` always sets both the id and the kind). All
 * presentation behavior — split/takeover/collapsed/dock/sizes/portal — is
 * kind-agnostic and unchanged from the PDF-only era; the historic `pdf*`
 * names (store hook, storage key, selectors) are kept so every existing
 * consumer keeps working.
 *
 * Split source of truth (ADR-012, extended to EPUB):
 * - WHICH document is expanded (`expandedBlockId` + `expandedBlockKind`):
 *   the backend per-user editor state (`lesson_editor_state`, see
 *   `hooks/useLessonEditorStateSync.ts`) — cross-device, per-user, never
 *   the shared lesson document. This store is the optimistic local mirror:
 *   `open()`/`close()` apply instantly, the sync hook persists them
 *   server-side. Legacy rows (kind NULL + pdf id) read as an open PDF.
 * - Personal EPUB reading progress (`epubLocation`, opaque CFI/href string
 *   owned by epub.js): mirrored here optimistically for instant restore and
 *   persisted to `lesson_editor_state.epub_location` by the sync hook —
 *   NEVER to the lesson document (no revision bump, no 409, no publish
 *   pollution). Belongs to the OPEN document: `close()` clears it together
 *   with the id (one slot, no history — reopening falls back to the author's
 *   `initialEpubLocation`, then to the book start).
 * - HOW the panel is shown (visual mode + `dock` placement + toolbar
 *   visibility): per-browser localStorage, co-located in one per-lesson
 *   entry (`{ dock, panelMode, toolbarHidden }`).
 *   Panel geometry is viewport-dependent presentation chrome (same layer as
 *   the `dock` precedent) — it must restore deterministically in THIS
 *   browser without waiting for (or being clobbered by) a late server
 *   snapshot, which carries no mode field by design.
 *
 * Exactly one document block per lesson can be expanded at a time: `open()`
 * replaces the previous `expandedBlockId` (the previous panel collapses).
 *
 * localStorage stores ONLY plain data (`{ dock, panelMode, toolbarHidden }`), never DOM
 * references (`panelEl` is runtime-only and is excluded by explicit field
 * selection in `persist()`). The expanded block id, its kind and the reading
 * progress are NOT stored here (server truth).
 * The toolbar visibility flag (`toolbarHidden`) is persisted in the same
 * per-lesson entry: it is viewport chrome like `dock` (a reading preference,
 * not document state), so it survives reloads and panel close/reopen.
 * Nothing here touches `editorStore`, so expand/collapse/dock/maximize and
 * reading-progress updates never bump `revision` and never trigger the
 * document autosave.
 *
 * Visual modes (mutually exclusive `isMaximized` / `isCollapsed`):
 * - NORMAL:    isMaximized = false, isCollapsed = false → panel ~40%.
 * - MAXIMIZED: isMaximized = true,  isCollapsed = false → panel 100%.
 * - COLLAPSED: isMaximized = false, isCollapsed = true  → header only.
 * `isMaximized = true && isCollapsed = true` must never exist: every writer
 * that sets one flag clears the other (see `setMaximized`, `setCollapsed`,
 * `collapsePanel`, `expandPanel`, `toggleMaximized`).
 */

/** Active document kind of the unified panel. `null` = panel closed. */
export type DocumentPanelKind = 'PDF' | 'EPUB';

export function isDocumentPanelKind(value: unknown): value is DocumentPanelKind {
  return value === 'PDF' || value === 'EPUB';
}

export type PdfPanelDock = 'LEFT' | 'RIGHT' | 'TOP';

/**
 * EPUB reader theme preference (reader display chrome, the zoom precedent —
 * never the lesson document, never the server). `app` follows the
 * SchoolPoint app theme, `original` keeps the author's book styles.
 */
export type EpubThemeMode = 'app' | 'original';

export const DEFAULT_EPUB_THEME_MODE: EpubThemeMode = 'app';

export function isEpubThemeMode(value: unknown): value is EpubThemeMode {
  return value === 'app' || value === 'original';
}

/** Normalize a stored value (legacy entries predate the flag) to a mode. */
export function parseEpubThemeMode(value: unknown): EpubThemeMode {
  return isEpubThemeMode(value) ? value : DEFAULT_EPUB_THEME_MODE;
}

/**
 * Persisted visual mode of the PDF panel. Derived from (and only from) the
 * mutually exclusive `isMaximized` / `isCollapsed` flags — there is no second
 * mode source; `panelModeOf` is the single derivation point.
 */
export type PdfPanelMode = 'normal' | 'maximized' | 'collapsed';

export const DEFAULT_PDF_PANEL_DOCK: PdfPanelDock = 'RIGHT';

export const DEFAULT_PDF_PANEL_MODE: PdfPanelMode = 'normal';

const STORAGE_PREFIX = 'schoolpoint:lesson-pdf-panel:';

export function pdfPanelStorageKey(lessonId: number): string {
  return `${STORAGE_PREFIX}${lessonId}`;
}

interface PersistedPdfPanel {
  dock: PdfPanelDock;
  panelMode: PdfPanelMode;
  /**
   * Toolbar visibility preference. Optional on read (legacy entries predate
   * it and default to visible); always written.
   */
  toolbarHidden?: boolean;
  /**
   * EPUB reader theme preference. Optional on read (legacy entries predate
   * it and default to `app`); always written.
   */
  epubThemeMode?: EpubThemeMode;
}

/** Single derivation of the persisted mode from the live flags. */
function panelModeOf(isMaximized: boolean, isCollapsed: boolean): PdfPanelMode {
  if (isMaximized) return 'maximized';
  if (isCollapsed) return 'collapsed';
  return 'normal';
}

function isPdfPanelMode(value: unknown): value is PdfPanelMode {
  return value === 'normal' || value === 'maximized' || value === 'collapsed';
}

function loadPersisted(lessonId: number): PersistedPdfPanel | null {
  try {
    const raw = localStorage.getItem(pdfPanelStorageKey(lessonId));
    if (raw == null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed == null) return null;
    // Legacy entries stored `{ expandedBlockId, dock }` — the expanded id is
    // deliberately ignored now (server is the source of truth); the dock
    // placement survives the upgrade untouched. Entries written before the
    // visual mode existed carry no `panelMode` and default to NORMAL (the
    // previous post-reload behavior, so no lesson visually jumps on upgrade).
    // Entries written before the toolbar flag existed carry no
    // `toolbarHidden` and default to visible (same no-jump rule).
    const { dock, panelMode, toolbarHidden, epubThemeMode } = parsed as {
      dock?: unknown;
      panelMode?: unknown;
      toolbarHidden?: unknown;
      epubThemeMode?: unknown;
    };
    return {
      dock: dock === 'LEFT' || dock === 'RIGHT' || dock === 'TOP' ? dock : DEFAULT_PDF_PANEL_DOCK,
      panelMode: isPdfPanelMode(panelMode) ? panelMode : DEFAULT_PDF_PANEL_MODE,
      toolbarHidden: toolbarHidden === true,
      epubThemeMode: parseEpubThemeMode(epubThemeMode),
    };
  } catch {
    return null;
  }
}

function persist(
  lessonId: number,
  dock: PdfPanelDock,
  panelMode: PdfPanelMode,
  toolbarHidden: boolean,
  epubThemeMode: EpubThemeMode,
): void {
  try {
    // Explicit field selection: panelEl (DOM) must never reach storage.
    // The expanded block id is NOT stored here (server truth).
    localStorage.setItem(
      pdfPanelStorageKey(lessonId),
      JSON.stringify({ dock, panelMode, toolbarHidden, epubThemeMode }),
    );
  } catch {
    /* storage full/unavailable — panel state is best-effort */
  }
}

/** Persists the CURRENT flags-derived mode for the bound lesson (no-op pre-bind). */
function persistCurrentMode(
  lessonId: number | null,
  isMaximized: boolean,
  isCollapsed: boolean,
  dock: PdfPanelDock,
  toolbarHidden: boolean,
  epubThemeMode: EpubThemeMode,
): void {
  if (lessonId == null) return;
  persist(lessonId, dock, panelModeOf(isMaximized, isCollapsed), toolbarHidden, epubThemeMode);
}

export interface PdfPanelState {
  lessonId: number | null;
  expandedBlockId: string | null;
  /**
   * Kind of the expanded document (`null` = panel closed). Legacy server
   * rows carry no kind — the sync hook derives `PDF` from a present pdf id.
   */
  expandedBlockKind: DocumentPanelKind | null;
  /**
   * Optimistic mirror of the personal EPUB reading progress for the OPEN
   * document (opaque epub.js location: CFI/href). Server truth is
   * `lesson_editor_state.epub_location` (sync hook persists it, debounced);
   * `null` = no saved progress (restore falls back to the author's
   * `initialEpubLocation`, then to the book start). Cleared on `close()`,
   * document switch and `bindLesson` — it belongs to the open document.
   * Never persisted to localStorage, never enters the lesson document.
   */
  epubLocation: string | null;
  dock: PdfPanelDock;
  /** Portal target element owned by PdfPanelDock. Runtime-only, never persisted. */
  panelEl: HTMLDivElement | null;
  /**
   * Last server-sync failure for the expanded id (null = in sync). Set by
   * `useLessonEditorStateSync`; the next toggle clears it and retries with
   * the latest value. Ephemeral UI state, never persisted.
   */
  syncError: string | null;
  /**
   * Full-area takeover: the panel fills 100% of the editor area and the
   * canvas is removed from layout (kept mounted, `display: none` — ReactFlow
   * never remounts). Persisted per lesson (`panelMode: 'maximized'`) and
   * restored on `bindLesson`; reset on panel close. Dock-agnostic (shared
   * header).
   */
  isMaximized: boolean;
  /**
   * Header-only strip: the dock header stays visible while the PDF content
   * area is hidden (`display: none`) and the canvas takes the freed space.
   * Persisted per lesson (`panelMode: 'collapsed'`). Mutually exclusive with
   * `isMaximized`.
   */
  isCollapsed: boolean;
  /**
   * Toolbar visibility preference: hiding the `PdfToolbar` row collapses the
   * panel chrome upward and the viewer flex-fills the freed space — the PDF
   * runtime (page, zoom, tool, mode, annotations, fields) is untouched, so
   * showing it again restores the exact working state. Orthogonal to the
   * visual mode (applies in NORMAL and MAXIMIZED alike; inert while the dock
   * is unmounted in COLLAPSED). Persisted per lesson (`toolbarHidden`),
   * survives panel close/reopen; legacy entries default to visible.
   */
  isToolbarHidden: boolean;
  /**
   * EPUB reader theme preference (`app` follows the SchoolPoint app theme,
   * `original` keeps the author's book styles). Reader display chrome like
   * `toolbarHidden`: persisted per lesson in localStorage, survives panel
   * close/reopen and reloads; legacy entries default to `app`. Never enters
   * the lesson document or the server editor state.
   */
  epubThemeMode: EpubThemeMode;
  bindLesson: (lessonId: number) => void;
  /**
   * Expand `blockId` as `kind` (default `PDF` — every pre-EPUB caller keeps
   * working unchanged). Replaces any previously expanded document (one
   * active document). Reopening the SAME epub document keeps its mirrored
   * progress; switching documents clears it (it belongs to the open doc).
   */
  open: (blockId: string, kind?: DocumentPanelKind) => void;
  close: () => void;
  /**
   * Mirror a personal EPUB reading position for the OPEN epub document.
   * No-op unless the panel currently holds an EPUB (a parked/closed viewer
   * must never overwrite the open document's progress). Overlong or blank
   * values are normalized to `null` (backend cap 2048). Never bumps
   * `revision`; persistence is owned by `useLessonEditorStateSync`.
   */
  setEpubLocation: (location: string | null) => void;
  setDock: (dock: PdfPanelDock) => void;
  setPanelEl: (el: HTMLDivElement | null) => void;
  setSyncError: (error: string | null) => void;
  setMaximized: (maximized: boolean) => void;
  toggleMaximized: () => void;
  setCollapsed: (collapsed: boolean) => void;
  /** Atomic MAXIMIZED → COLLAPSED: `{ isMaximized: false, isCollapsed: true }`. */
  collapsePanel: () => void;
  /** Atomic COLLAPSED → MAXIMIZED: `{ isCollapsed: false, isMaximized: true }`. */
  expandPanel: () => void;
  /** Flips toolbar visibility (persisted per lesson, never touches the runtime). */
  toggleToolbarHidden: () => void;
  /** Sets the EPUB reader theme preference (persisted per lesson, applied live). */
  setEpubThemeMode: (mode: EpubThemeMode) => void;
}

/**
 * Full-area takeover predicate — the SINGLE derivation point shared by
 * `LessonEditor` (which removes the canvas wrapper from layout) and
 * `PinnedAudioArea` (which widens the band to every AUDIO block while the
 * canvas nodes are unreachable). Kind-agnostic: takeover holds for an open
 * PDF or EPUB alike. Usable directly as a zustand selector.
 * (Historic name kept — every consumer stays untouched.)
 */
export function isPdfTakeover(
  state: Pick<PdfPanelState, 'expandedBlockId' | 'isMaximized' | 'isCollapsed'>,
): boolean {
  return state.expandedBlockId != null && state.isMaximized && !state.isCollapsed;
}

/**
 * Docked-panel predicate — the SINGLE derivation point for "the document
 * viewer lives in `PdfPanelDock`": expanded AND not collapsed. In COLLAPSED the
 * dock is not mounted at all — the block renders as an ordinary compact
 * canvas node (tight in-chain adjacency, no panel strip), while the viewer
 * runtime parks invisibly through the transplant fallback. Kind-agnostic
 * (PDF or EPUB). Usable directly as a zustand selector.
 * (Historic name kept — every consumer stays untouched.)
 */
export function isPdfDocked(
  state: Pick<PdfPanelState, 'expandedBlockId' | 'isCollapsed'>,
): boolean {
  return state.expandedBlockId != null && !state.isCollapsed;
}

export const usePdfPanelStore = create<PdfPanelState>((set, get) => ({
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
  epubThemeMode: DEFAULT_EPUB_THEME_MODE,
  bindLesson: (lessonId) => {
    if (get().lessonId === lessonId) return;
    const saved = loadPersisted(lessonId);
    const dock = saved?.dock ?? DEFAULT_PDF_PANEL_DOCK;
    const panelMode = saved?.panelMode ?? DEFAULT_PDF_PANEL_MODE;
    const toolbarHidden = saved?.toolbarHidden ?? false;
    const epubThemeMode = saved?.epubThemeMode ?? DEFAULT_EPUB_THEME_MODE;
    set({
      lessonId,
      expandedBlockId: null,
      expandedBlockKind: null,
      epubLocation: null,
      dock,
      panelEl: null,
      // The stored visual mode applies immediately (the panel itself renders
      // only once the server editor-state restores `expandedBlockId`, and
      // `open()` never touches the flags — so a late server id can never
      // clobber the mode, and a user toggle before hydration wins by simply
      // overwriting these flags + the stored value synchronously).
      isMaximized: panelMode === 'maximized',
      isCollapsed: panelMode === 'collapsed',
      isToolbarHidden: toolbarHidden,
      epubThemeMode,
      syncError: null,
    });
    // One-way migration of legacy entries: the expanded id now lives on the
    // server, dock placement and (when present) the visual mode survive.
    persist(lessonId, dock, panelMode, toolbarHidden, epubThemeMode);
  },
  open: (blockId, kind = 'PDF') => {
    // NOTE: isMaximized is intentionally kept — opening another document
    // while the panel is maximized shows it in the already-maximized panel.
    // Server persistence is owned by `useLessonEditorStateSync` (subscribed
    // to this store), never by this action directly. The reading progress
    // belongs to the open document: reopening the same EPUB keeps it,
    // switching documents (or kinds) clears it.
    const prev = get();
    const sameEpub =
      kind === 'EPUB' && prev.expandedBlockKind === 'EPUB' && prev.expandedBlockId === blockId;
    set({ expandedBlockId: blockId, expandedBlockKind: kind, epubLocation: sameEpub ? prev.epubLocation : null });
  },
  close: () => {
    // A fully closed panel forgets its mode AND its reading progress: the
    // next fresh open starts in the normal split (reopening a maximized view
    // is an explicit toggle), and the next EPUB open restores from the
    // author's initial position (the server clears the progress slot on
    // close as well — one slot, no history).
    // The toolbar preference survives close (viewport chrome like `dock`).
    set({ expandedBlockId: null, expandedBlockKind: null, epubLocation: null, isMaximized: false, isCollapsed: false });
    const { lessonId, dock, isToolbarHidden, epubThemeMode } = get();
    if (lessonId != null) persist(lessonId, dock, DEFAULT_PDF_PANEL_MODE, isToolbarHidden, epubThemeMode);
  },
  setEpubLocation: (location) => {
    const prev = get();
    // Parked/closed viewers must never overwrite the open document's
    // progress (late `relocated` events from a replaced book, or a viewer
    // parking invisibly after its document was closed).
    if (prev.expandedBlockKind !== 'EPUB' || prev.expandedBlockId == null) return;
    const normalized =
      typeof location === 'string' && location.length > 0 && location.length <= MAX_EPUB_LOCATION_LENGTH
        ? location
        : null;
    if (prev.epubLocation === normalized) return;
    set({ epubLocation: normalized });
  },
  setDock: (dock) => {
    const { lessonId } = get();
    set({ dock });
    if (lessonId == null) return;
    const after = get();
    persist(
      lessonId,
      dock,
      panelModeOf(after.isMaximized, after.isCollapsed),
      after.isToolbarHidden,
      after.epubThemeMode,
    );
  },
  setPanelEl: (panelEl) => {
    if (get().panelEl === panelEl) return;
    set({ panelEl });
  },
  setSyncError: (syncError) => {
    if (get().syncError === syncError) return;
    set({ syncError });
  },
  setMaximized: (isMaximized) => {
    if (get().isMaximized === isMaximized) return;
    // Maximizing always leaves COLLAPSED: MAXIMIZED excludes isCollapsed.
    set(isMaximized ? { isMaximized, isCollapsed: false } : { isMaximized });
    const after = get();
    persistCurrentMode(
      after.lessonId,
      after.isMaximized,
      after.isCollapsed,
      after.dock,
      after.isToolbarHidden,
      after.epubThemeMode,
    );
  },
  toggleMaximized: () => {
    const next = !get().isMaximized;
    // Same invariant as setMaximized: entering MAXIMIZED clears COLLAPSED.
    set(next ? { isMaximized: next, isCollapsed: false } : { isMaximized: next });
    const after = get();
    persistCurrentMode(
      after.lessonId,
      after.isMaximized,
      after.isCollapsed,
      after.dock,
      after.isToolbarHidden,
      after.epubThemeMode,
    );
  },
  setCollapsed: (isCollapsed) => {
    if (get().isCollapsed === isCollapsed) return;
    // Collapsing always leaves MAXIMIZED: COLLAPSED excludes isMaximized.
    set(isCollapsed ? { isCollapsed, isMaximized: false } : { isCollapsed });
    const after = get();
    persistCurrentMode(
      after.lessonId,
      after.isMaximized,
      after.isCollapsed,
      after.dock,
      after.isToolbarHidden,
      after.epubThemeMode,
    );
  },
  collapsePanel: () => {
    set({ isMaximized: false, isCollapsed: true });
    const after = get();
    persistCurrentMode(
      after.lessonId,
      after.isMaximized,
      after.isCollapsed,
      after.dock,
      after.isToolbarHidden,
      after.epubThemeMode,
    );
  },
  expandPanel: () => {
    set({ isCollapsed: false, isMaximized: true });
    const after = get();
    persistCurrentMode(
      after.lessonId,
      after.isMaximized,
      after.isCollapsed,
      after.dock,
      after.isToolbarHidden,
      after.epubThemeMode,
    );
  },
  toggleToolbarHidden: () => {
    const next = !get().isToolbarHidden;
    set({ isToolbarHidden: next });
    const after = get();
    if (after.lessonId == null) return;
    persist(after.lessonId, after.dock, panelModeOf(after.isMaximized, after.isCollapsed), next, after.epubThemeMode);
  },
  setEpubThemeMode: (mode) => {
    if (get().epubThemeMode === mode) return;
    set({ epubThemeMode: mode });
    const after = get();
    if (after.lessonId == null) return;
    persist(
      after.lessonId,
      after.dock,
      panelModeOf(after.isMaximized, after.isCollapsed),
      after.isToolbarHidden,
      after.epubThemeMode,
    );
  },
}));
