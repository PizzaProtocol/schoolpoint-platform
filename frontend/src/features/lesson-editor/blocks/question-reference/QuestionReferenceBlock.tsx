import { useState, useContext, useEffect } from 'react';
import type { ReactNode } from 'react';
import { Box, Chip, CircularProgress, IconButton, Tooltip, Typography } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { HelpOutline as QuestionIcon, Delete as DeleteIcon } from '@mui/icons-material';
import { LessonEditorContext } from '../../components/LessonEditorContext';
import { useEditorStore } from '../../model/editorStore';
import { useDeleteActivity } from '../../../content-studio/activities/hooks/useActivities';
import type { QuestionReferenceBlock } from '../../model/types';
import type { BlockDefinition } from '../../registry/blockRegistry';
import { useQuestion } from '../../../content-studio/questions/hooks/useQuestions';
import { QUESTION_TYPE_LABELS } from '../../../content-studio/activities/constants/activityLabels';
import { parseExplanation } from '../../../task-editor/components/parseExplanation';
import { InteractivePdfCard } from './InteractivePdfCard';
import { InteractiveImageCard } from './InteractiveImageCard';
import { usePdfCardStateOptional } from '../../components/PdfCardStateContext';
import { usePdfOverlay } from '../../components/InteractivePdfOverlayContext';
import { SentenceBuilderPlayer } from '@/features/question-player/ui/SentenceBuilderPlayer';

/**
 * Render question text with inline KaTeX support.
 * Uses parseExplanation to split mixed text + LaTeX delimiters ($...$, $$...$$)
 * into segments, rendering text as plain content and LaTeX via KaTeX.
 */
function QuestionText({ text }: { text: string }): ReactNode {
  const segments = parseExplanation(text);

  if (segments.length === 0) {
    return <span>{text}</span>;
  }

  return (
    <>
      {segments.map((segment, i) => {
        if (segment.type === 'text') {
          return <span key={i}>{segment.content}</span>;
        }
        return (
          <span
            key={i}
            dangerouslySetInnerHTML={{ __html: segment.html }}
          />
        );
      })}
    </>
  );
}

function InteractivePdfSection({ block, exerciseId, points }: { block: QuestionReferenceBlock; exerciseId: number; points?: number | null }): ReactNode {
  const overlayCtx = usePdfOverlay();
  const isInsideEditor = overlayCtx !== undefined;
  const pdfState = usePdfCardStateOptional(block.id);
  const [localCollapsed, setLocalCollapsed] = useState(false);

  // Outside lesson editor (preview, no overlay provider) — render card directly with local state
  if (!isInsideEditor || pdfState === undefined) {
    return (
      <InteractivePdfCard
        block={block}
        exerciseId={exerciseId}
        points={points}
        collapsed={localCollapsed}
        pinned={false}
        onToggleCollapsed={() => setLocalCollapsed((p) => !p)}
        onTogglePinned={() => {}}
        hidePin
      />
    );
  }

  // Inside editor — lightweight anchor only, PDF rendered in overlay / pinned area outside ReactFlow
  // Placeholder "📌 Закреплено сверху" removed: pinned PDF now lives in dedicated pinned area outside canvas,
  // not as a placeholder inside the React Flow node.
  return (
    <Box
      data-interactive-pdf-anchor={block.id}
      sx={{
        minWidth: 260,
        maxWidth: 420,
        minHeight: 32,
        pointerEvents: 'none',
      }}
    />
  );
}

// Phase 9 M4: same section pattern for interactive images.
function InteractiveImageSection({ block, exerciseId, points }: { block: QuestionReferenceBlock; exerciseId: number; points?: number | null }): ReactNode {
  const overlayCtx = usePdfOverlay();
  const isInsideEditor = overlayCtx !== undefined;
  const pdfState = usePdfCardStateOptional(block.id);
  const [localCollapsed, setLocalCollapsed] = useState(false);

  // Outside lesson editor (preview, no overlay provider) — render card directly with local state
  if (!isInsideEditor || pdfState === undefined) {
    return (
      <InteractiveImageCard
        block={block}
        exerciseId={exerciseId}
        points={points}
        collapsed={localCollapsed}
        pinned={false}
        onToggleCollapsed={() => setLocalCollapsed((p) => !p)}
        onTogglePinned={() => {}}
        hidePin
      />
    );
  }

  // Inside editor — lightweight anchor only, card rendered in overlay / pinned area outside ReactFlow
  return (
    <Box
      data-interactive-image-anchor={block.id}
      sx={{
        minWidth: 260,
        maxWidth: 420,
        minHeight: 32,
        pointerEvents: 'none',
      }}
    />
  );
}

/**
 * Question reference card — shared renderer for canvas node and preview.
 *
 * Fetches live Question data by questionId via useQuestion hook.
 * Renders question text with KaTeX support for inline/display math.
 * No answer correctness flags are rendered (data-leak prevention).
 */
export function QuestionReferenceCard({ block }: { block: QuestionReferenceBlock }): ReactNode {
  const theme = useTheme();
  const { data: question, isLoading, error } = useQuestion(block.data.questionId);
  const [sentenceAnswer, setSentenceAnswer] = useState<{ tokenIds: string[] }>({ tokenIds: [] });
  // ── Hooks must be unconditional (Rules of Hooks) ──
  const lessonEditorCtx = useContext(LessonEditorContext);
  const lessonId = lessonEditorCtx?.lessonId ?? null;
  const deleteActivity = useDeleteActivity(lessonId ?? -1);
  const isSelected = useEditorStore((s) => s.selectedBlockIds.includes(block.id));
  const isInsideLessonEditor = lessonEditorCtx != null;

  // Derive display title early for delete confirmation (stable even while loading)
  const versionEarly = question?.currentVersion ?? question?.publishedVersion;
  const questionTypeEarly = versionEarly?.questionType;
  const isSentenceBuilderEarly = questionTypeEarly === 'SENTENCE_BUILDER';
  const sentenceTokensEarly = versionEarly?.sentenceBuilderContent?.tokens ?? [];
  const canonicalTextEarly = sentenceTokensEarly.map((t) => t.text).join(' ');
  const questionTextEarly = versionEarly?.questionText ?? 'Без текста';
  const displayTitleEarly = isSentenceBuilderEarly
    ? (versionEarly?.title && !versionEarly.title.startsWith('Вопрос') ? versionEarly.title : 'Соберите предложение')
    : questionTextEarly;
  const finalDisplayTitleEarly =
    isSentenceBuilderEarly && questionTextEarly.trim() === canonicalTextEarly.trim()
      ? 'Соберите предложение'
      : displayTitleEarly;

  const handleDelete = () => {
    if (!window.confirm(`Удалить задание "${finalDisplayTitleEarly}"?`)) return;
    if (lessonId != null && block.data.activityId) {
      deleteActivity.mutate(block.data.activityId);
    }
    useEditorStore.getState().deleteBlock(block.id);
  };

  useEffect(() => {
    if (!isInsideLessonEditor || !isSelected || !isSentenceBuilderEarly) return;
    const isEditableTarget = (target: HTMLElement | null): boolean => {
      if (!target) return false;
      if (target.isContentEditable) return true;
      if (target.closest('input, textarea, select, [contenteditable="true"], [data-slate-editor]')) return true;
      const tag = target.tagName?.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select';
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      if (isEditableTarget(e.target as HTMLElement | null)) return;
      e.preventDefault();
      handleDelete();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isInsideLessonEditor, isSelected, isSentenceBuilderEarly, handleDelete]);

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 1.5, minWidth: 260 }}>
        <CircularProgress size={16} />
        <Typography variant="body2" color="text.secondary">Загрузка вопроса...</Typography>
      </Box>
    );
  }

  if (error || !question) {
    return (
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          px: 2,
          py: 1.5,
          minWidth: 260,
          bgcolor: alpha(theme.palette.warning.main, 0.06),
          border: '1px solid',
          borderColor: alpha(theme.palette.warning.main, 0.3),
          borderRadius: 1,
        }}
      >
        <QuestionIcon fontSize="small" color="warning" />
        <Typography variant="body2" color="warning.main">
          Вопрос недоступен
        </Typography>
      </Box>
    );
  }

  const version = question.currentVersion ?? question.publishedVersion;
  const questionText = version?.questionText ?? 'Без текста';
  const questionType = version?.questionType;
  const points = version?.points;
  const optionsCount = (version?.options ?? []).length;
  const sentenceTokens = version?.sentenceBuilderContent?.tokens ?? [];
  const isSentenceBuilder = questionType === 'SENTENCE_BUILDER';
  const canonicalText = sentenceTokens.map((t) => t.text).join(' ');
  // Для SENTENCE_BUILDER не показываем каноническое предложение-ответ как заголовок
  const displayTitle = isSentenceBuilder
    ? (version?.title && !version.title.startsWith('Вопрос') ? version.title : 'Соберите предложение')
    : questionText;
  // Дополнительная защита: если questionText совпадает с каноном — принудительно нейтральная инструкция
  const finalDisplayTitle =
    isSentenceBuilder && questionText.trim() === canonicalText.trim() ? 'Соберите предложение' : displayTitle;
  const isInteractivePdf = questionType === 'INTERACTIVE_PDF' && question.exerciseId != null;
  const isInteractiveImage = questionType === 'INTERACTIVE_IMAGE' && question.exerciseId != null;

  // Interactive PDF — with pinned overlay support
  if (isInteractivePdf) {
    return <InteractivePdfSection block={block} exerciseId={question.exerciseId as number} points={points} />;
  }

  // Interactive Image (Phase 9 M4) — same overlay pattern, shared card component
  if (isInteractiveImage) {
    return <InteractiveImageSection block={block} exerciseId={question.exerciseId as number} points={points} />;
  }

  // ── Student-facing SENTENCE_BUILDER — transparent card on canvas ──
  if (isSentenceBuilder) {

    return (
      <Box
        onClick={() => {
          if (isInsideLessonEditor) useEditorStore.getState().selectBlock(block.id);
        }}
        tabIndex={isInsideLessonEditor ? 0 : -1}
        sx={{
          display: 'flex',
          flexDirection: 'column',
          minWidth: 260,
          width: 'min(640px, 92vw)',
          maxWidth: 'none',
          p: '24px',
          borderRadius: '12px',
          border: '1px solid',
          borderColor: isSelected ? 'primary.main' : 'rgba(255,255,255,0.14)',
          boxShadow: isSelected ? '0 0 0 2px rgba(25,118,210,0.2)' : undefined,
          bgcolor: 'transparent',
          outline: 'none',
          cursor: isInsideLessonEditor ? 'pointer' : 'default',
          transition: 'border-color 120ms ease, box-shadow 120ms ease',
          '&:focus-visible': { borderColor: 'primary.main' },
        }}
      >
        {/* Header */}
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5 }}>
          <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1.5, flex: 1, minWidth: 0 }}>
            <Typography
            sx={{
              fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
              fontWeight: 600,
              fontSize: '20px',
              lineHeight: '28px',
              color: '#F3F4F6',
            }}
          >
            {finalDisplayTitle}
          </Typography>
          {points != null && points > 0 && (
            <Typography
              sx={{
                fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
                fontWeight: 500,
                fontSize: '14px',
                lineHeight: '20px',
                color: '#9CA3AF',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              {points} баллов
            </Typography>
          )}
          </Box>
          {isInsideLessonEditor && (
            <Tooltip title="Удалить задание">
              <IconButton
                size="small"
                aria-label="Удалить задание"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete();
                }}
                sx={{
                  color: '#9CA3AF',
                  flexShrink: 0,
                  '&:hover': { color: '#EF4444', bgcolor: 'rgba(239,68,68,0.08)' },
                }}
              >
                <DeleteIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Box>
        {/* 10px between header and instruction */}
        <Typography
          sx={{
            mt: '10px',
            fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
            fontWeight: 400,
            fontSize: '14px',
            lineHeight: '20px',
            color: '#9CA3AF',
          }}
        >
          Нажмите на слова, чтобы составить правильное предложение
        </Typography>
        {/* 24px between instruction and word block */}
        {sentenceTokens.length > 0 && (
          <Box sx={{ width: '100%', mt: '24px' }}>
            <SentenceBuilderPlayer tokens={sentenceTokens} value={sentenceAnswer} onChange={setSentenceAnswer} />
          </Box>
        )}
      </Box>
    );
  }

  // Default card for other question types
  const cardSx = {
    display: 'flex',
    flexDirection: 'column' as const,
    minWidth: 260,
    maxWidth: 420,
    borderRadius: 1,
    border: '1px solid',
    borderColor: theme.palette.divider,
    bgcolor: theme.palette.background.paper,
    overflow: 'hidden',
    transition: 'border-color 120ms ease',
    '&:hover': {
      borderColor: alpha(theme.palette.primary.main, 0.4),
    },
  } as const;

  return (
    <Box sx={cardSx}>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: 1.5,
          px: 2,
          py: 1.5,
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 36,
            height: 36,
            borderRadius: 1,
            bgcolor: alpha(theme.palette.primary.main, 0.12),
            color: theme.palette.primary.main,
            flexShrink: 0,
          }}
        >
          <QuestionIcon fontSize="small" />
        </Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography
            variant="subtitle1"
            sx={{
              fontWeight: 600,
              color: theme.palette.text.primary,
              lineHeight: 1.4,
              display: '-webkit-box',
              WebkitLineClamp: 3,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              wordBreak: 'break-word',
              '& .katex': {
                fontSize: '1em',
              },
              '& .katex-display': {
                my: 0.5,
              },
            }}
          >
            <QuestionText text={questionText} />
          </Typography>
          <Box sx={{ display: 'flex', gap: 0.5, mt: 0.5, flexWrap: 'wrap' }}>
            {questionType != null && (
              <Chip
                label={QUESTION_TYPE_LABELS[questionType] ?? questionType}
                size="small"
                sx={{
                  height: 20,
                  fontSize: '0.7rem',
                  bgcolor: alpha(theme.palette.text.primary, 0.06),
                  color: theme.palette.text.secondary,
                }}
              />
            )}
            {points != null && points > 0 && (
              <Chip
                label={`${points} баллов`}
                size="small"
                variant="outlined"
                sx={{
                  height: 20,
                  fontSize: '0.7rem',
                  borderColor: alpha(theme.palette.text.primary, 0.12),
                  color: theme.palette.text.secondary,
                }}
              />
            )}
            {optionsCount > 0 && (
              <Chip
                label={`${optionsCount} вариантов`}
                size="small"
                variant="outlined"
                sx={{
                  height: 20,
                  fontSize: '0.7rem',
                  borderColor: alpha(theme.palette.text.primary, 0.12),
                  color: theme.palette.text.secondary,
                }}
              />
            )}
          </Box>
        </Box>
      </Box>
    </Box>
  );
}

/**
 * QUESTION_REFERENCE block definition.
 *
 * Pointer to an existing question inside an exercise.
 * Cannot be created standalone — requires QuestionPickerModal.
 */
export const questionReferenceBlockDefinition: BlockDefinition<QuestionReferenceBlock> = {
  type: 'QUESTION_REFERENCE',
  label: 'Вопрос из упражнения',
  description: 'Ссылка на вопрос из упражнения',
  icon: <QuestionIcon fontSize="small" />,
  createDefault: () => {
    throw new Error(
      'QUESTION_REFERENCE requires explicit activityId and questionId; use QuestionPickerModal instead.',
    );
  },
  render: (block) => <QuestionReferenceCard block={block} key={block.id} />,
  editor: undefined,
};
