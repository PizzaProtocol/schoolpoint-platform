import { useCallback, useEffect, useRef } from 'react';
import { useHistory } from '../../../shared/history/useHistory';
import type { PdfExerciseField } from '../model/types';
import type { PdfAnnotation } from '../model/annotationTypes';

/**
 * Shared document snapshot for form editors (PDF cards, IMAGE cards/composers).
 * Only the authored document — never UI state (selection, tools, zoom, focus).
 */
export interface EditorDocumentSnapshot {
  fields: PdfExerciseField[];
  annotations: PdfAnnotation[];
}

export interface UseEditorHistoryOptions {
  /**
   * Hotkeys and undo/redo are active only when true
   * (e.g. DESIGN mode + CONTENT_MANAGER role; the composer is always enabled).
   */
  enabled?: boolean;
  /** Applied after every undo/redo (setState + schedule persist). */
  onRestore?: (snapshot: EditorDocumentSnapshot) => void;
  /** Maximum history entries (default 200, see HistoryManager). */
  maxEntries?: number;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

function cloneSnapshot(snapshot: EditorDocumentSnapshot): EditorDocumentSnapshot {
  return structuredClone(snapshot);
}

/**
 * Cross-surface undo/redo for form editors (IMAGE + PDF cards/composers).
 *
 * Thin adapter over the shared {@link useHistory} snapshot manager: every
 * committed mutation (field add/move/resize/delete, annotation add/delete,
 * detection apply, answer change) is one history step. Tool switches, zoom,
 * selection and focus never enter the history.
 */
export function useEditorHistory(
  initialDocument: EditorDocumentSnapshot,
  options?: UseEditorHistoryOptions,
) {
  const history = useHistory<EditorDocumentSnapshot>(initialDocument, {
    maxEntries: options?.maxEntries,
  });
  // Destructure stable callbacks: the useHistory result object is a fresh
  // literal every render, so depending on it would destabilize our callbacks.
  const { push, undo: historyUndo, redo: historyRedo, resetTo, canUndo, canRedo, transform } = history;

  // Last committed/restored snapshot: identical commits (e.g. a field click
  // without movement) are skipped so undo never hits a no-op step.
  const lastRef = useRef<EditorDocumentSnapshot>(initialDocument);

  const commit = useCallback(
    (next: EditorDocumentSnapshot) => {
      const frozen = cloneSnapshot(next);
      if (JSON.stringify(frozen) !== JSON.stringify(lastRef.current)) {
        lastRef.current = frozen;
        push(frozen);
      }
    },
    [push],
  );
  const enabledRef = useRef(options?.enabled ?? true);
  useEffect(() => {
    enabledRef.current = options?.enabled ?? true;
  }, [options?.enabled]);
  const onRestoreRef = useRef(options?.onRestore);
  useEffect(() => {
    onRestoreRef.current = options?.onRestore;
  }, [options?.onRestore]);

  const applyRestore = useCallback(
    (snapshot: EditorDocumentSnapshot | null) => {
      if (snapshot) {
        lastRef.current = snapshot;
        onRestoreRef.current?.(snapshot);
      }
      return snapshot;
    },
    [],
  );

  const undo = useCallback(() => applyRestore(historyUndo()), [historyUndo, applyRestore]);
  const redo = useCallback(() => applyRestore(historyRedo()), [historyRedo, applyRestore]);
  const reset = useCallback(
    (document: EditorDocumentSnapshot) => {
      const frozen = cloneSnapshot(document);
      lastRef.current = frozen;
      resetTo(frozen);
    },
    [resetTo],
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!enabledRef.current) return;
      // Never hijack native text undo inside editable controls.
      if (isEditableTarget(e.target)) return;
      const isMeta = e.metaKey || e.ctrlKey;
      if (!isMeta || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        applyRestore(historyUndo());
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault();
        applyRestore(historyRedo());
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [historyUndo, historyRedo, applyRestore]);

  const transformSnapshots = useCallback(
    (transformFn: (document: EditorDocumentSnapshot) => EditorDocumentSnapshot) => {
      lastRef.current = transformFn(lastRef.current);
      transform?.(transformFn);
    },
    [transform],
  );

  return {
    canUndo,
    canRedo,
    commit,
    undo,
    redo,
    reset,
    transformSnapshots,
  };
}
