/**
 * Main QuestionComposer component - modular version.
 * Orchestrates all sub-components and hooks.
 * Target: ~300 lines (was ~3700 lines).
 */

import {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, TextField, MenuItem, Box, Typography,
  CircularProgress, IconButton, Divider, Chip, Tooltip,
  FormControl, FormControlLabel, Radio, RadioGroup,
  Alert,
} from '@mui/material';
import { useReducedMotion } from 'framer-motion';
import {
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
  ArrowBack as ArrowBackIcon,
} from '@mui/icons-material';
import {
  Code as MathIcon, Image as ImageIcon, Title as TextIcon,
  CheckBoxOutlineBlank as PlaceholderIcon, Visibility as PreviewOnIcon,
  VisibilityOff as PreviewOffIcon, Undo as UndoIcon, Redo as RedoIcon,
  FindInPage as DocumentPreviewIcon, Check as CorrectAnswersOnIcon,
  CheckOutlined as CorrectAnswersOffIcon, HelpOutline as HelpIcon,
} from '@mui/icons-material';
import { ExportPdfButton } from '@/features/document-export/components/ExportPdfButton';
import { DocumentPreview } from '@/features/document-export/components/DocumentPreview';
import { useDocumentExport } from '@/features/document-export/hooks/useDocumentExport';
import { usePdfExport } from '@/features/document-export/hooks/usePdfExport';
import type { ExportAudience } from '@/features/document-export/types/ExportDocument';
import { useCreateQuestion, useUpdateQuestion, useQuestion } from '@/features/content-studio/questions/hooks/useQuestions';
import { QUESTION_TYPE_LABELS } from '@/features/content-studio/activities/constants/activityLabels';
import { QUESTION_DIFFICULTY_OPTIONS } from '@/features/content-studio/exercises/types/Exercise';
import { MathSyntaxHelp } from '@/features/content-studio/exercises/components/MathSyntaxHelp';
import { SystemEquationsBuilder } from '@/features/lesson-editor/blocks/math/SystemEquationsBuilder';
import { parseSystemLatex } from '@/features/lesson-editor/blocks/math/systemEquations';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { orderTokens } from '@/features/question-editor/lib/sentenceBuilderUtils';
import { contentExerciseEditRoute } from '@/app/router/routes';

// Local imports
import { BlockEditor } from './components/canvas/BlockEditor';
import { CompactMathToolbar } from './components/canvas/CompactMathToolbar';
import { AnswerPanel } from './components/panels/AnswerPanel';
import { MathAnswerAssist } from './components/panels/MathAnswerAssist';
import { SentenceBuilderPreview } from './components/preview/SentenceBuilderPreview';
import { FillGapsInlineEditor } from '@/features/content-studio/exercises/components/FillGapsInlineEditor';
import { SentenceBuilderEditor } from '@/features/content-studio/exercises/components/SentenceBuilderEditor';
import { PointsField, parsePointsInput, POINTS_FIELD_ERROR } from '@/features/content-studio/exercises/components/PointsField';
import { MathExampleExplanations } from '@/features/content-studio/exercises/components/MathExampleExplanations';
import { ExplanationStepsEditor } from '@/features/content-studio/exercises/components/ExplanationStepsEditor';
import { makeGap } from '@/features/content-studio/exercises/components/makeGap';
import { buildQuestionPayloadFields } from '@/features/content-studio/exercises/components/questionPayload';
import {
  useQuestionComposerState,
} from './hooks/useQuestionComposerState';
import { useGapHistory } from './hooks/useGapHistory';
import { useMathBlockSwitching } from './hooks/useMathBlockSwitching';
import { useMathInsights } from './hooks/useMathInsights';
import type {
  QuestionComposerProps,
  TextSelection,
  MathBlockHandle,
} from './types';
import {
  removeBlockFromState,
  clearUnavailableExampleSections,
} from './utils/contentBlocks';
import {
  resolveGapTarget,
  isNativeTextEditingTarget,
} from './utils/gapHelpers';
import { validateComposerState } from './utils/validation';
import {
  S,
  pulseAnimation,
  COMPOSER_QUESTION_TYPES,
  CONTENT_EDITOR_TYPES,
  DEFAULT_PLACEHOLDER_SETTINGS,
  isContentPlaceholderType,
} from './constants';

export const QuestionComposer: React.FC<QuestionComposerProps> = ({
  open,
  exerciseId,
  questionId,
  questionIndex,
  onClose,
}) => {
  const isEditMode = questionId != null;
  const {
    data: existingQuestion,
    isLoading,
  } = useQuestion(isEditMode ? questionId : null);
  const createQuestion = useCreateQuestion(exerciseId);
  const updateQuestion = useUpdateQuestion(exerciseId);

  const navigate = useNavigate();
  const [previewMode, setPreviewMode] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewAudience, setPreviewAudience] = useState<ExportAudience>('STUDENT');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [focusedPlaceholderId, setFocusedPlaceholderId] = useState<string | null>(null);
  const [answerTargetNotice, setAnswerTargetNotice] = useState<string | null>(null);
  const [highlightedGapId, setHighlightedGapId] = useState<string | null>(null);
  const [mathToolbarIsOpen, setMathToolbarIsOpen] = useState(false);
  const [mathToolbarAnchorEl, setMathToolbarAnchorEl] = useState<HTMLElement | null>(null);
  const [systemBuilderOpen, setSystemBuilderOpen] = useState(false);
  const [dialogContainer, setDialogContainer] = useState<HTMLDivElement | null>(null);
  const [showCorrectAnswers, setShowCorrectAnswers] = useState(true);
  const [helpAnchorEl, setHelpAnchorEl] = useState<HTMLElement | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prefersReducedMotion = useReducedMotion() ?? false;
  const { t } = useTranslation();
  const documentExport = useDocumentExport({ kind: 'exercise', audience: previewAudience });
  const pdfExport = usePdfExport();

  // Refs
  const mathEditorRefs = useRef<Map<string, MathBlockHandle>>(new Map());
  const fillGapsEditorRef = useRef<import('@/features/content-studio/exercises/components/FillGapsInlineEditor').FillGapsInlineEditorHandle>(null);
  const gapCardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const explanationStepsEditorRef = useRef<import('@/features/content-studio/exercises/components/ExplanationStepsEditor').ExplanationStepsEditorHandle>(null);
  const mathExampleExplanationsRef = useRef<import('@/features/content-studio/exercises/components/MathExampleExplanations').MathExampleExplanationsHandle>(null);
  const explanationRef = useRef<string>('');
  const saveInFlightRef = useRef(false);

  /* ── State Management Hook ─────────────────────────────────────────── */

  const {
    state,
    setState,
    applyHistorySnapshot,
    addBlock,
    updateBlock,
    moveBlock,
    handleUseComputedAsAnswer: handleUseComputedAsAnswerHook,
    isValid,
    validationError,
    textSelection,
    setTextSelection,
    savedTextSelectionRef,
  } = useQuestionComposerState({
    questionId,
    existingQuestion: existingQuestion ?? null,
  });

  /* ── Gap History (Undo/Redo) Hook ──────────────────────────────────── */

  const {
    canUndo,
    canRedo,
    handleUndo,
    handleRedo,
    recordChange,
    recordHistorySnapshot,
    initializeHistory,
    clearHistory,
  } = useGapHistory();

  /* ── Math Block Switching Hook ─────────────────────────────────────── */

  const {
    activeExampleId,
    focusedMathBlockId,
    switchActiveExample,
    setActiveExample,
    setFocusedMathBlock,
    resetSwitchQueue,
    questionGenRef,
    flushDraft,
  } = useMathBlockSwitching({
    contentBlocks: state.contentBlocks,
    explanation: state.explanation,
    mathExampleExplanationsRef,
  });

  // Current generation for render-time access (synced with questionGenRef)
  const [currentGeneration, setCurrentGeneration] = useState(0);

  // Protected explanation change handler — validates generation before mutating state
  const handleExplanationChange = useCallback((v: string, callbackGen: number) => {
    if (callbackGen !== questionGenRef.current) return;
    explanationRef.current = v;
    setState((p) => ({ ...p, explanation: v }));
  }, [questionGenRef]);

  // Stable setExplanation for useMathInsights — returns previous state object when explanation unchanged
  const setExplanation = useCallback<React.Dispatch<React.SetStateAction<string>>>(
    (value) => {
      setState((prev) => {
        const next =
          typeof value === 'function'
            ? value(prev.explanation)
            : value;

        if (next === prev.explanation) {
          return prev;
        }

        return {
          ...prev,
          explanation: next,
        };
      });
    },
    [setState],
  );

  /* ── Math Insights Hook ────────────────────────────────────────────── */

  const {
    mathInsights,
    mathItems,
    handleMathAnalysisChange,
    handleMathEvaluationReset,
    removeMathInsight,
  } = useMathInsights({
    contentBlocks: state.contentBlocks,
    setExplanation,
    explanationRef,
  });

  /* ── Local State Initialization ────────────────────────────────────── */

  // Initialize history and refs on question load
  useEffect(() => {
    if (!open) {
      setSubmitError(null);
      setTextSelection(null);
      savedTextSelectionRef.current = null;
      setMathToolbarIsOpen(false);
      setAnswerTargetNotice(null);
      clearHistory();
      return;
    }
    setSubmitError(null);
    setTextSelection(null);
    savedTextSelectionRef.current = null;
    setAnswerTargetNotice(null);
    resetSwitchQueue();
    setCurrentGeneration(questionGenRef.current);
    explanationRef.current = state.explanation;
    initializeHistory(state);
  }, [open, isEditMode, existingQuestion, resetSwitchQueue, initializeHistory, clearHistory, questionGenRef]);

  const isSaving = createQuestion.isPending || updateQuestion.isPending;

  useEffect(() => {
    if (!open || !isEditMode || isLoading) return;

    console.log('[QuestionComposer:SaveDiagnostic]', {
      questionId,
      questionType: state.questionType,
      isValid,
      validationError,
      isSaving,
      isLoading,
      previewMode,
      pointsText: state.pointsText,
      contentBlocks: state.contentBlocks,
      choiceOptions: state.choiceOptions,
      correctAnswer: state.correctAnswer,
      sentenceTokens: state.sentenceTokens,
      correctAnswersByPlaceholder: state.correctAnswersByPlaceholder,
    });
  }, [
    open,
    isEditMode,
    isLoading,
    questionId,
    state,
    isValid,
    validationError,
    isSaving,
    previewMode,
  ]);

  const showContentBlocks = CONTENT_EDITOR_TYPES.has(state.questionType);

  /* ── Block Operations (wrapping hooks with history recording) ──────── */

  const handleRemoveBlock = useCallback((id: string) => {
    // Capture old math block order BEFORE deletion for reindexing
    const oldMathOrder = state.contentBlocks
      .filter((b) => b.type === 'math')
      .map((b) => b.id);
    const deletedMathIndex = oldMathOrder.indexOf(id);

    // Drop the lifted math evaluation together with the block
    removeMathInsight(id);

    // Flush draft of the deleted block if it was the active example
    if (activeExampleId === id) {
      void flushDraft(id);
    }

    // Fallback among remaining math blocks: nearest next block, else last remaining
    const remainingMath = state.contentBlocks
      .map((b, i) => ({ block: b, index: i }))
      .filter(({ block }) => block.type === 'math' && block.id !== id);
    const deletedIndex = state.contentBlocks.findIndex((b) => b.id === id);
    const fallback =
      remainingMath.length > 0
        ? remainingMath.find(({ index }) => index > deletedIndex) ??
          remainingMath[remainingMath.length - 1]
        : null;

    // Разделяем выбор примера и фокус блока:
    if (activeExampleId === id) {
      // Удаляется выбранный пример — переназначаем на fallback (или null)
      setActiveExample(fallback?.block.id ?? null);
      // Фокус был на том же удалённом блоке — переносим на тот же fallback
      setFocusedMathBlock(fallback?.block.id ?? null);
    } else if (focusedMathBlockId === id) {
      // Удаляется только сфокусированный блок — выбранный пример не закрываем
      setFocusedMathBlock(null);
    }

    const next = removeBlockFromState(state, id);
    if (!next) return;

    setState((prev) => ({ ...prev, ...next }));
    recordHistorySnapshot(next, state);

    // Re-index explanation sections
    const newMathOrder = oldMathOrder.filter((bid) => bid !== id);
    if (deletedMathIndex !== -1 && oldMathOrder.length > 0) {
      const nextExplanation = clearUnavailableExampleSections(
        explanationRef.current,
        newMathOrder.map((_, i) => ({ index: i + 1, available: true })),
      );
      if (nextExplanation !== explanationRef.current) {
        explanationRef.current = nextExplanation;
        setState((prev) => ({ ...prev, explanation: nextExplanation }));
      }
    }
  }, [state, activeExampleId, focusedMathBlockId, removeMathInsight, setState, setActiveExample, setFocusedMathBlock, recordHistorySnapshot, explanationRef]);

  const handleMoveToTop = useCallback((blockId: string) => {
    if (state.contentBlocks.length <= 1) return;
    const blockIdx = state.contentBlocks.findIndex((b) => b.id === blockId);
    if (blockIdx <= 0) return;
    moveBlock(blockIdx, 0, recordChange);
  }, [state.contentBlocks, moveBlock, recordChange]);

  const handleMoveDown = useCallback((blockId: string) => {
    const blockIdx = state.contentBlocks.findIndex((b) => b.id === blockId);
    if (blockIdx < 0 || blockIdx >= state.contentBlocks.length - 1) return;
    moveBlock(blockIdx, blockIdx + 1, recordChange);
  }, [state.contentBlocks, moveBlock, recordChange]);

  /* ── Gap Operations ────────────────────────────────────────────────── */

  const handleMakeGap = useCallback(() => {
    if (state.questionType !== 'FILL_GAPS') return;

    const savedRange = textSelection
      ?? savedTextSelectionRef.current
      ?? fillGapsEditorRef.current?.getSavedRange()
      ?? null;

    const selText = (window.getSelection()?.toString() || '').trim();

    if (!savedRange && !selText) return;

    const target = resolveGapTarget(state.contentBlocks, savedRange, selText);
    if (!target) {
      if (import.meta.env.DEV) {
        console.error('[MakeGap] Target text block not found for selection:', savedRange, 'text:', selText);
      }
      return;
    }

    const blockId = target.block.id;
    let start = target.start;
    let end = target.end;

    const rawSlice = target.block.value.slice(start, end);
    const cleanAnswer = rawSlice.trim();
    if (!cleanAnswer) return;

    if (rawSlice !== cleanAnswer) {
      const cleanIdx = target.block.value.indexOf(cleanAnswer, start);
      if (cleanIdx !== -1) {
        start = cleanIdx;
        end = cleanIdx + cleanAnswer.length;
      }
    }

    fillGapsEditorRef.current?.setMakeGapPending(true);

    const result = makeGap(
      state.contentBlocks,
      blockId,
      start,
      end,
    );
    if (!result) {
      fillGapsEditorRef.current?.setMakeGapPending(false);
      return;
    }

    const nextState = {
      contentBlocks: result.blocks,
      correctAnswersByPlaceholder: {
        ...state.correctAnswersByPlaceholder,
        [result.placeholderId]: [result.correctAnswer],
      },
      placeholderSettings: {
        ...state.placeholderSettings,
        [result.placeholderId]: { ...DEFAULT_PLACEHOLDER_SETTINGS },
      },
    };

    setState((prev) => ({ ...prev, ...nextState }));
    recordHistorySnapshot(nextState, state);

    setFocusedPlaceholderId(result.placeholderId);
    setTextSelection(null);
    savedTextSelectionRef.current = null;
    window.getSelection()?.removeAllRanges();

    setTimeout(() => {
      fillGapsEditorRef.current?.setMakeGapPending(false);
    }, 50);
  }, [textSelection, state, recordHistorySnapshot]);

  const handleSelectionSaved = useCallback((selection: TextSelection | null) => {
    savedTextSelectionRef.current = selection;
  }, []);

  const handleAnswerButtonClick = useCallback(() => {
    const hasSelection = textSelection
      || savedTextSelectionRef.current
      || fillGapsEditorRef.current?.getSavedRange()
      || (window.getSelection()?.toString().trim().length ?? 0) > 0;

    if (state.questionType === 'FILL_GAPS' && hasSelection) {
      handleMakeGap();
    } else {
      addBlock('answer_placeholder');
    }
  }, [textSelection, state.questionType, handleMakeGap, addBlock]);

  /* ── Undo/Redo Handlers ────────────────────────────────────────────── */

  const handleUndoWrapper = useCallback(() => {
    handleUndo(applyHistorySnapshot, fillGapsEditorRef);
    setTextSelection(null);
    window.getSelection()?.removeAllRanges();
  }, [handleUndo, applyHistorySnapshot]);

  const handleRedoWrapper = useCallback(() => {
    handleRedo(applyHistorySnapshot, fillGapsEditorRef);
    setTextSelection(null);
    window.getSelection()?.removeAllRanges();
  }, [handleRedo, applyHistorySnapshot]);

  /* ── Scroll to Focused Gap Card ────────────────────────────────────── */

  useEffect(() => {
    if (focusedPlaceholderId == null) return;
    const tryScroll = () => {
      const element = gapCardRefs.current.get(focusedPlaceholderId);
      if (!element) return;
      element.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    };
    requestAnimationFrame(tryScroll);
  }, [focusedPlaceholderId, showCorrectAnswers]);

  /* ── Answer Target Notice ──────────────────────────────────────────── */

  useEffect(() => {
    setAnswerTargetNotice(null);
  }, [focusedPlaceholderId]);

  /* ── Visual Highlight with Auto-clear ──────────────────────────────── */

  useEffect(() => {
    if (highlightTimerRef.current) {
      clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = null;
    }
    if (focusedPlaceholderId == null) {
      setHighlightedGapId(null);
      return;
    }
    setHighlightedGapId(focusedPlaceholderId);
    highlightTimerRef.current = setTimeout(() => {
      setHighlightedGapId(null);
      highlightTimerRef.current = null;
    }, 1600);
    return () => {
      if (highlightTimerRef.current) {
        clearTimeout(highlightTimerRef.current);
        highlightTimerRef.current = null;
      }
    };
  }, [focusedPlaceholderId, showCorrectAnswers]);

  /* ── Keyboard Shortcuts ────────────────────────────────────────────── */

  useEffect(() => {
    if (!open) return;
    const handleKeyDownCapture = (e: KeyboardEvent) => {
      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      const modKey = isMac ? e.metaKey : e.ctrlKey;
      if (!modKey) return;

      const active = document.activeElement;
      const isComposerCanvas = active instanceof HTMLElement
        && active.closest('[data-composer-root]') != null;
      if (!isComposerCanvas && isNativeTextEditingTarget(active)) return;

      if (e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.stopPropagation();
        if (e.shiftKey) {
          handleRedoWrapper();
        } else {
          handleUndoWrapper();
        }
      } else if (!isMac && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        e.stopPropagation();
        handleRedoWrapper();
      } else if (e.shiftKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        e.stopPropagation();
        handleMakeGap();
      }
    };
    window.addEventListener('keydown', handleKeyDownCapture, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDownCapture, { capture: true });
  }, [open, handleUndoWrapper, handleRedoWrapper, handleMakeGap]);

  /* ── Math Symbol Insertion ─────────────────────────────────────────── */

  const insertMathSymbol = useCallback((symbol: string) => {
    if (focusedMathBlockId != null) {
      const editorRef = mathEditorRefs.current.get(focusedMathBlockId);
      if (editorRef) {
        editorRef.insertAtCursor(symbol);
        return;
      }
    } else if (symbol === '=') {
      let lastMathId: string | null = null;
      for (const b of state.contentBlocks) {
        if (b.type === 'math') lastMathId = b.id;
      }
      const editorRef = lastMathId != null ? mathEditorRefs.current.get(lastMathId) : undefined;
      if (editorRef != null) {
        editorRef.insertAtCursor(symbol);
        return;
      }
    }
    setState((prev) => {
      const lastBlock = prev.contentBlocks[prev.contentBlocks.length - 1];
      if (lastBlock?.type === 'math') {
        if (symbol === '=' && lastBlock.latex.includes('=')) return prev;
        return {
          ...prev,
          contentBlocks: prev.contentBlocks.map((b) =>
            b.id === lastBlock.id && b.type === 'math' ? { ...b, latex: b.latex + symbol } : b,
          ),
        };
      }
      return {
        ...prev,
        contentBlocks: [...prev.contentBlocks, { type: 'math', id: crypto.randomUUID(), latex: symbol }],
      };
    });
  }, [focusedMathBlockId, state.contentBlocks, setState]);

  /* ── System of Equations Builder ───────────────────────────────────── */

  const openSystemBuilder = useCallback(() => setSystemBuilderOpen(true), []);

  const systemBuilderInitialLatex = useMemo(() => {
    const blocks = state.contentBlocks;
    const focused = focusedMathBlockId != null
      ? blocks.find((b) => b.id === focusedMathBlockId)
      : undefined;
    if (focused?.type === 'math') return focused.latex;
    for (let i = blocks.length - 1; i >= 0; i--) {
      const b = blocks[i];
      if (b.type === 'math') return b.latex;
    }
    return '';
  }, [state.contentBlocks, focusedMathBlockId]);

  const insertSystemLatex = useCallback((latex: string) => {
    setSystemBuilderOpen(false);
    let targetId: string | null = null;
    if (focusedMathBlockId != null) {
      const focused = state.contentBlocks.find((b) => b.id === focusedMathBlockId);
      if (focused?.type === 'math') targetId = focused.id;
    }
    if (targetId == null) {
      for (let i = state.contentBlocks.length - 1; i >= 0; i--) {
        if (state.contentBlocks[i].type === 'math') { targetId = state.contentBlocks[i].id; break; }
      }
    }
    const editorRef = targetId != null ? mathEditorRefs.current.get(targetId) : undefined;
    if (editorRef != null) {
      editorRef.insertSystemLatex(latex);
      return;
    }
    setState((prev) => {
      const blocks = prev.contentBlocks;
      let lastMathIdx = -1;
      for (let i = blocks.length - 1; i >= 0; i--) {
        if (blocks[i].type === 'math') { lastMathIdx = i; break; }
      }
      if (lastMathIdx >= 0) {
        const b = blocks[lastMathIdx];
        if (b.type === 'math') {
          const newLatex = parseSystemLatex(b.latex) != null
            ? latex
            : (b.latex ? `${b.latex} ${latex}` : latex);
          const next = [...blocks];
          next[lastMathIdx] = { ...b, latex: newLatex };
          return { ...prev, contentBlocks: next };
        }
      }
      return {
        ...prev,
        contentBlocks: [...blocks, { type: 'math', id: crypto.randomUUID(), latex }],
      };
    });
  }, [focusedMathBlockId, state.contentBlocks, setState]);

  /* ── Use Computed as Answer ────────────────────────────────────────── */

  const handleUseComputedAsAnswer = useCallback((value: string) => {
    handleUseComputedAsAnswerHook(
      value,
      focusedPlaceholderId,
      setFocusedPlaceholderId,
      setAnswerTargetNotice,
    );
  }, [
    focusedPlaceholderId,
    handleUseComputedAsAnswerHook,
    setFocusedPlaceholderId,
    setAnswerTargetNotice,
  ]);

  /* ── Save ──────────────────────────────────────────────────────────── */

  const handleSave = useCallback(async () => {
    if (saveInFlightRef.current) return;

    await explanationStepsEditorRef.current?.commitPendingEdits?.();
    await mathExampleExplanationsRef.current?.commitPendingEdits?.();

    setSubmitError(null);

    if (parsePointsInput(state.pointsText) === null) {
      setSubmitError(POINTS_FIELD_ERROR);
      return;
    }

    const validationError = validateComposerState(state);
    if (validationError) {
      setSubmitError(validationError);
      return;
    }

    const autoTitle = isEditMode && existingQuestion?.currentVersion
      ? existingQuestion.currentVersion.title
      : `Вопрос ${questionIndex != null ? questionIndex + 1 : 1}`;

    const latestState = { ...state, explanation: explanationRef.current };
    const payloadFields = buildQuestionPayloadFields(latestState, autoTitle);

    if (isEditMode && existingQuestion?.currentVersion) {
      const cv = existingQuestion.currentVersion;
      if (cv.status !== 'DRAFT') { setSubmitError('Только черновик можно редактировать'); return; }
      const payload = { ...payloadFields, expectedVersion: cv.version } as import('@/features/content-studio/questions/types/Question').UpdateQuestionRequest;
      saveInFlightRef.current = true;
      try {
        await updateQuestion.mutateAsync({ questionId: existingQuestion.id, versionId: cv.id, data: payload });
        onClose();
      } catch (err: unknown) { setSubmitError(err instanceof Error ? err.message : 'Ошибка сохранения'); }
      finally { saveInFlightRef.current = false; }
      return;
    }

    const payload = { ...payloadFields, exerciseId } as import('@/features/content-studio/questions/types/Question').CreateQuestionRequest;
    saveInFlightRef.current = true;
    try {
      await createQuestion.mutateAsync(payload);
      onClose();
    } catch (err: unknown) { setSubmitError(err instanceof Error ? err.message : 'Ошибка создания'); }
    finally { saveInFlightRef.current = false; }
  }, [state, isEditMode, existingQuestion, exerciseId, questionIndex, createQuestion, updateQuestion, onClose]);

  const handleClose = useCallback(() => { if (!isSaving) onClose(); }, [isSaving, onClose]);

  const handleBack = useCallback(() => {
    if (isSaving) return;
    navigate(contentExerciseEditRoute(exerciseId));
  }, [isSaving, navigate, exerciseId]);

  const handleOpenPreview = useCallback(() => {
    if (!exerciseId || !questionId) return;
    setPreviewOpen(true);
    void documentExport.fetchExerciseFromApi(exerciseId, [questionId]);
  }, [exerciseId, questionId, documentExport]);

  const handleExportPdf = useCallback(async (audience: ExportAudience) => {
    if (!exerciseId || !questionId) return;
    const doc = await documentExport.fetchExerciseForExport(exerciseId, audience, [questionId]);
    if (doc) {
      const title = existingQuestion?.currentVersion?.title || `Вопрос ${questionIndex != null ? questionIndex + 1 : ''}`;
      await pdfExport.exportPdf(doc, title);
    }
  }, [exerciseId, questionId, documentExport, pdfExport, existingQuestion, questionIndex]);

  /* ── Render ────────────────────────────────────────────────────────── */

  return (
    <>
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="lg"
      fullWidth
      fullScreen
      slotProps={{
        container: { ref: setDialogContainer },
      }}
      PaperProps={{
        sx: {
          bgcolor: S.bgPrimary,
          backgroundImage: 'none',
          border: `1px solid ${S.border}`,
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.7)',
        },
      }}
    >
      {/* ── Header ── */}
      <DialogTitle
        sx={{
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          py: 1.5,
          px: 2,
          borderBottom: `1px solid ${S.border}`,
          bgcolor: S.bgSecondary,
        }}
      >
        <Tooltip title="Назад">
          <IconButton
            size="small"
            aria-label="Назад"
            onClick={handleBack}
            sx={{ color: S.textMuted, '&:hover': { bgcolor: S.hover, color: S.textPrimary } }}
          >
            <ArrowBackIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Typography variant="body1" sx={{ fontWeight: 600, color: S.textPrimary }}>
          {isEditMode ? 'Редактировать вопрос' : 'Новый вопрос'}
        </Typography>
        {isEditMode && existingQuestion?.currentVersion && (
          <Chip
            label={existingQuestion.currentVersion.status === 'PUBLISHED' ? 'Опубликовано' : 'Черновик'}
            size="small"
            sx={{
              height: 22,
              fontSize: '0.7rem',
              fontWeight: 600,
              bgcolor: existingQuestion.currentVersion.status === 'PUBLISHED' ? 'rgba(74, 222, 128, 0.15)' : S.bgElevated,
              color: existingQuestion.currentVersion.status === 'PUBLISHED' ? S.accent : S.textMuted,
              border: `1px solid ${existingQuestion.currentVersion.status === 'PUBLISHED' ? S.accent : S.border}`,
            }}
          />
        )}
        <Box sx={{ flex: 1 }} />
        {!previewMode && state.questionType === 'FILL_GAPS' && (
          <Tooltip title={showCorrectAnswers ? 'Скрыть правильные ответы' : 'Показать правильные ответы'}>
            <IconButton
              size="small"
              onClick={() => setShowCorrectAnswers(!showCorrectAnswers)}
              sx={{
                color: showCorrectAnswers ? S.accent : S.textMuted,
                '&:hover': { bgcolor: S.hover },
              }}
            >
              {showCorrectAnswers ? <CorrectAnswersOnIcon fontSize="small" /> : <CorrectAnswersOffIcon fontSize="small" />}
            </IconButton>
          </Tooltip>
        )}
        <Tooltip title={previewMode ? 'Вид автора' : 'Вид ученика'}>
          <IconButton
            size="small"
            onClick={() => setPreviewMode((prev) => !prev)}
            sx={{
              color: previewMode ? S.accent : S.textMuted,
              '&:hover': { bgcolor: S.hover },
            }}
          >
            {previewMode ? <PreviewOffIcon fontSize="small" /> : <PreviewOnIcon fontSize="small" />}
          </IconButton>
        </Tooltip>
        {isEditMode && exerciseId && questionId && (
          <>
            <Tooltip title="Предпросмотр">
              <IconButton
                size="small"
                onClick={handleOpenPreview}
                sx={{
                  color: S.textMuted,
                  '&:hover': { bgcolor: S.hover },
                }}
              >
                <DocumentPreviewIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <ExportPdfButton
              onExport={handleExportPdf}
              isExporting={pdfExport.isExporting}
            />
          </>
        )}
        <Tooltip title="Отменить (Cmd+Z)">
          <span>
            <IconButton size="small" onClick={handleUndoWrapper} disabled={!canUndo} sx={{ color: canUndo ? S.textPrimary : S.textMuted, '&:hover': { bgcolor: S.hover } }}>
              <UndoIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title="Повторить (Cmd+Shift+Z)">
          <span>
            <IconButton size="small" onClick={handleRedoWrapper} disabled={!canRedo} sx={{ color: canRedo ? S.textPrimary : S.textMuted, '&:hover': { bgcolor: S.hover } }}>
              <RedoIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
      </DialogTitle>

      {/* ── Content ── */}
      <DialogContent sx={{ display: 'flex', gap: 0, p: 0, overflow: 'hidden', bgcolor: S.bgPrimary, minHeight: 0, flex: 1 }}>
        {isLoading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', flex: 1, py: 8 }}>
            <CircularProgress size={24} sx={{ color: S.accent }} />
          </Box>
        ) : (
          <>
            {/* ── Left: Canvas (70%) ── */}
            <Box data-composer-root="" sx={{ flex: 7, display: 'flex', flexDirection: 'column', borderRight: `1px solid ${S.border}`, minWidth: 0, minHeight: 0 }}>
              {/* Metadata Row — hidden in preview SENTENCE_BUILDER */}
              {!(previewMode && state.questionType === 'SENTENCE_BUILDER') && (
              <Box sx={{ p: 1, display: 'flex', gap: 1, rowGap: 0.5, flexWrap: 'wrap', alignItems: 'center', borderBottom: `1px solid ${S.border}`, bgcolor: S.bgSecondary }}>
                <Typography variant="body1" sx={{ fontWeight: 600, color: S.textPrimary, px: 0.5, whiteSpace: 'nowrap', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {isEditMode && existingQuestion?.currentVersion
                    ? existingQuestion.currentVersion.title
                    : `Вопрос ${questionIndex != null ? questionIndex + 1 : ''}`}
                </Typography>
                <Box sx={{ flex: 1 }} />
                <PointsField
                  value={state.pointsText}
                  onChange={(raw) => setState((p) => {
                    const parsed = parsePointsInput(raw);
                    return {
                      ...p,
                      pointsText: raw,
                      points: parsed ?? p.points,
                    };
                  })}
                  disabled={previewMode}
                />
                <TextField
                  select
                  value={state.difficultyLevel}
                  onChange={(e) => setState((p) => ({ ...p, difficultyLevel: Number(e.target.value) }))}
                  variant="standard"
                  size="small"
                  sx={{
                    minWidth: 130,
                    '& .MuiInputBase-root': { bgcolor: S.bgPrimary, borderRadius: `${S.radius.sm}px`, px: 0.5 },
                    '& .MuiInputBase-input': { color: S.textPrimary, fontSize: '0.8rem', py: '4px !important' },
                  }}
                  disabled={previewMode}
                >
                  {QUESTION_DIFFICULTY_OPTIONS.map((opt) => (
                    <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
                  ))}
                </TextField>
                <Typography variant="caption" sx={{ color: S.textMuted, fontSize: '0.7rem', whiteSpace: 'nowrap' }}>
                  Формат ответа
                </Typography>
                <TextField
                  select
                  value={state.questionType}
                  onChange={(e) => {
                    const nextType = e.target.value as import('@/features/content-studio/questions/types/Question').QuestionType;
                    setTextSelection(null);
                    savedTextSelectionRef.current = null;
                    setState((p) => {
                      if (nextType === 'SENTENCE_BUILDER') {
                        return {
                          ...p,
                          questionType: nextType,
                          contentBlocks: [],
                          correctAnswer: '',
                          correctAnswersByPlaceholder: {},
                          placeholderSettings: {},
                        };
                      }
                      let blocks = p.contentBlocks;
                      if (isContentPlaceholderType(nextType)) {
                        if (nextType === 'FILL_GAPS') {
                          blocks = blocks.map((b) =>
                            b.type === 'answer_placeholder' && b.expectedType === 'EXPRESSION'
                              ? { ...b, expectedType: 'TEXT' as const }
                              : b,
                          );
                        }
                      } else {
                        blocks = blocks.filter((b) => b.type !== 'answer_placeholder');
                      }
                      return {
                        ...p,
                        questionType: nextType,
                        contentBlocks: blocks,
                        sentenceTokens: [],
                        sentencePresentationOrder: null,
                      };
                    });
                  }}
                  variant="standard"
                  size="small"
                  sx={{
                    minWidth: 140,
                    '& .MuiInputBase-root': { bgcolor: S.bgPrimary, borderRadius: `${S.radius.sm}px`, px: 0.5 },
                    '& .MuiInputBase-input': { color: S.textPrimary, fontSize: '0.8rem', py: '4px !important' },
                  }}
                  disabled={previewMode}
                >
                  {COMPOSER_QUESTION_TYPES.map((v) => (
                    <MenuItem key={v} value={v}>{QUESTION_TYPE_LABELS[v]}</MenuItem>
                  ))}
                </TextField>
              </Box>
              )}

              {/* Canvas */}
              <Box sx={{ flex: 1, overflow: 'auto', p: 2, minWidth: 0, minHeight: 0 }}>
                {!(previewMode && state.questionType === 'SENTENCE_BUILDER') && (
                <Typography variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, display: 'block', mb: 1, color: S.textMuted, fontWeight: 600 }}>
                  Условие задания *
                </Typography>
                )}

                {showContentBlocks && state.questionType !== 'FILL_GAPS' && !previewMode && (
                  <>
                  <Box sx={{ mb: 1, p: 1, border: `1px solid ${S.border}`, borderRadius: `${S.radius.md}px`, bgcolor: S.bgSecondary }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                      <Tooltip title="Математический редактор" placement="top">
                        <Button
                          ref={setMathToolbarAnchorEl}
                          size="small"
                          startIcon={<MathIcon sx={{ fontSize: 14 }} />}
                          endIcon={mathToolbarIsOpen ? <ExpandLessIcon sx={{ fontSize: 14 }} /> : <ExpandMoreIcon sx={{ fontSize: 14 }} />}
                          onClick={() => setMathToolbarIsOpen((prev) => !prev)}
                          aria-expanded={mathToolbarIsOpen}
                          sx={{ textTransform: 'none', color: S.textPrimary, fontSize: '0.8rem', fontWeight: 600, p: 0, '&:hover': { bgcolor: 'transparent', color: S.accent } }}
                        >
                          Математика
                        </Button>
                      </Tooltip>
                      <Tooltip title={t('mathHelp.openTooltip')} placement="top">
                        <IconButton
                          size="small"
                          aria-label={t('mathHelp.openTooltip')}
                          onClick={(event) =>
                            setHelpAnchorEl((current) =>
                              current ? null : event.currentTarget
                            )
                          }
                          sx={{ width: 28, height: 28, color: 'text.secondary', border: '1px solid', borderColor: 'divider', borderRadius: 1, '&:hover': { color: 'text.primary' } }}
                        >
                          <HelpIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Box>
                    <CompactMathToolbar
                      anchorEl={mathToolbarAnchorEl}
                      isOpen={mathToolbarIsOpen}
                      onClose={() => setMathToolbarIsOpen(false)}
                      onInsertSymbol={insertMathSymbol}
                      onOpenSystemBuilder={openSystemBuilder}
                    />
                  </Box>
                  <MathSyntaxHelp anchorEl={helpAnchorEl} onClose={() => setHelpAnchorEl(null)} />
                  <SystemEquationsBuilder
                    open={systemBuilderOpen}
                    initialLatex={systemBuilderInitialLatex}
                    onCancel={() => setSystemBuilderOpen(false)}
                    onConfirm={insertSystemLatex}
                  />
                  </>
                )}

                <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, mb: 0.5, ml: 0.25 }}>{t('mathHelp.shortHint')}</Typography>

                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  {state.questionType === 'SENTENCE_BUILDER' ? (
                    previewMode ? (
                      <SentenceBuilderPreview
                        tokens={state.sentenceTokens}
                        presentationTokens={orderTokens(state.sentenceTokens, state.sentencePresentationOrder)}
                      />
                    ) : (
                      <SentenceBuilderEditor
                        tokens={state.sentenceTokens}
                        presentationOrder={state.sentencePresentationOrder}
                        onChange={({ tokens: nextTokens, presentationOrder }) => setState(p => ({
                          ...p,
                          sentenceTokens: nextTokens,
                          sentencePresentationOrder: presentationOrder,
                        }))}
                      />
                    )
                  ) : state.questionType === 'FILL_GAPS' ? (
                    <FillGapsInlineEditor
                      ref={fillGapsEditorRef}
                      contentBlocks={state.contentBlocks}
                      focusedPlaceholderId={focusedPlaceholderId}
                      onFocusPlaceholder={setFocusedPlaceholderId}
                      onBlocksChange={(blocks) => setState((p) => ({ ...p, contentBlocks: blocks }))}
                      onTextSelection={setTextSelection}
                      onSelectionSaved={handleSelectionSaved}
                      onMakeGap={handleMakeGap}
                      readOnly={previewMode}
                    />
                  ) : state.contentBlocks.length === 0 ? (
                    <Box sx={{ py: 4, textAlign: 'center' }}>
                      <Typography variant="body2" sx={{ color: S.textMuted, fontSize: '0.85rem' }}>
                        Здесь пока пусто. Добавьте Текст, Пример или Картинку с помощью панели ниже.
                      </Typography>
                    </Box>
                  ) : (
                    state.contentBlocks.map((block, idx) => (
                      <BlockEditor
                        key={block.id}
                        ref={(el) => {
                          if (block.type === 'math' && el) {
                            mathEditorRefs.current.set(block.id, el);
                          } else if (block.type === 'math') {
                            mathEditorRefs.current.delete(block.id);
                          }
                        }}
                        block={block}
                        index={idx}
                        total={state.contentBlocks.length}
                        questionType={state.questionType}
                        onChange={updateBlock}
                        onRemove={handleRemoveBlock}
                        onMoveToTop={handleMoveToTop}
                        onMoveDown={handleMoveDown}
                        isMathFocused={focusedMathBlockId === block.id}
                        onFocusMathBlock={(id) => {
                          void switchActiveExample(id);
                        }}
                        onBlurMathBlock={() => {
                          setFocusedMathBlock(null);
                        }}
                        autocompletePortalContainer={undefined}
                        focusedPlaceholderId={focusedPlaceholderId}
                        onFocusPlaceholder={setFocusedPlaceholderId}
                        readOnly={previewMode}
                        onTextSelection={setTextSelection}
                        placeholderIndex={block.type === 'answer_placeholder'
                          ? state.contentBlocks.filter((b) => b.type === 'answer_placeholder').indexOf(block) + 1
                          : undefined}
                        onMathAnalysisChange={handleMathAnalysisChange}
                        onMathEvaluationReset={handleMathEvaluationReset}
                        onOpenSystemBuilder={openSystemBuilder}
                      />
                    ))
                  )}
                </Box>

                {!previewMode && state.questionType !== 'SENTENCE_BUILDER' && (
                  <Box sx={{ display: 'flex', gap: 0.5, mt: 1.5, flexWrap: 'wrap' }}>
                    <Button size="small" startIcon={<TextIcon />} onClick={() => addBlock('text')} onMouseDown={(e: React.MouseEvent) => e.preventDefault()} sx={{ textTransform: 'none', color: S.textSecondary, '&:hover': { bgcolor: S.hover } }}>
                      Текст
                    </Button>
                    <Button size="small" startIcon={<MathIcon />} onClick={() => addBlock('math')} onMouseDown={(e: React.MouseEvent) => e.preventDefault()} sx={{ textTransform: 'none', color: S.textSecondary, '&:hover': { bgcolor: S.hover } }}>
                      Пример
                    </Button>
                    {isContentPlaceholderType(state.questionType) && (
                      <Button
                        size="small"
                        startIcon={<PlaceholderIcon />}
                        onClick={handleAnswerButtonClick}
                        onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
                        sx={{
                          textTransform: 'none',
                          color: S.accent,
                          '&:hover': { bgcolor: S.accentSoft },
                          ...(!isValid && state.contentBlocks.every((b) => b.type !== 'answer_placeholder') && state.questionType !== 'SINGLE_CHOICE' && state.questionType !== 'MULTIPLE_CHOICE' && state.questionType !== 'TRUE_FALSE'
                            ? { animation: `${pulseAnimation} 2s ease-in-out infinite`, bgcolor: S.accentSoft, border: `1px solid ${S.accent}` }
                            : {}),
                        }}
                      >
                        Ответ
                      </Button>
                    )}
                    <Button size="small" startIcon={<ImageIcon />} onClick={() => addBlock('image')} onMouseDown={(e: React.MouseEvent) => e.preventDefault()} sx={{ textTransform: 'none', color: S.textSecondary, '&:hover': { bgcolor: S.hover } }}>
                      Картинка
                    </Button>
                  </Box>
                )}
              </Box>
            </Box>

            {/* ── Right: Answer & Explanation Panel (520px) ── */}
            {!previewMode && (
            <Box sx={{ flex: '0 0 520px', display: 'flex', flexDirection: 'column', overflow: 'auto', bgcolor: S.bgSecondary, minHeight: 0, minWidth: 280, maxWidth: '60%' }}>
              <Box sx={{ p: 1.5, borderBottom: `1px solid ${S.border}` }}>
                <Typography variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, color: S.textMuted, fontWeight: 600 }}>
                  Ответ и объяснение
                </Typography>
              </Box>
              <Box sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 2, flex: 1 }}>
                {!previewMode && textSelection && state.questionType === 'FILL_GAPS' && (
                  <Button
                    fullWidth
                    size="small"
                    startIcon={<PlaceholderIcon />}
                    onClick={handleMakeGap}
                    onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
                    sx={{
                      textTransform: 'none',
                      color: S.accent,
                      bgcolor: S.accentSoft,
                      border: `1px solid ${S.accent}`,
                      '&:hover': { bgcolor: S.accent, color: '#0F172A' },
                    }}
                  >
                    Сделать пропуск
                  </Button>
                )}
                {answerTargetNotice && (
                  <Alert
                    severity="info"
                    data-testid="answer-target-notice"
                    onClose={() => setAnswerTargetNotice(null)}
                    sx={{ py: 0.25 }}
                  >
                    {answerTargetNotice}
                  </Alert>
                )}
                <MathAnswerAssist
                  items={mathItems}
                  onUseAsAnswer={handleUseComputedAsAnswer}
                  readOnly={previewMode}
                  questionType={state.questionType}
                />
                <AnswerPanel
                  questionType={state.questionType}
                  contentBlocks={state.contentBlocks}
                  choiceOptions={state.choiceOptions}
                  onChoiceOptionsChange={(opts) => setState((p) => ({ ...p, choiceOptions: opts }))}
                  correctAnswer={state.correctAnswer}
                  onCorrectAnswerChange={(v) => setState((p) => ({ ...p, correctAnswer: v }))}
                  correctAnswersByPlaceholder={state.correctAnswersByPlaceholder}
                  onCorrectAnswersByPlaceholderChange={(v) => setState((p) => ({ ...p, correctAnswersByPlaceholder: v }))}
                  placeholderSettings={state.placeholderSettings}
                  onPlaceholderSettingsChange={(v) => setState((p) => ({ ...p, placeholderSettings: v }))}
                  focusedPlaceholderId={focusedPlaceholderId}
                  readOnly={previewMode}
                  onDeletePlaceholder={handleRemoveBlock}
                  onSelectGap={setFocusedPlaceholderId}
                  gapCardRefs={gapCardRefs}
                  highlightedGapId={highlightedGapId}
                  prefersReducedMotion={prefersReducedMotion}
                  showCorrectAnswers={showCorrectAnswers}
                  sentenceTokens={state.sentenceTokens}
                />

                {/* Feedback mode — only for INPUT / FILL_GAPS */}
                {isContentPlaceholderType(state.questionType) && (
                  <>
                    <Divider sx={{ borderColor: S.border }} />
                    <Box>
                      <Typography variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, color: S.textMuted, fontWeight: 600, display: 'block', mb: 0.75 }}>
                        Обратная связь
                      </Typography>
                      <FormControl disabled={previewMode} component="fieldset">
                        <RadioGroup
                          value={state.answerFeedbackMode}
                          onChange={(e) => setState((p) => ({ ...p, answerFeedbackMode: e.target.value as import('@/features/content-studio/questions/types/Question').AnswerFeedbackMode }))}
                        >
                          {([
                            { value: 'CREATOR_ONLY' as const, label: 'Только создателю', desc: 'Ученик не видит результат проверки' },
                            { value: 'IMMEDIATE' as const, label: 'Сразу ученику', desc: 'Результат показывается сразу после отправки' },
                            { value: 'AFTER_COMPLETION' as const, label: 'После завершения задания', desc: 'Недоступно: механизм завершения задания ещё не реализован' },
                          ]).map((opt) => (
                            <Tooltip key={opt.value} title={opt.value === 'AFTER_COMPLETION' ? opt.desc : ''} placement="top">
                              <FormControlLabel
                                value={opt.value}
                                control={<Radio size="small" sx={{ color: S.textMuted, '&.Mui-checked': { color: S.accent } }} />}
                                label={
                                  <Box>
                                    <Typography variant="body2" sx={{ fontSize: '0.8rem', color: S.textPrimary, opacity: opt.value === 'AFTER_COMPLETION' ? 0.5 : 1 }}>
                                      {opt.label}
                                    </Typography>
                                    <Typography variant="caption" sx={{ color: S.textMuted, fontSize: '0.7rem' }}>
                                      {opt.desc}
                                    </Typography>
                                  </Box>
                                }
                                sx={{ mx: 0, my: 0.25, opacity: opt.value === 'AFTER_COMPLETION' ? 0.6 : 1 }}
                              />
                            </Tooltip>
                          ))}
                        </RadioGroup>
                      </FormControl>
                    </Box>
                  </>
                )}

                {state.questionType !== 'FILL_GAPS' && (
                  <>
                    <Divider sx={{ borderColor: S.border }} />

                    <Box>
                      <Typography variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, color: S.textMuted, fontWeight: 600, display: 'block', mb: 0.75 }}>
                        Объяснение
                      </Typography>
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                      {state.questionType === 'SENTENCE_BUILDER' ? (
                      <TextField
                        value={state.explanation}
                        onChange={(e) => {
                          const v = e.target.value;
                          explanationRef.current = v;
                          setState((p) => ({ ...p, explanation: v }));
                        }}
                        fullWidth
                        multiline
                        rows={3}
                        placeholder={
                          'Объясните ученику грамматическое правило или перевод (например: В Present Simple после местоимения I используется глагол в начальной форме...)'
                        }
                        disabled={previewMode}
                        sx={{
                          '& .MuiInputBase-root': { bgcolor: S.bgPrimary, borderRadius: `${S.radius.sm}px` },
                          '& textarea': {
                            color: S.textPrimary,
                            fontSize: '0.85rem',
                          },
                        }}
                      />
                      ) : state.contentBlocks.some((block) => block.type === 'math') ? (
                      <MathExampleExplanations
                        ref={mathExampleExplanationsRef}
                        key={`explanation-editor-gen-${currentGeneration}`}
                        contentBlocks={state.contentBlocks}
                        mathInsights={mathInsights}
                        explanation={state.explanation}
                        onExplanationChange={(v) => handleExplanationChange(v, currentGeneration)}
                        focusedBlockId={focusedMathBlockId}
                        activeExampleId={activeExampleId}
                        onSelectBlock={(blockId) => {
                          void switchActiveExample(blockId);
                        }}
                        onClearActiveExample={() => setActiveExample(null)}
                        prefersReducedMotion={prefersReducedMotion}
                        readOnly={previewMode}
                        generation={currentGeneration}
                      />
                      ) : (
                      <ExplanationStepsEditor
                        ref={explanationStepsEditorRef}
                        key={`explanation-editor-gen-${currentGeneration}`}
                        value={state.explanation}
                        onChange={(v) => handleExplanationChange(v, currentGeneration)}
                        readOnly={previewMode}
                        generation={currentGeneration}
                      />
                      )}
                      </Box>
                    </Box>
                  </>
                )}
              </Box>
            </Box>
            )}
          </>
        )}

        {!previewMode && textSelection?.rect && state.questionType === 'FILL_GAPS' && (
          <Box
            sx={{
              position: 'fixed',
              top: textSelection.rect.top - 40,
              left: textSelection.rect.left + textSelection.rect.width / 2,
              transform: 'translateX(-50%)',
              zIndex: 1300,
              pointerEvents: 'auto',
            }}
          >
            <Button
              size="small"
              startIcon={<PlaceholderIcon />}
              onClick={handleMakeGap}
              onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
              sx={{
                textTransform: 'none',
                fontWeight: 600,
                fontSize: '0.75rem',
                color: '#0F172A',
                bgcolor: S.accent,
                borderRadius: '16px',
                px: 1.5,
                py: 0.25,
                boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
                whiteSpace: 'nowrap',
                '&:hover': { bgcolor: '#3BCC6B' },
              }}
            >
              Сделать пропуск
            </Button>
          </Box>
        )}
      </DialogContent>

      {/* ── Sticky Footer ── */}
      <DialogActions
        sx={{
          px: 2,
          py: 1.5,
          borderTop: `1px solid ${S.border}`,
          bgcolor: S.bgSecondary,
          flexShrink: 0,
        }}
      >
        {!previewMode && textSelection && state.questionType === 'FILL_GAPS' && (
          <Button
            size="small"
            startIcon={<PlaceholderIcon />}
            onClick={handleMakeGap}
            onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
            sx={{
              textTransform: 'none',
              color: S.accent,
              bgcolor: S.accentSoft,
              border: `1px solid ${S.accent}`,
              fontWeight: 600,
              '&:hover': { bgcolor: S.accent, color: '#0F172A' },
            }}
          >
            Сделать пропуск
          </Button>
        )}
        {submitError && (
          <Typography variant="body2" sx={{ flex: 1, color: '#FCA5A5', fontSize: '0.8rem' }}>
            {submitError}
          </Typography>
        )}
        <Button
          onClick={handleClose}
          disabled={isSaving}
          sx={{ color: S.textSecondary, borderColor: S.border, '&:hover': { bgcolor: S.hover } }}
        >
          Отмена
        </Button>
        <Tooltip
          title={
            previewMode
              ? 'В режиме предпросмотра сохранение недоступно'
              : (!isValid && validationError ? validationError : '')
          }
          arrow
          placement="top"
        >
          <span>
            <Button
              variant="contained"
              onClick={handleSave}
              disabled={previewMode || !isValid || isSaving || isLoading}
              startIcon={isSaving ? <CircularProgress size={14} color="inherit" /> : undefined}
              sx={{
                bgcolor: S.accent,
                color: '#0F172A',
                fontWeight: 600,
                '&:hover': { bgcolor: '#3BCC6B' },
                '&:disabled': { bgcolor: S.bgElevated, color: S.textMuted },
              }}
            >
              {isSaving ? 'Сохранение...' : isEditMode ? 'Сохранить' : 'Создать'}
            </Button>
          </span>
        </Tooltip>
      </DialogActions>
    </Dialog>

    <DocumentPreview
      open={previewOpen}
      onClose={() => setPreviewOpen(false)}
      document={documentExport.document}
      audience={previewAudience}
      onAudienceChange={(a) => {
        setPreviewAudience(a);
        if (exerciseId && questionId) {
          void documentExport.fetchExerciseFromApi(exerciseId, [questionId], a);
        }
      }}
      onExportPdf={
        documentExport.document
          ? () => {
              const title = existingQuestion?.currentVersion?.title || `Вопрос ${questionIndex != null ? questionIndex + 1 : ''}`;
              return pdfExport.exportPdf(documentExport.document!, title);
            }
          : undefined
      }
      isExporting={pdfExport.isExporting}
    />
    </>
  );
};

export default QuestionComposer;