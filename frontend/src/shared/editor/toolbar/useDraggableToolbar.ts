import { useCallback, useEffect, useRef, useState } from 'react';
import { loadToolbarState, saveToolbarState, DEFAULT_TOOLBAR_STATE } from './toolbarState';
import type { ToolbarState, DockEdge } from './toolbarState';

/** Viewport margin (px) — toolbar cannot be dragged closer to the edge than this. */
const EDGE_MARGIN = 16;
/** Distance (px) the pointer must move before a drag gesture starts. */
const DRAG_THRESHOLD = 5;
/** Distance (px) at which the toolbar snaps to a dock edge. */
const SNAP_DISTANCE = 60;

interface DragOrigin {
  pointerX: number;
  pointerY: number;
  toolbarX: number;
  toolbarY: number;
}

interface UseDraggableToolbarReturn {
  position: { x: number; y: number };
  isCollapsed: boolean;
  isPinned: boolean;
  isDocked: boolean;
  dockEdge: DockEdge;
  isDragging: boolean;
  dragHandleProps: {
    onPointerDown: (e: React.PointerEvent) => void;
    style: React.CSSProperties;
  };
  toggleCollapsed: () => void;
  togglePinned: () => void;
  dockTo: (edge: DockEdge) => void;
  undock: () => void;
  resetToDefault: () => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

type DockableEdge = Exclude<DockEdge, 'free'>;

function computeDockPosition(
  edge: DockableEdge,
  toolbarWidth: number,
  toolbarHeight: number,
  headerHeight: number,
): { x: number; y: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  switch (edge) {
    case 'left':
      return { x: EDGE_MARGIN, y: Math.max(headerHeight + EDGE_MARGIN, vh - toolbarHeight - EDGE_MARGIN) };
    case 'right':
      return { x: vw - toolbarWidth - EDGE_MARGIN, y: Math.max(headerHeight + EDGE_MARGIN, vh - toolbarHeight - EDGE_MARGIN) };
    case 'bottom':
      return {
        x: clamp(vw / 2 - toolbarWidth / 2, EDGE_MARGIN, vw - toolbarWidth - EDGE_MARGIN),
        y: vh - toolbarHeight - EDGE_MARGIN,
      };
  }
}

function clampPosition(
  x: number,
  y: number,
  toolbarWidth: number,
  toolbarHeight: number,
  headerHeight: number,
): { x: number; y: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  return {
    x: clamp(x, EDGE_MARGIN, vw - toolbarWidth - EDGE_MARGIN),
    y: clamp(y, headerHeight + EDGE_MARGIN, vh - toolbarHeight - EDGE_MARGIN),
  };
}

function findSnapEdge(
  x: number,
  y: number,
  toolbarWidth: number,
  toolbarHeight: number,
): DockEdge {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const centerX = x + toolbarWidth / 2;
  const centerY = y + toolbarHeight / 2;

  if (centerX < EDGE_MARGIN + SNAP_DISTANCE) return 'left';
  if (centerX > vw - EDGE_MARGIN - SNAP_DISTANCE) return 'right';
  if (centerY > vh - EDGE_MARGIN - SNAP_DISTANCE) return 'bottom';
  return 'free';
}

/**
 * Compute the docked position and edge for a toolbar at the given coordinates.
 *
 * Returns `null` when no edge is within snapping distance — the toolbar
 * should remain floating at its current position.
 */
export function snapToEdge(
  x: number,
  y: number,
  toolbarWidth: number,
  toolbarHeight: number,
  headerHeight: number,
): { position: { x: number; y: number }; edge: DockEdge } | null {
  const edge = findSnapEdge(x, y, toolbarWidth, toolbarHeight);
  if (edge === 'free') return null;
  const position = computeDockPosition(edge, toolbarWidth, toolbarHeight, headerHeight);
  return { position, edge };
}

/**
 * Draggable toolbar hook with viewport clamping, edge snapping, pinning,
 * and localStorage persistence.
 *
 * @param headerHeight  Estimated height of the editor header (px). The
 *                      toolbar cannot be dragged under it.
 * @param toolbarWidth  Measured width of the toolbar (px). Used for clamping.
 * @param toolbarHeight Measured height of the toolbar (px). Used for clamping.
 */
export function useDraggableToolbar(
  headerHeight: number,
  toolbarWidth: number,
  toolbarHeight: number,
): UseDraggableToolbarReturn {
  const [state, setState] = useState<ToolbarState>(() => {
    const loaded = loadToolbarState();
    // Boundary recovery: if saved coordinates are outside viewport, snap to
    // a safe default position so the toolbar is never lost off-screen.
    if (typeof window !== 'undefined') {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const outOfBounds =
        loaded.position.x < EDGE_MARGIN ||
        loaded.position.x > vw - toolbarWidth - EDGE_MARGIN ||
        loaded.position.y < headerHeight + EDGE_MARGIN ||
        loaded.position.y > vh - toolbarHeight - EDGE_MARGIN;
      if (outOfBounds) {
        return { ...loaded, position: DEFAULT_TOOLBAR_STATE.position };
      }
    }
    return loaded;
  });
  const [isDragging, setIsDragging] = useState(false);

  const dragOriginRef = useRef<DragOrigin | null>(null);
  const hasDraggedRef = useRef(false);
  const stateRef = useRef(state);

  // Keep ref in sync with state for use in event handlers (which capture the
  // ref, not the state value, at registration time).
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // Persist state on every change (debounced via ref pattern).
  const persistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (persistTimerRef.current !== null) clearTimeout(persistTimerRef.current);
    persistTimerRef.current = setTimeout(() => {
      persistTimerRef.current = null;
      saveToolbarState(stateRef.current);
    }, 300);
    return () => {
      if (persistTimerRef.current !== null) clearTimeout(persistTimerRef.current);
    };
  }, [state]);

  // Window resize: correct position if toolbar is outside viewport.
  useEffect(() => {
    const handleResize = (): void => {
      setState((prev) => {
        if (prev.isDocked && prev.dockEdge !== 'free') {
          const dockedPos = computeDockPosition(prev.dockEdge, toolbarWidth, toolbarHeight, headerHeight);
          return { ...prev, position: dockedPos };
        }
        const clamped = clampPosition(prev.position.x, prev.position.y, toolbarWidth, toolbarHeight, headerHeight);
        if (clamped.x !== prev.position.x || clamped.y !== prev.position.y) {
          return { ...prev, position: clamped };
        }
        return prev;
      });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [headerHeight, toolbarWidth, toolbarHeight]);

  // Pointer event handlers for drag.
  const handlePointerDown = useCallback(
    (e: React.PointerEvent): void => {
      if (stateRef.current.isPinned) return;
      // Only start drag from left button.
      if (e.button !== 0) return;

      e.preventDefault();
      e.stopPropagation();

      (e.target as HTMLElement).setPointerCapture(e.pointerId);

      dragOriginRef.current = {
        pointerX: e.clientX,
        pointerY: e.clientY,
        toolbarX: stateRef.current.position.x,
        toolbarY: stateRef.current.position.y,
      };
      hasDraggedRef.current = false;
    },
    [],
  );

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent): void => {
      const origin = dragOriginRef.current;
      if (origin == null) return;

      const dx = e.clientX - origin.pointerX;
      const dy = e.clientY - origin.pointerY;

      // Drag threshold: ignore small movements to avoid accidental drags.
      if (!hasDraggedRef.current) {
        if (Math.abs(dx) < DRAG_THRESHOLD && Math.abs(dy) < DRAG_THRESHOLD) return;
        hasDraggedRef.current = true;
        setIsDragging(true);
      }

      const newX = origin.toolbarX + dx;
      const newY = origin.toolbarY + dy;
      const clamped = clampPosition(newX, newY, toolbarWidth, toolbarHeight, headerHeight);

      setState((prev) => ({ ...prev, position: clamped, isDocked: false }));
    };

    const handlePointerUp = (): void => {
      const origin = dragOriginRef.current;
      if (origin == null) return;

      dragOriginRef.current = null;

      if (!hasDraggedRef.current) {
        // No drag occurred — this was a click. The toolbar buttons handle
        // their own click events; we just clean up.
        return;
      }

      setIsDragging(false);

      // Check for edge snap.
      setState((prev) => {
        const snapEdge = findSnapEdge(
          prev.position.x,
          prev.position.y,
          toolbarWidth,
          toolbarHeight,
        );
        if (snapEdge !== 'free') {
          const dockedPos = computeDockPosition(snapEdge, toolbarWidth, toolbarHeight, headerHeight);
          return { ...prev, position: dockedPos, isDocked: true, dockEdge: snapEdge };
        }
        return { ...prev, isDocked: false, dockEdge: 'free' };
      });
    };

    document.addEventListener('pointermove', handlePointerMove);
    document.addEventListener('pointerup', handlePointerUp);
    return () => {
      document.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerup', handlePointerUp);
    };
  }, [headerHeight, toolbarWidth, toolbarHeight]);

  const toggleCollapsed = useCallback(() => {
    setState((prev) => ({ ...prev, isCollapsed: !prev.isCollapsed }));
  }, []);

  const togglePinned = useCallback(() => {
    setState((prev) => ({ ...prev, isPinned: !prev.isPinned }));
  }, []);

  const dockTo = useCallback(
    (edge: DockEdge) => {
      if (edge === 'free') {
        setState((prev) => ({ ...prev, isDocked: false, dockEdge: 'free' }));
        return;
      }
      const dockedPos = computeDockPosition(edge, toolbarWidth, toolbarHeight, headerHeight);
      setState((prev) => ({
        ...prev,
        position: dockedPos,
        isDocked: true,
        dockEdge: edge,
        isCollapsed: false,
      }));
    },
    [headerHeight, toolbarWidth, toolbarHeight],
  );

  const undock = useCallback(() => {
    setState((prev) => ({ ...prev, isDocked: false }));
  }, []);

  const resetToDefault = useCallback(() => {
    const defaultPos = clampPosition(
      DEFAULT_TOOLBAR_STATE.position.x,
      DEFAULT_TOOLBAR_STATE.position.y,
      toolbarWidth,
      toolbarHeight,
      headerHeight,
    );
    setState({ ...DEFAULT_TOOLBAR_STATE, position: defaultPos });
  }, [headerHeight, toolbarWidth, toolbarHeight]);

  // Recalculate dock position when toolbar dimensions change.
  useEffect(() => {
    if (state.isDocked && state.dockEdge !== 'free') {
      const dockedPos = computeDockPosition(state.dockEdge, toolbarWidth, toolbarHeight, headerHeight);
      if (dockedPos.x !== state.position.x || dockedPos.y !== state.position.y) {
        setState((prev) => ({ ...prev, position: dockedPos }));
      }
    }
  }, [toolbarWidth, toolbarHeight, state.isDocked, state.dockEdge, headerHeight, state.position.x, state.position.y]);

  return {
    position: state.position,
    isCollapsed: state.isCollapsed,
    isPinned: state.isPinned,
    isDocked: state.isDocked,
    dockEdge: state.dockEdge,
    isDragging,
    dragHandleProps: {
      onPointerDown: handlePointerDown,
      style: {
        cursor: state.isPinned ? 'default' : isDragging ? 'grabbing' : 'grab',
        touchAction: 'none',
        userSelect: 'none',
      } as const,
    },
    toggleCollapsed,
    togglePinned,
    dockTo,
    undock,
    resetToDefault,
  };
}
