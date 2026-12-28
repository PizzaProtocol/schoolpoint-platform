import { useCallback, useRef, useState } from 'react';
import { HistoryManager } from './HistoryManager';
import type { HistoryPushOptions, HistoryState, HistoryManagerOptions, HistoryChangeResult } from './historyTypes';

export interface UseHistoryOptions<T> extends HistoryManagerOptions {
  /** Called when undo/redo produces a new snapshot. */
  onChange?: (snapshot: T, source: 'undo' | 'redo') => void;
}

export interface UseHistoryResult<T> {
  /** Observable history stacks. */
  state: HistoryState<T>;
  /** Whether undo is available. */
  canUndo: boolean;
  /** Whether redo is available. */
  canRedo: boolean;
  /** Record a new document snapshot. */
  push: (snapshot: T, options?: HistoryPushOptions) => void;
  /** Restore the previous snapshot. */
  undo: () => T | null;
  /** Restore the next snapshot after an undo. */
  redo: () => T | null;
  /** Drop all history. */
  clear: () => void;
  /** Reset to a new initial document (e.g. lesson/question switch). Drops all history. */
  resetTo: (document: T) => void;
  /** Begin a transaction (drag/resize). */
  beginTransaction: () => void;
  /** Commit a transaction as a single history step. */
  commitTransaction: () => void;
  /**
   * Apply an ID-map/transform to every stored snapshot (current, past, future)
   * without changing stack structure — used after server ID reconciliation.
   */
  transform?: (transform: (document: T) => T) => void;
}

/**
 * React hook over {@link HistoryManager}.
 *
 * The manager instance is stable for the lifetime of the hook. The hook
 * exposes observable history state for UI buttons and debounced/transactional
 * push semantics for the consuming editor store.
 */
export function useHistory<T>(initialDocument: T, options?: UseHistoryOptions<T>): UseHistoryResult<T> {
  const managerRef = useRef(new HistoryManager<T>(initialDocument, options));
  const [state, setState] = useState<HistoryState<T>>({ past: [], future: [] });

  const sync = useCallback(() => {
    setState(managerRef.current.getState());
  }, []);

  const push = useCallback(
    (snapshot: T, pushOptions?: HistoryPushOptions) => {
      managerRef.current.push(snapshot, pushOptions);
      sync();
    },
    [sync],
  );

  const applyChange = useCallback(
    (result: HistoryChangeResult<T>, source: 'undo' | 'redo') => {
      sync();
      if (result.snapshot != null) {
        options?.onChange?.(result.snapshot, source);
      }
      return result.snapshot;
    },
    [sync],
  );

  const undo = useCallback(() => {
    return applyChange(managerRef.current.undo(), 'undo');
  }, [applyChange]);

  const redo = useCallback(() => {
    return applyChange(managerRef.current.redo(), 'redo');
  }, [applyChange]);

  const clear = useCallback(() => {
    managerRef.current.clear();
    sync();
  }, [sync]);

  const resetTo = useCallback((document: T) => {
    managerRef.current.resetTo(document);
    sync();
  }, [sync]);

  const beginTransaction = useCallback(() => {
    managerRef.current.beginTransaction();
  }, []);

  const commitTransaction = useCallback(() => {
    managerRef.current.commitTransaction();
    sync();
  }, [sync]);

  const transform = useCallback((transformFn: (document: T) => T) => {
    managerRef.current.transformSnapshots(transformFn);
    sync();
  }, [sync]);

  return {
    state,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    push,
    undo,
    redo,
    clear,
    resetTo,
    beginTransaction,
    commitTransaction,
    transform,
  };
}
