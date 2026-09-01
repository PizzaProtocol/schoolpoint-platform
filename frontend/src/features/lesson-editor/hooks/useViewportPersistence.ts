import { useCallback, useEffect, useRef } from 'react';
import type { ReactFlowInstance } from '@xyflow/react';
import type { Viewport } from '@xyflow/react';
import { loadViewport, saveViewport } from '../model/viewportPersistence';

const DEBOUNCE_MS = 400;

/**
 * Persists the canvas viewport (x, y, zoom) to localStorage per lesson.
 *
 * On mount, restores a previously saved viewport or falls back to the
 * provided centering function (typically `reactFlow.fitView()`).
 *
 * On every viewport change end (pan/zoom gesture complete), debounces a
 * write to localStorage so that rapid pan/zoom frames do not cause
 * excessive I/O.
 *
 * @param lessonId  Current lesson ID — scopes the storage key.
 * @param reactFlow ReactFlow imperative handle for viewport manipulation.
 * @param defaultCenteringFn  Called when no saved viewport exists (fit to view).
 * @returns An `onMoveEnd` handler to pass to `<ReactFlow>`.
 */
export function useViewportPersistence(
  lessonId: number | string,
  reactFlow: ReactFlowInstance,
  defaultCenteringFn: () => void,
): {
  onMoveEnd: (event: MouseEvent | TouchEvent | null, viewport: Viewport) => void;
  restoreSavedViewport: () => void;
} {
  const lessonIdRef = useRef(lessonId);
  useEffect(() => {
    lessonIdRef.current = lessonId;
  }, [lessonId]);

  // Debounce timer — kept in a ref so the callback always sees the latest ID
  // without needing to re-create the debounce on lessonId changes.
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flushDebounce = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // Cleanup on unmount: cancel any pending write.
  useEffect(() => () => flushDebounce(), [flushDebounce]);

  /**
   * Attempt to restore the saved viewport. Called once after React Flow has
   * measured all nodes. Returns `true` if a viewport was restored (caller
   * should skip the default fitView), `false` otherwise.
   */
  const restoreSavedViewport = useCallback(() => {
    const saved = loadViewport(lessonIdRef.current);
    if (saved != null) {
      reactFlow.setViewport(saved, { duration: 0 });
      return true;
    }
    defaultCenteringFn();
    return false;
  }, [reactFlow, defaultCenteringFn]);

  /**
   * Handle the end of a pan/zoom gesture. Debounces a write so that
   * rapid-fire frames do not flood localStorage.
   */
  const handleMoveEnd = useCallback(
    (_event: MouseEvent | TouchEvent | null, viewport: Viewport): void => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        saveViewport(lessonIdRef.current, {
          x: viewport.x,
          y: viewport.y,
          zoom: viewport.zoom,
        });
      }, DEBOUNCE_MS);
    },
    [],
  );

  // Immediately persist viewport when lesson changes (so the last lesson's
  // final viewport is saved before navigating away).
  useEffect(() => {
    return () => {
      flushDebounce();
    };
  }, [lessonId, flushDebounce]);

  return { onMoveEnd: handleMoveEnd, restoreSavedViewport };
}
