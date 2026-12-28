import type {
  HistoryChangeResult,
  HistoryEntry,
  HistoryManagerOptions,
  HistoryPushOptions,
  HistoryState,
} from './historyTypes';

/**
 * Immutable-document history manager.
 *
 * Responsibilities:
 *  - maintain past/future stacks of document snapshots;
 *  - debounce rapid edits (typing) so one history step covers many characters;
 *  - support transactions so drag/resize gestures collapse to a single step;
 *  - clear the future stack on every new change after an undo;
 *  - never store UI state (selection, focus, save status) — only the document.
 */
export class HistoryManager<T> {
  private past: HistoryEntry<T>[] = [];
  private future: HistoryEntry<T>[] = [];
  private current: T;

  private readonly debounceMs: number;
  private readonly maxEntries: number;

  private transactionDepth = 0;
  private transactionStart: T | null = null;

  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingDebounceEntry: HistoryEntry<T> | null = null;

  constructor(initialDocument: T, options?: HistoryManagerOptions) {
    this.current = initialDocument;
    this.debounceMs = options?.debounceMs ?? 600;
    this.maxEntries = options?.maxEntries ?? 200;
  }

  /** Current observable history state (fresh arrays). */
  getState(): HistoryState<T> {
    return { past: [...this.past], future: [...this.future] };
  }

  canUndo(): boolean {
    return this.past.length > 0;
  }

  canRedo(): boolean {
    return this.future.length > 0;
  }

  /**
   * Record a new document snapshot.
   *
   * - During a transaction the snapshot is only tracked; the entry is created
   *   on {@link commitTransaction}.
   * - Debounced pushes wait for the debounce window; subsequent debounced
   *   pushes replace the pending one.
   * - Any non-debounced push immediately commits and clears `future`.
   */
  push(snapshot: T, options?: HistoryPushOptions): HistoryState<T> {
    if (this.transactionDepth > 0) {
      this.current = snapshot;
      return this.getState();
    }

    this.clearDebounceTimer();

    const entry: HistoryEntry<T> = {
      before: this.current,
      after: snapshot,
      label: options?.label,
      timestamp: Date.now(),
    };

    if (options?.debounce) {
      this.pendingDebounceEntry = entry;
      this.debounceTimer = setTimeout(() => this.commitDebounce(), this.debounceMs);
      return this.getState();
    }

    this.commitPush(entry);
    return this.getState();
  }

  undo(): HistoryChangeResult<T> {
    this.flushDebounce();
    if (this.past.length === 0) {
      return { snapshot: null, state: this.getState() };
    }
    const entry = this.past[this.past.length - 1];
    this.past = this.past.slice(0, -1);
    this.future = [...this.future, entry];
    this.current = entry.before;
    return { snapshot: entry.before, state: this.getState() };
  }

  redo(): HistoryChangeResult<T> {
    this.flushDebounce();
    if (this.future.length === 0) {
      return { snapshot: null, state: this.getState() };
    }
    const entry = this.future[this.future.length - 1];
    this.future = this.future.slice(0, -1);
    this.past = [...this.past, entry];
    this.current = entry.after;
    return { snapshot: entry.after, state: this.getState() };
  }

  /** Start a transaction. Nested calls are supported (only the outermost commits). */
  beginTransaction(): void {
    if (this.transactionDepth === 0) {
      this.transactionStart = this.current;
    }
    this.transactionDepth++;
  }

  /** End a transaction and push one history entry covering all changes made inside it. */
  commitTransaction(): HistoryState<T> {
    if (this.transactionDepth === 0) return this.getState();
    this.transactionDepth--;
    if (this.transactionDepth === 0) {
      const start = this.transactionStart;
      this.transactionStart = null;
      if (start !== null) {
        const entry: HistoryEntry<T> = {
          before: start,
          after: this.current,
          timestamp: Date.now(),
        };
        this.commitPush(entry);
      }
    }
    return this.getState();
  }

  transformSnapshots(transform: (document: T) => T): void {
    this.current = transform(this.current);
    this.past = this.past.map((entry) => ({
      ...entry,
      before: transform(entry.before),
      after: transform(entry.after),
    }));
    this.future = this.future.map((entry) => ({
      ...entry,
      before: transform(entry.before),
      after: transform(entry.after),
    }));
    if (this.pendingDebounceEntry) {
      this.pendingDebounceEntry = {
        ...this.pendingDebounceEntry,
        before: transform(this.pendingDebounceEntry.before),
        after: transform(this.pendingDebounceEntry.after),
      };
    }
    if (this.transactionStart != null) {
      this.transactionStart = transform(this.transactionStart);
    }
  }

  /** Drop all history. Safe to call on lesson/question switch. */
  clear(): HistoryState<T> {
    this.clearDebounceTimer();
    this.pendingDebounceEntry = null;
    this.past = [];
    this.future = [];
    return this.getState();
  }

  /** Reset the manager to a new initial document (lesson/question switch). */
  resetTo(document: T): HistoryState<T> {
    this.clear();
    this.current = document;
    return this.getState();
  }

  private commitDebounce(): void {
    if (this.pendingDebounceEntry) {
      this.commitPush(this.pendingDebounceEntry);
      this.pendingDebounceEntry = null;
    }
    this.debounceTimer = null;
  }

  private commitPush(entry: HistoryEntry<T>): void {
    this.past = [...this.past, entry];
    if (this.past.length > this.maxEntries) {
      this.past = this.past.slice(this.past.length - this.maxEntries);
    }
    this.future = [];
    this.current = entry.after;
  }

  private flushDebounce(): void {
    if (this.debounceTimer) {
      this.clearDebounceTimer();
      if (this.pendingDebounceEntry) {
        this.commitPush(this.pendingDebounceEntry);
        this.pendingDebounceEntry = null;
      }
    }
  }

  private clearDebounceTimer(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }
}
