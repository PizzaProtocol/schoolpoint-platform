import { useEffect, useCallback } from 'react';
import type { EditorAction } from '../model/types';

interface UsePdfHistoryProps {
  dispatch: React.Dispatch<EditorAction>;
  canUndo: boolean;
  canRedo: boolean;
}

export function usePdfHistory({ dispatch, canUndo, canRedo }: UsePdfHistoryProps): void {
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      // Never hijack native text undo inside editable controls
      // (answer inputs, sidebars, search fields).
      const target = e.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (target.isContentEditable) return;
      }
      const isMeta = e.metaKey || e.ctrlKey;
      if (!isMeta) return;

      if (e.key === 'z' && !e.shiftKey && canUndo) {
        e.preventDefault();
        dispatch({ type: 'UNDO' });
      } else if ((e.key === 'z' && e.shiftKey) || e.key === 'y') {
        if (canRedo) {
          e.preventDefault();
          dispatch({ type: 'REDO' });
        }
      }
    },
    [dispatch, canUndo, canRedo]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);
}
