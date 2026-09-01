/**
 * Draggable toolbar state persistence (client-side).
 *
 * Stores the toolbar's position, collapse/pin/dock state in localStorage
 * so that the author's layout survives page reloads. The state is purely
 * client-side: it is never sent to the backend.
 */

export type DockEdge = 'left' | 'right' | 'bottom' | 'free';

export interface ToolbarState {
  isCollapsed: boolean;
  isPinned: boolean;
  isDocked: boolean;
  dockEdge: DockEdge;
  position: { x: number; y: number };
}

export const DEFAULT_TOOLBAR_STATE: ToolbarState = {
  isCollapsed: false,
  isPinned: false,
  isDocked: false,
  dockEdge: 'left',
  position: { x: 24, y: 140 },
};

const STORAGE_KEY = 'schoolpoint:shared:editor_toolbar_state';

/**
 * Reads the stored toolbar state. Returns `DEFAULT_TOOLBAR_STATE` when
 * there is no valid saved state (missing, malformed, or out-of-range values).
 *
 * SSR-safe: returns default when `window` is unavailable.
 */
export function loadToolbarState(): ToolbarState {
  if (typeof window === 'undefined') return DEFAULT_TOOLBAR_STATE;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw == null) return DEFAULT_TOOLBAR_STATE;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed == null || Array.isArray(parsed)) {
      return DEFAULT_TOOLBAR_STATE;
    }
    const { isCollapsed, isPinned, isDocked, dockEdge, position } = parsed as Record<string, unknown>;

    if (typeof isCollapsed !== 'boolean') return DEFAULT_TOOLBAR_STATE;
    if (typeof isPinned !== 'boolean') return DEFAULT_TOOLBAR_STATE;
    if (typeof isDocked !== 'boolean') return DEFAULT_TOOLBAR_STATE;
    if (dockEdge !== 'left' && dockEdge !== 'right' && dockEdge !== 'bottom') {
      return DEFAULT_TOOLBAR_STATE;
    }
    if (
      typeof position !== 'object' ||
      position == null ||
      typeof (position as { x?: unknown }).x !== 'number' ||
      !Number.isFinite((position as { x: number }).x) ||
      typeof (position as { y?: unknown }).y !== 'number' ||
      !Number.isFinite((position as { y: number }).y)
    ) {
      return DEFAULT_TOOLBAR_STATE;
    }

    return {
      isCollapsed,
      isPinned,
      isDocked,
      dockEdge,
      position: { x: (position as { x: number }).x, y: (position as { y: number }).y },
    };
  } catch {
    return DEFAULT_TOOLBAR_STATE;
  }
}

/**
 * Persists the toolbar state to localStorage. Best-effort: swallows
 * storage errors silently.
 *
 * SSR-safe: no-ops when `window` is unavailable.
 */
export function saveToolbarState(state: ToolbarState): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage full/unavailable — state is best-effort */
  }
}
