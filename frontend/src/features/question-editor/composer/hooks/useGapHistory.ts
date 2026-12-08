
/**
 * Undo/Redo history for QuestionComposer.
 *
 * The history stack is scoped to questionId and is usable only while the
 * dialog is open and the composer state is ready.
 */

import {
  useState,
  useCallback,
  useRef,
  useLayoutEffect,
  type RefObject,
} from 'react';

import type {
  GapHistorySnapshot,
  ComposerState,
} from '../types';

import type {
  ContentBlock,
  TextContentBlock,
  MathContentBlock,
  AnswerPlaceholderContentBlock,
  ImageContentBlock,
  PlaceholderSettings,
} from '@/features/content-studio/questions/types/Question';

import { MAX_HISTORY } from '../constants';
import { cloneHistorySnapshot } from './useQuestionComposerState';

/** Snapshot with questionId attached. */
export type GapHistorySnapshotWithId = GapHistorySnapshot & {
  questionId: string | null;
};

/** Change record for gap history. */
export type GapHistoryChange = {
  questionId: string | null;
  before: GapHistorySnapshotWithId;
  after: GapHistorySnapshotWithId;
};

/** Applies a snapshot to the composer state. */
export type SnapshotApplier = (
    snapshot: GapHistorySnapshotWithId,
    expectedQuestionId: string | null,
) => boolean;

/**
 * Deep equality check for GapHistorySnapshot content.
 * Compares all three fields by value.
 */
export function snapshotsEqual(
    a: GapHistorySnapshot,
    b: GapHistorySnapshot,
): boolean {
  try {
    if (!arraysEqual(a.contentBlocks, b.contentBlocks, blocksEqual)) {
      return false;
    }

    if (
        !recordsEqual(
            a.correctAnswersByPlaceholder,
            b.correctAnswersByPlaceholder,
            (x, y) => arraysEqual(x, y, (u, v) => u === v),
        )
    ) {
      return false;
    }

    if (
        !recordsEqual(
            a.placeholderSettings,
            b.placeholderSettings,
            settingsEqual,
        )
    ) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

export function arraysEqual<T>(
    a: T[],
    b: T[],
    itemEqual: (x: T, y: T) => boolean,
): boolean {
  if (a.length !== b.length) {
    return false;
  }

  for (let i = 0; i < a.length; i++) {
    try {
      if (!itemEqual(a[i], b[i])) {
        return false;
      }
    } catch {
      return false;
    }
  }

  return true;
}

export function recordsEqual<K extends string, V>(
    a: Record<K, V>,
    b: Record<K, V>,
    valueEqual: (x: V, y: V) => boolean,
): boolean {
  const keysA = Object.keys(a) as K[];
  const keysB = Object.keys(b) as K[];

  if (keysA.length !== keysB.length) {
    return false;
  }

  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(b, key)) {
      return false;
    }

    if (!valueEqual(a[key], b[key])) {
      return false;
    }
  }

  return true;
}

function isTextBlock(
    block: ContentBlock,
): block is TextContentBlock {
  return block.type === 'text';
}

function isMathBlock(
    block: ContentBlock,
): block is MathContentBlock {
  return block.type === 'math';
}

function isPlaceholderBlock(
    block: ContentBlock,
): block is AnswerPlaceholderContentBlock {
  return block.type === 'answer_placeholder';
}

function isImageBlock(
    block: ContentBlock,
): block is ImageContentBlock {
  return block.type === 'image';
}

export function blocksEqual(
    a: ContentBlock,
    b: ContentBlock,
): boolean {
  if (a.type !== b.type || a.id !== b.id) {
    return false;
  }

  if (isTextBlock(a) && isTextBlock(b)) {
    return a.value === b.value;
  }

  if (isMathBlock(a) && isMathBlock(b)) {
    return (
        a.latex === b.latex &&
        a.displayMode === b.displayMode
    );
  }

  if (isPlaceholderBlock(a) && isPlaceholderBlock(b)) {
    return (
        a.expectedType === b.expectedType &&
        a.sourceText === b.sourceText
    );
  }

  if (isImageBlock(a) && isImageBlock(b)) {
    return (
        a.url === b.url &&
        a.caption === b.caption
    );
  }

  return false;
}

export function settingsEqual(
    a: PlaceholderSettings,
    b: PlaceholderSettings,
): boolean {
  return (
      a.caseSensitive === b.caseSensitive &&
      a.trimWhitespace === b.trimWhitespace &&
      a.normalizeWhitespace === b.normalizeWhitespace &&
      a.normalizeYo === b.normalizeYo
  );
}

/**
 * Checks whether a snapshot can be cloned with structuredClone.
 */
export function isSnapshotClonable(
    snapshot: GapHistorySnapshot,
): boolean {
  try {
    structuredClone(snapshot);
    return true;
  } catch {
    return false;
  }
}

interface UseGapHistoryOptions {
  questionId?: string | null;
  canEdit?: boolean;
  open?: boolean;
}

interface FillGapsEditorHandle {
  resetUserEdit?: () => void;
  setMakeGapPending?: (value: boolean) => void;
}

export function useGapHistory(
    options: UseGapHistoryOptions = {},
) {
  const {
    questionId = null,
    canEdit = true,
    open = true,
  } = options;

  const historyRef = useRef<GapHistorySnapshotWithId[]>([]);
  const historyIndexRef = useRef(-1);
  const historyQuestionIdRef = useRef<string | null>(questionId);

  const currentQuestionIdRef = useRef<string | null>(questionId);
  const canEditRef = useRef(canEdit);
  const openRef = useRef(open);

  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const syncUndoRedoButtons = useCallback(() => {
    const valid =
        openRef.current &&
        canEditRef.current &&
        historyQuestionIdRef.current === currentQuestionIdRef.current;

    setCanUndo(valid && historyIndexRef.current > 0);

    setCanRedo(
        valid &&
        historyIndexRef.current >= 0 &&
        historyIndexRef.current < historyRef.current.length - 1,
    );
  }, []);

  useLayoutEffect(() => {
    const previousQuestionId = currentQuestionIdRef.current;
    const previousOpen = openRef.current;

    currentQuestionIdRef.current = questionId;
    canEditRef.current = canEdit;
    openRef.current = open;

    if (
        previousQuestionId !== questionId ||
        previousOpen !== open ||
        !open ||
        !canEdit
    ) {
      setCanUndo(false);
      setCanRedo(false);
    } else {
      syncUndoRedoButtons();
    }
  }, [questionId, canEdit, open, syncUndoRedoButtons]);

  const initializeHistory = useCallback(
      (
          initialState: ComposerState,
          targetQuestionId: string | null = currentQuestionIdRef.current,
      ): boolean => {
        if (
            !openRef.current ||
            !canEditRef.current ||
            targetQuestionId !== currentQuestionIdRef.current
        ) {
          return false;
        }

        const initialSnapshot = cloneHistorySnapshot(
            {
              contentBlocks: initialState.contentBlocks,
              correctAnswersByPlaceholder:
              initialState.correctAnswersByPlaceholder,
              placeholderSettings: initialState.placeholderSettings,
            },
            targetQuestionId,
        ) as GapHistorySnapshotWithId;

        historyQuestionIdRef.current = targetQuestionId;
        historyRef.current = [initialSnapshot];
        historyIndexRef.current = 0;

        syncUndoRedoButtons();

        return true;
      },
      [syncUndoRedoButtons],
  );

  const clearHistory = useCallback(() => {
    historyRef.current = [];
    historyIndexRef.current = -1;
    historyQuestionIdRef.current = currentQuestionIdRef.current;

    setCanUndo(false);
    setCanRedo(false);
  }, []);

  const recordChange = useCallback(
      (
          change: GapHistoryChange | null | undefined,
      ): boolean => {
        if (!change || !openRef.current || !canEditRef.current) {
          return false;
        }

        let newHistory: GapHistorySnapshotWithId[];

        try {
          const activeQuestionId = currentQuestionIdRef.current;

          if (change.questionId !== activeQuestionId) {
            return false;
          }

          if (
              change.before.questionId !== change.questionId ||
              change.after.questionId !== change.questionId
          ) {
            return false;
          }

          if (historyQuestionIdRef.current !== change.questionId) {
            return false;
          }

          const currentIndex = historyIndexRef.current;
          const currentHistory = historyRef.current;

          if (
              currentHistory.length === 0 ||
              currentIndex < 0 ||
              currentIndex >= currentHistory.length
          ) {
            return false;
          }

          const current = currentHistory[currentIndex];

          if (!current || current.questionId !== change.questionId) {
            return false;
          }

          if (
              !isSnapshotClonable(change.before) ||
              !isSnapshotClonable(change.after)
          ) {
            return false;
          }

          const before = cloneHistorySnapshot(
              change.before,
              change.questionId,
          ) as GapHistorySnapshotWithId;

          const after = cloneHistorySnapshot(
              change.after,
              change.questionId,
          ) as GapHistorySnapshotWithId;

          if (!snapshotsEqual(current, before)) {
            return false;
          }

          newHistory = currentHistory.slice(0, currentIndex + 1);

          if (currentIndex === 0) {
            newHistory[0] = before;
          }

          newHistory.push(after);

          if (newHistory.length > MAX_HISTORY) {
            newHistory = newHistory.slice(
                newHistory.length - MAX_HISTORY,
            );
          }
        } catch {
          return false;
        }

        // Commit only after all validation and cloning have succeeded.
        historyRef.current = newHistory;
        historyIndexRef.current = newHistory.length - 1;

        syncUndoRedoButtons();

        return true;
      },
      [syncUndoRedoButtons],
  );

  const recordHistorySnapshot = useCallback(
      (
          snapshot: Omit<GapHistorySnapshot, 'questionId'> & {
            questionId?: string | null;
          },
          beforeState: ComposerState,
          targetQuestionId: string | null = questionId,
      ): boolean => {
        if (
            snapshot.questionId !== undefined &&
            snapshot.questionId !== targetQuestionId
        ) {
          return false;
        }

        return recordChange({
          questionId: targetQuestionId,
          before: {
            questionId: targetQuestionId,
            contentBlocks: beforeState.contentBlocks,
            correctAnswersByPlaceholder:
            beforeState.correctAnswersByPlaceholder,
            placeholderSettings: beforeState.placeholderSettings,
          },
          after: {
            questionId: targetQuestionId,
            contentBlocks: snapshot.contentBlocks,
            correctAnswersByPlaceholder:
            snapshot.correctAnswersByPlaceholder,
            placeholderSettings: snapshot.placeholderSettings,
          },
        });
      },
      [questionId, recordChange],
  );

  const applyAtIndex = useCallback(
      (
          targetIndex: number,
          applySnapshot: SnapshotApplier,
          expectedQuestionId: string | null,
          fillGapsEditorRef: RefObject<FillGapsEditorHandle | null> | null,
      ): boolean => {
        if (
            !openRef.current ||
            !canEditRef.current ||
            currentQuestionIdRef.current !== expectedQuestionId ||
            historyQuestionIdRef.current !== expectedQuestionId
        ) {
          return false;
        }

        const snapshot = historyRef.current[targetIndex];

        if (!snapshot || snapshot.questionId !== expectedQuestionId) {
          return false;
        }

        const applied = applySnapshot(snapshot, expectedQuestionId);

        if (!applied) {
          return false;
        }

        historyIndexRef.current = targetIndex;

        syncUndoRedoButtons();

        fillGapsEditorRef?.current?.resetUserEdit?.();
        fillGapsEditorRef?.current?.setMakeGapPending?.(false);

        return true;
      },
      [syncUndoRedoButtons],
  );

  const handleUndo = useCallback(
      (
          applySnapshot: SnapshotApplier,
          fillGapsEditorRef: RefObject<FillGapsEditorHandle | null> | null,
          expectedQuestionId: string | null = questionId,
      ): boolean => {
        if (historyIndexRef.current <= 0) {
          return false;
        }

        return applyAtIndex(
            historyIndexRef.current - 1,
            applySnapshot,
            expectedQuestionId,
            fillGapsEditorRef,
        );
      },
      [questionId, applyAtIndex],
  );

  const handleRedo = useCallback(
      (
          applySnapshot: SnapshotApplier,
          fillGapsEditorRef: RefObject<FillGapsEditorHandle | null> | null,
          expectedQuestionId: string | null = questionId,
      ): boolean => {
        if (
            historyIndexRef.current >= historyRef.current.length - 1
        ) {
          return false;
        }

        return applyAtIndex(
            historyIndexRef.current + 1,
            applySnapshot,
            expectedQuestionId,
            fillGapsEditorRef,
        );
      },
      [questionId, applyAtIndex],
  );

  return {
    canUndo,
    canRedo,
    handleUndo,
    handleRedo,
    recordChange,
    recordHistorySnapshot,
    initializeHistory,
    clearHistory,
    historyRef,
    historyIndexRef,
  };
}
