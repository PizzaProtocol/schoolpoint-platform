import { createWithEqualityFn } from 'zustand/traditional';
import { useStore } from 'zustand';

/**
 * Canvas tool state (Task 5 + Pencil + Eraser).
 *
 * Deliberately separated from the editor store: the active tool describes how
 * the canvas VIEWPORT reacts to pointer input (select vs hand pan vs pencil
 * drawing vs eraser), while block selection stays editor state, the viewport
 * stays React Flow state, the layout stays the localStorage overlay and the
 * document stays the source of truth for content. `temporaryPan` is the
 * transient "Space is held" flag: while it is set, the canvas behaves like
 * HAND without visually changing the active tool.
 */

export type CanvasTool = 'select' | 'hand' | 'pencil' | 'eraser';

/**
 * Eraser size presets — DIAMETER in screen pixels.
 * The radius used by the geometry algorithm is diameter / 2.
 * These are screen-space values: the visual cursor and the erase hit-zone
 * both use the same number.  At non-1× zoom the flow-space radius is
 * derived as `screenRadius / zoom` so the erased area always corresponds
 * to the visible circle.
 */
export const ERASER_SIZES = [8, 16, 32, 64] as const;
export type EraserSize = (typeof ERASER_SIZES)[number];
export const DEFAULT_ERASER_SIZE: EraserSize = 32;

/** Pencil drawing color presets (canonical #RRGGBB). */
export const PENCIL_COLORS = [
  '#5c6bc0',
  '#000000',
  '#FFFFFF',
  '#EF4444',
  '#F97316',
  '#FACC15',
  '#22C55E',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
] as const;
export type PencilColor = (typeof PENCIL_COLORS)[number];
export const DEFAULT_PENCIL_COLOR: PencilColor = '#5c6bc0';

interface CanvasToolState {
  tool: CanvasTool;
  /** True while Space is held (temporary Hand independent of the tool). */
  temporaryPan: boolean;
  /** Eraser diameter in screen pixels (one of ERASER_SIZES). */
  eraserSize: EraserSize;
  /** Pencil stroke color (one of PENCIL_COLORS). */
  pencilColor: PencilColor;
  /**
   * Monotonic counter bumped by «Сбросить вид» in the editor header. The
   * canvas listens to it and returns to the identity viewport (0, 0, zoom 1).
   * The viewport itself is never stored anywhere (not in the draft, not in
   * localStorage).
   */
  viewportResetToken: number;
  setTool: (tool: CanvasTool) => void;
  setTemporaryPan: (temporaryPan: boolean) => void;
  setEraserSize: (size: EraserSize) => void;
  setPencilColor: (color: PencilColor) => void;
  requestViewportReset: () => void;
}

export const useCanvasToolStore = createWithEqualityFn<CanvasToolState>()(
  (set) => ({
    tool: 'select',
    temporaryPan: false,
    eraserSize: DEFAULT_ERASER_SIZE,
    pencilColor: DEFAULT_PENCIL_COLOR,
    viewportResetToken: 0,
    setTool: (tool) => set({ tool }),
    setTemporaryPan: (temporaryPan) => set({ temporaryPan }),
    setEraserSize: (eraserSize) => set({ eraserSize }),
    setPencilColor: (pencilColor) => set({ pencilColor }),
    requestViewportReset: () =>
      set((state) => ({ viewportResetToken: state.viewportResetToken + 1 })),
  }),
  Object.is,
);

/** Current tool ('select' by default after opening the editor). */
export function useCanvasTool(): CanvasTool {
  return useStore(useCanvasToolStore, (state) => state.tool);
}

/** Space-held flag (temporary Hand). */
export function useCanvasTemporaryPan(): boolean {
  return useStore(useCanvasToolStore, (state) => state.temporaryPan);
}

/** Current eraser diameter in screen pixels. */
export function useEraserSize(): EraserSize {
  return useStore(useCanvasToolStore, (state) => state.eraserSize);
}

/** Current pencil stroke color. */
export function usePencilColor(): PencilColor {
  return useStore(useCanvasToolStore, (state) => state.pencilColor);
}

/** Reset-view request counter (incremented by the header button). */
export function useCanvasViewportResetToken(): number {
  return useStore(useCanvasToolStore, (state) => state.viewportResetToken);
}

/** Imperative access for window-level handlers (hotkeys, pointer logic). */
export function setCanvasTool(tool: CanvasTool): void {
  useCanvasToolStore.getState().setTool(tool);
}

export function setCanvasTemporaryPan(temporaryPan: boolean): void {
  useCanvasToolStore.getState().setTemporaryPan(temporaryPan);
}

/** Ask the canvas to reset pan to (0, 0) and zoom to 1. */
export function requestCanvasViewportReset(): void {
  useCanvasToolStore.getState().requestViewportReset();
}
