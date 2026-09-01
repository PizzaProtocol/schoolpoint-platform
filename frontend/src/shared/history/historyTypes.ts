/**
 * Canonical-document undo/redo history types.
 *
 * History is kept at the level of the serializable document model, never at
 * the level of visual React Flow nodes. UI state (selection, focus, save
 * status, API tokens, server timestamps) is intentionally excluded.
 */

/** A snapshot of the document that can be restored by undo/redo. */
export type DocumentSnapshot<T> = T;

/** Single history entry: a transition from one document snapshot to another. */
export interface HistoryEntry<T> {
  before: DocumentSnapshot<T>;
  after: DocumentSnapshot<T>;
  label?: string;
  timestamp: number;
}

/** Observable history stacks. */
export interface HistoryState<T> {
  past: HistoryEntry<T>[];
  future: HistoryEntry<T>[];
}

export interface HistoryPushOptions {
  /** When true, the push is deferred until {@link HistoryManager.commitTransaction}. */
  transaction?: boolean;
  /** When true, the push is debounced by the configured debounce interval. */
  debounce?: boolean;
  /** Optional human-readable label for debugging/analytics. */
  label?: string;
}

export interface HistoryManagerOptions {
  /** Debounce window for typed input (default: 600 ms). */
  debounceMs?: number;
  /** Maximum number of past entries to keep (default: 200). */
  maxEntries?: number;
}

/** Result of undo() / redo(): the snapshot to restore and the new history state. */
export interface HistoryChangeResult<T> {
  snapshot: T | null;
  state: HistoryState<T>;
}
