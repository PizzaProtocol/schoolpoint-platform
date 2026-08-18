import { useCallback, useEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useCanvasToolStore } from '../model/canvasTool';
import { useEditorStore } from '../model/editorStore';

const DOUBLE_PRESS_WINDOW_MS = 350;
const DOUBLE_PRESS_DISTANCE = 8;

/**
 * Manual double-click detection for canvas nodes (TEXT/MATH/HEADING).
 *
 * A fast double click can land its second press on the pane (React Flow
 * re-seeds the node mid-gesture), so the browser's dblclick never fires; the
 * second press on the SAME node within 350 ms is treated as the double click
 * ourselves — entering editing must not depend on the timing of React Flow's
 * internal adoption.
 *
 * The second press is NOT committed to editing at press time: it may be the
 * start of a drag (click-to-select followed by an immediate drag), which
 * would otherwise open the editor and freeze the node (`draggable: false`
 * while editing). The press only commits when it resolves as a click —
 * a pointerup with no movement beyond the distance; any pointermove beyond
 * the distance cancels the pending edit and the gesture proceeds as a drag.
 */
export function useDoublePressToEdit(blockId: string | null): (event: ReactPointerEvent<HTMLElement>) => void {
  const lastPointerDown = useRef<{ time: number; x: number; y: number } | null>(null);
  const pendingEditRef = useRef<{ x: number; y: number } | null>(null);
  const cleanupRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    return () => {
      pendingEditRef.current = null;
      cleanupRef.current();
      cleanupRef.current = () => undefined;
    };
  }, []);

  return useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      // Presses on the resize controls are a resize gesture, not a candidate
      // for the double-click-to-edit detection.
      if ((event.target as HTMLElement).closest('.react-flow__resize-control') != null) return;
      const now = performance.now();
      const prev = lastPointerDown.current;
      lastPointerDown.current = { time: now, x: event.clientX, y: event.clientY };
      const editorState = useEditorStore.getState();
      if (editorState.readOnly) return;
      const toolState = useCanvasToolStore.getState();
      if (toolState.temporaryPan) return;
      if (prev == null || now - prev.time > DOUBLE_PRESS_WINDOW_MS) return;
      if (
        Math.abs(event.clientX - prev.x) > DOUBLE_PRESS_DISTANCE ||
        Math.abs(event.clientY - prev.y) > DOUBLE_PRESS_DISTANCE
      ) {
        return;
      }
      const onMove = (move: PointerEvent): void => {
        const pending = pendingEditRef.current;
        if (pending == null) return;
        if (
          Math.abs(move.clientX - pending.x) > DOUBLE_PRESS_DISTANCE ||
          Math.abs(move.clientY - pending.y) > DOUBLE_PRESS_DISTANCE
        ) {
          pendingEditRef.current = null;
          cleanupRef.current();
        }
      };
      const onUp = (): void => {
        if (pendingEditRef.current == null) return;
        pendingEditRef.current = null;
        cleanupRef.current();
        if (blockId != null) useEditorStore.getState().focusBlock(blockId);
      };
      const onCancel = (): void => {
        pendingEditRef.current = null;
        cleanupRef.current();
      };
      cleanupRef.current();
      cleanupRef.current = () => {
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
        window.removeEventListener('pointercancel', onCancel, true);
      };
      pendingEditRef.current = { x: event.clientX, y: event.clientY };
      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onCancel, true);
    },
    [blockId],
  );
}