/**
 * Custom hook for QuestionComposer state management.
 *
 * Provides:
 * - guarded state updates (context-bound: questionId + open + canEdit);
 * - question-scoped state initialization (edit vs create readiness);
 * - immutable history snapshots (deep-cloned, questionId-tagged);
 * - guarded Undo/Redo snapshot application;
 * - atomic history transactions (compute → record → commit).
 */

import {
  useState,
  useCallback,
  useMemo,
  useRef,
  useEffect,
  type SetStateAction,
} from 'react';

import type {
  ComposerState,
  TextSelection,
} from '../types';

import type {
  QuestionResponse,
  ContentBlock,
  AnswerPlaceholderContentBlock,
} from '@/features/content-studio/questions/types/Question';

import type {
  GapHistorySnapshotWithId,
  GapHistoryChange,
  SnapshotApplier,
} from './useGapHistory';

import {
  createEmptyState,
  parseQuestionToState,
  removeBlockFromState,
} from '../utils/contentBlocks';

import { validateComposerState } from '../utils/validation';

import { isDirectAnswerType } from '@/features/content-studio/exercises/components/questionPayload';

interface UseQuestionComposerStateOptions {
  questionId: string | null;
  existingQuestion: QuestionResponse | null;
  open?: boolean;
}

/**
 * Creates a detached copy of a value.
 * structuredClone is preferred because JSON serialization loses
 * undefined values and other supported structured data.
 */
function deepCloneValue<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }

  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Creates a detached history snapshot.
 *
 * The questionId is attached to the snapshot so that history entries
 * cannot be applied to another question.
 *
 * Exported for use by useGapHistory.
 */
export function cloneHistorySnapshot(
    snapshot: Omit<GapHistorySnapshotWithId, 'questionId'> & {
      questionId?: string | null;
    },
    questionId: string | null,
): GapHistorySnapshotWithId {
  return {
    questionId,
    contentBlocks: deepCloneValue(snapshot.contentBlocks ?? []),
    correctAnswersByPlaceholder: deepCloneValue(
        snapshot.correctAnswersByPlaceholder ?? {},
    ),
    placeholderSettings: deepCloneValue(
        snapshot.placeholderSettings ?? {},
    ),
  };
}

/**
 * Creates a history snapshot from the current composer state.
 */
export function createSnapshotFromState(
    state: ComposerState,
    questionId: string | null,
): GapHistorySnapshotWithId {
  return cloneHistorySnapshot(
      {
        contentBlocks: state.contentBlocks,
        correctAnswersByPlaceholder:
        state.correctAnswersByPlaceholder,
        placeholderSettings: state.placeholderSettings,
      },
      questionId,
  );
}

/**
 * Type for recording history changes.
 * Matches the signature of recordChange returned by useGapHistory.
 */
type HistoryChangeRecorder = (
    change: GapHistoryChange | null | undefined,
) => boolean;

export function useQuestionComposerState({
                                           questionId,
                                           existingQuestion,
                                           open = true,
                                         }: UseQuestionComposerStateOptions) {
  const isEditMode = questionId !== null;

  // ── Initial state: only parse existing question when editor is open ──
  // When initially closed, defer parsing until open becomes true.
  const [state, setStateInternal] = useState<ComposerState>(() => {
    if (
        open &&
        isEditMode &&
        existingQuestion &&
        existingQuestion.id === questionId
    ) {
      return parseQuestionToState(existingQuestion);
    }

    return createEmptyState();
  });

  const [loadedQuestionId, setLoadedQuestionId] =
      useState<string | null>(() => {
        if (
            open &&
            isEditMode &&
            existingQuestion &&
            existingQuestion.id === questionId
        ) {
          return questionId;
        }

        return null;
      });

  const [createStateInitialized, setCreateStateInitialized] =
      useState<boolean>(() => !isEditMode || !open);

  // ── Refs for synchronous access ──
  // committedStateRef is updated synchronously in setStateRaw — it is the
  // single source of truth for "what is the latest state right now".
  // It is intentionally NOT re-synced from `state` in effects to avoid
  // overwriting a fresh committed value with a stale render snapshot.
  const committedStateRef = useRef<ComposerState>(state);

  const currentQuestionIdRef = useRef<string | null>(questionId);
  const canEditRef = useRef(false);
  const openRef = useRef(open);

  // ── canEdit: includes open — closed editor is never editable ──
  const canEdit = open && (isEditMode
      ? loadedQuestionId === questionId
      : loadedQuestionId === null && createStateInitialized);

  /**
   * Keep refs synchronized with the committed React state.
   *
   * Note: `committedStateRef` is NOT updated here — it is updated
   * synchronously inside `setStateRaw` at the moment of commit. Re-writing
   * it from `state` in an effect would risk overwriting a fresh value
   * with a stale render snapshot.
   */
  useEffect(() => {
    currentQuestionIdRef.current = questionId;
    canEditRef.current = canEdit;
    openRef.current = open;
  }, [questionId, canEdit, open]);

  /**
   * Internal setter.
   *
   * This setter is reserved for initialization and controlled commits.
   * It updates `committedStateRef` synchronously BEFORE calling
   * setStateInternal, so any subsequent read via `committedStateRef.current`
   * sees the latest value within the same tick.
   */
  const setStateRaw = useCallback(
      (next: ComposerState) => {
        committedStateRef.current = next;
        setStateInternal(next);
      },
      [],
  );

  /**
   * Validates that an operation still belongs to the active question.
   */
  const isContextValid = useCallback(
      (expectedQuestionId: string | null): boolean => {
        return (
            openRef.current &&
            canEditRef.current &&
            currentQuestionIdRef.current === expectedQuestionId
        );
      },
      [],
  );

  const [textSelection, setTextSelection] =
      useState<TextSelection | null>(null);

  const savedTextSelectionRef =
      useRef<TextSelection | null>(null);

  /**
   * Initializes or resets the composer when the question changes.
   *
   * Respects `open`: when the editor is closed, no state transition occurs.
   * This prevents the editor from loading a question in the background
   * and avoids race conditions with dialog open/close cycles.
   */
  useEffect(() => {
    if (!open) {
      return;
    }

    if (isEditMode) {
      if (createStateInitialized) {
        setCreateStateInitialized(false);
      }

      if (
          existingQuestion &&
          existingQuestion.id === questionId &&
          loadedQuestionId !== questionId
      ) {
        const parsed = parseQuestionToState(existingQuestion);

        setStateRaw(parsed);
        setLoadedQuestionId(questionId);

        setTextSelection(null);
        savedTextSelectionRef.current = null;
      }

      return;
    }

    // Create mode: initialize empty state
    if (
        loadedQuestionId !== null ||
        !createStateInitialized
    ) {
      const empty = createEmptyState();

      setStateRaw(empty);
      setLoadedQuestionId(null);
      setCreateStateInitialized(true);

      setTextSelection(null);
      savedTextSelectionRef.current = null;
    }
  }, [
    open,
    isEditMode,
    questionId,
    existingQuestion,
    loadedQuestionId,
    createStateInitialized,
    setStateRaw,
  ]);

  /**
   * Clear text selection when the loaded question changes.
   */
  useEffect(() => {
    setTextSelection(null);
    savedTextSelectionRef.current = null;
  }, [loadedQuestionId]);

  const validationError = useMemo(
      () => validateComposerState(state),
      [state],
  );

  const isValid = validationError === null;

  /**
   * Computes and commits the next state synchronously.
   *
   * The updater is executed outside React's state updater callback.
   * This keeps the updater deterministic and allows the caller to know
   * whether the operation was accepted.
   */
  const commitNextState = useCallback(
      (
          updater: SetStateAction<ComposerState>,
          expectedQuestionId: string | null,
      ): ComposerState | null => {
        if (!isContextValid(expectedQuestionId)) {
          return null;
        }

        const previous = committedStateRef.current;

        const next =
            typeof updater === 'function'
                ? updater(previous)
                : updater;

        if (next === previous) {
          return previous;
        }

        setStateRaw(next);

        return next;
      },
      [isContextValid, setStateRaw],
  );

  /**
   * Public context-bound state setter.
   */
  const setState = useCallback(
      (
          updater: SetStateAction<ComposerState>,
          expectedQuestionId: string | null = questionId,
      ): boolean => {
        return (
            commitNextState(updater, expectedQuestionId) !== null
        );
      },
      [questionId, commitNextState],
  );

  /**
   * Applies a history snapshot.
   *
   * A snapshot is accepted only if it belongs to the currently active
   * question and the composer is editable.
   *
   * Uses useCallback<SnapshotApplier> for correct typing without
   * provoking React Compiler warnings about manual memoization.
   */
  const applyHistorySnapshot = useCallback<SnapshotApplier>(
      (
          snapshot: GapHistorySnapshotWithId,
          expectedQuestionId: string | null,
      ): boolean => {
        if (!isContextValid(expectedQuestionId)) {
          return false;
        }

        if (snapshot.questionId !== expectedQuestionId) {
          return false;
        }

        let next: ComposerState;

        try {
          next = {
            ...committedStateRef.current,
            contentBlocks: deepCloneValue(snapshot.contentBlocks),
            correctAnswersByPlaceholder: deepCloneValue(
                snapshot.correctAnswersByPlaceholder,
            ),
            placeholderSettings: deepCloneValue(
                snapshot.placeholderSettings,
            ),
          };
        } catch {
          return false;
        }

        if (!isContextValid(expectedQuestionId)) {
          return false;
        }

        setStateRaw(next);

        return true;
      },
      [isContextValid, setStateRaw],
  );

  /**
   * Returns the last synchronously committed state.
   */
  const getCommittedState = useCallback((): ComposerState => {
    return committedStateRef.current;
  }, []);

  /**
   * Executes a state transition and records its history entry.
   *
   * If history recording fails, the state is not committed.
   */
  const commitHistoryTransaction = useCallback(
      (
          computeNext: (
              previous: ComposerState,
          ) => ComposerState | null,
          recordChange: HistoryChangeRecorder,
          expectedQuestionId: string | null = questionId,
      ): GapHistoryChange | null => {
        if (!isContextValid(expectedQuestionId)) {
          return null;
        }

        const previous = committedStateRef.current;

        let next: ComposerState | null;

        try {
          next = computeNext(previous);
        } catch {
          return null;
        }

        if (!next || next === previous) {
          return null;
        }

        let change: GapHistoryChange;

        try {
          change = {
            questionId: expectedQuestionId,
            before: createSnapshotFromState(
                previous,
                expectedQuestionId,
            ),
            after: createSnapshotFromState(
                next,
                expectedQuestionId,
            ),
          };
        } catch {
          return null;
        }

        if (!isContextValid(expectedQuestionId)) {
          return null;
        }

        try {
          if (!recordChange(change)) {
            return null;
          }
        } catch {
          return null;
        }

        if (!isContextValid(expectedQuestionId)) {
          return null;
        }

        setStateRaw(next);

        return change;
      },
      [
        questionId,
        isContextValid,
        setStateRaw,
      ],
  );

  /**
   * Adds a new content block.
   */
  const addBlock = useCallback(
      (type: ContentBlock['type']) => {
        if (!isContextValid(questionId)) {
          return;
        }

        commitNextState(
            (previous) => {
              let newBlock: ContentBlock;

              switch (type) {
                case 'math':
                  newBlock = {
                    type: 'math',
                    id: crypto.randomUUID(),
                    latex: '',
                  };
                  break;

                case 'answer_placeholder': {
                  const expectedType: AnswerPlaceholderContentBlock['expectedType'] =
                      previous.questionType === 'EXPRESSION'
                          ? 'EXPRESSION'
                          : previous.questionType === 'NUMBER'
                              ? 'NUMBER'
                              : 'TEXT';

                  newBlock = {
                    type: 'answer_placeholder',
                    id: crypto.randomUUID(),
                    expectedType,
                  };
                  break;
                }

                case 'image':
                  newBlock = {
                    type: 'image',
                    id: crypto.randomUUID(),
                    url: '',
                  };
                  break;

                default:
                  newBlock = {
                    type: 'text',
                    id: crypto.randomUUID(),
                    value: '',
                  };
              }

              if (type === 'math') {
                return {
                  ...previous,
                  questionType: 'NUMBER',
                  contentBlocks: [
                    ...previous.contentBlocks.filter(
                        (block) =>
                            block.type !== 'answer_placeholder',
                    ),
                    newBlock,
                  ],
                  sentenceTokens: [],
                  sentencePresentationOrder: null,
                };
              }

              return {
                ...previous,
                contentBlocks: [
                  ...previous.contentBlocks,
                  newBlock,
                ],
              };
            },
            questionId,
        );
      },
      [questionId, isContextValid, commitNextState],
  );

  /**
   * Updates a content block by ID.
   */
  const updateBlock = useCallback(
      (id: string, block: ContentBlock) => {
        if (!isContextValid(questionId)) {
          return;
        }

        const committed = commitNextState(
            (previous) => ({
              ...previous,
              contentBlocks: previous.contentBlocks.map(
                  (currentBlock) =>
                      currentBlock.id === id
                          ? deepCloneValue(block)
                          : currentBlock,
              ),
            }),
            questionId,
        );

        if (!committed) {
          return;
        }

        setTextSelection((previous) => {
          if (!isContextValid(questionId)) {
            return previous;
          }

          if (!previous || previous.blockId !== id) {
            return previous;
          }

          if (block.type !== 'text') {
            return null;
          }

          if (
              previous.start >= block.value.length ||
              previous.end > block.value.length
          ) {
            return null;
          }

          return previous;
        });
      },
      [
        questionId,
        isContextValid,
        commitNextState,
      ],
  );

  /**
   * Removes a block and records the operation in history.
   */
  const removeBlock = useCallback(
      (
          id: string,
          recordChange: HistoryChangeRecorder,
      ): GapHistoryChange | null => {
        return commitHistoryTransaction(
            (previous) => {
              const result = removeBlockFromState(previous, id);

              if (!result) {
                return null;
              }

              return {
                ...previous,
                ...result,
              };
            },
            recordChange,
            questionId,
        );
      },
      [
        questionId,
        commitHistoryTransaction,
      ],
  );

  /**
   * Moves a block to a new position.
   */
  const moveBlock = useCallback(
      (
          fromIndex: number,
          toIndex: number,
          recordChange: HistoryChangeRecorder,
      ): GapHistoryChange | null => {
        return commitHistoryTransaction(
            (previous) => {
              const blocks = [...previous.contentBlocks];

              if (
                  fromIndex < 0 ||
                  fromIndex >= blocks.length ||
                  toIndex < 0 ||
                  toIndex >= blocks.length ||
                  fromIndex === toIndex
              ) {
                return null;
              }

              const [movedBlock] = blocks.splice(fromIndex, 1);

              if (!movedBlock) {
                return null;
              }

              blocks.splice(toIndex, 0, movedBlock);

              return {
                ...previous,
                contentBlocks: blocks,
              };
            },
            recordChange,
            questionId,
        );
      },
      [
        questionId,
        commitHistoryTransaction,
      ],
  );

  /**
   * Uses a computed value as the answer.
   *
   * The focused placeholder is supplied by the caller because it is UI
   * selection state, not part of the persisted ComposerState.
   */
  const handleUseComputedAsAnswer = useCallback(
      (
          value: string,
          focusedPlaceholderId: string | null,
          setFocusedPlaceholderId: (id: string) => void,
          setAnswerTargetNotice: (message: string | null) => void,
      ) => {
        if (!isContextValid(questionId)) {
          return;
        }

        const currentState = committedStateRef.current;

        if (isDirectAnswerType(currentState.questionType)) {
          commitNextState(
              (previous) => ({
                ...previous,
                correctAnswer: value,
              }),
              questionId,
          );

          return;
        }

        const placeholders = currentState.contentBlocks.filter(
            (block): block is AnswerPlaceholderContentBlock =>
                block.type === 'answer_placeholder',
        );

        const focused =
            placeholders.find(
                (placeholder) =>
                    placeholder.id === focusedPlaceholderId,
            ) ?? null;

        if (placeholders.length > 1 && focused === null) {
          setAnswerTargetNotice(
              'Выберите поле «Ответ», в которое нужно записать вычисленный результат',
          );

          return;
        }

        const target = focused ?? placeholders[0];

        if (!target) {
          const id = crypto.randomUUID();

          const newBlock: AnswerPlaceholderContentBlock = {
            type: 'answer_placeholder',
            id,
            expectedType:
                currentState.questionType === 'EXPRESSION'
                    ? 'EXPRESSION'
                    : 'TEXT',
          };

          const committed = commitNextState(
              (previous) => ({
                ...previous,
                contentBlocks: [
                  ...previous.contentBlocks,
                  newBlock,
                ],
                correctAnswersByPlaceholder: {
                  ...previous.correctAnswersByPlaceholder,
                  [id]: [value],
                },
              }),
              questionId,
          );

          if (!committed) {
            return;
          }

          setFocusedPlaceholderId(id);
          setAnswerTargetNotice(null);

          return;
        }

        const committed = commitNextState(
            (previous) => ({
              ...previous,
              correctAnswersByPlaceholder: {
                ...previous.correctAnswersByPlaceholder,
                [target.id]: [value],
              },
            }),
            questionId,
        );

        if (!committed) {
          return;
        }

        setAnswerTargetNotice(null);
      },
      [
        questionId,
        isContextValid,
        commitNextState,
      ],
  );

  return {
    state,
    setState,

    applyHistorySnapshot,
    commitHistoryTransaction,
    getCommittedState,

    isContextValid,
    canEdit,
    loadedQuestionId,
    currentQuestionIdRef,

    addBlock,
    updateBlock,
    removeBlock,
    moveBlock,

    handleUseComputedAsAnswer,

    isValid,
    validationError,

    textSelection,
    setTextSelection,
    savedTextSelectionRef,
  };
}