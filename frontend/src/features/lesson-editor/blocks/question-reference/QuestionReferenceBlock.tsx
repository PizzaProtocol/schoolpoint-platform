import { useState, useContext, useEffect, useMemo, useCallback, useRef } from 'react';
import type { ReactNode } from 'react';
import { Box, Button, CircularProgress, IconButton, Tooltip, Typography } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import {
  HelpOutline as QuestionIcon,
  Delete as DeleteIcon,
  ArrowUpward as MoveTopIcon,
  RestartAlt as ResetIcon,
} from '@mui/icons-material';
import { LessonEditorContext } from '../../components/LessonEditorContext';
import { useEditorStore } from '../../model/editorStore';
import { commitMoveToTop } from '../pdf/pdfMoveToTop';
import { useBlockMeasurement, useCanvasBlockPresence } from '../../components/BlockMeasurementContext';
import { useCanvasPaneWidth, useCanvasVisiblePane } from '../../components/CanvasVisiblePaneContext';
import type { QuestionReferenceBlock } from '../../model/types';
import type { BlockDefinition } from '../../registry/blockRegistry';
import { useQuestion } from '../../../content-studio/questions/hooks/useQuestions';
import { useMathStepEvaluation } from '../../blocks/math/useMathStepEvaluation';
import { buildStepsExplanationText } from '../../model/math/mathAnswerView';
import type {
  InputContentElement,
  InputDefinition,
  QuestionType,
  QuestionVersionResponse,
  SentenceToken,
} from '../../../content-studio/questions/types/Question';
import type { StudentInputDefinition } from '../../../student/types/StudentQuestion';
import {
  questionDisplayParts,
  questionDisplayText,
} from '../../../content-studio/questions/types/questionDisplay';
import { QUESTION_TYPE_LABELS } from '../../../content-studio/activities/constants/activityLabels';
import { parseExplanation } from '../../../task-editor/components/parseExplanation';
import { InteractivePdfCard } from './InteractivePdfCard';
import { InteractiveImageCard } from './InteractiveImageCard';
import { usePdfCardStateOptional } from '../../components/PdfCardStateContext';
import { usePdfOverlay } from '../../components/InteractivePdfOverlayContext';
import { SentenceBuilderPlayer } from '@/features/question-player/ui/SentenceBuilderPlayer';
import {
  isValidPresentationOrder,
  orderTokens,
} from '@/features/question-editor/lib/sentenceBuilderUtils';
import {
  checkInputAnswers,
  getInputCheckAvailability,
  hasBlankInputAnswer,
  isBlankAnswer,
  isSentenceBuilderAnswerCorrect,
} from '@/features/question-player/lib/answerCheck';
import type { InputCheckResult } from '@/features/question-player/lib/answerCheck';
import { resolveFeedbackVisibility } from '@/features/question-player/lib/answerFeedback';
import type { FeedbackVisibility } from '@/features/question-player/lib/answerFeedback';
import { InlineInputQuestionRenderer } from '../../../student/components/InlineInputQuestionRenderer';
import { QuestionYouTubeReadOnly } from '@/shared/youtube/QuestionYouTubeReadOnly';
import { LocalCheckFeedback } from './LocalCheckFeedback';
import type { LocalCheckDetail } from './LocalCheckFeedback';

const EMPTY_SENTENCE_TOKENS: SentenceToken[] = [];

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

function legacyNumberMathSource(version: QuestionVersionResponse | null | undefined): string | null {
  if (version?.questionType !== 'NUMBER' || version.content != null) return null;
  const match = /^\s*(\${1,2})([\s\S]+?)\1\s*$/.exec(version.questionText);
  return match?.[2]?.trim() ?? null;
}

/**
 * Read-only blank for one answer slot. Mirrors the export/print contract
 * (`.answer-blank`): an inline underline with no id and no input semantics.
 * The placeholder id stays in the answer model — it is never display content.
 */
function QuestionBlank(): ReactNode {
  return (
    <Box
      component="span"
      aria-label="Пропуск"
      sx={{
        display: 'inline-block',
        minWidth: 64,
        height: '0.95em',
        mx: 0.4,
        verticalAlign: 'baseline',
        borderBottom: '1.5px solid',
        // Matches the transparent card's light body text.
        borderColor: 'rgba(243,244,246,0.45)',
      }}
    />
  );
}

/**
 * Readable inline question body.
 *
 * The structured `content` document is the SSOT for placeholder types; its
 * TEXT/MATH/INPUT sequence is rebuilt by `questionDisplayParts`, so the
 * internal `[placeholderId]` projection stored in `questionText` is never
 * painted. Non-structured types and legacy rows without `content` keep the
 * previous `questionText` rendering (including KaTeX).
 */
function QuestionDisplay({
  version,
}: {
  version: QuestionVersionResponse | null | undefined;
}): ReactNode {
  const parts = useMemo(() => questionDisplayParts(version), [version]);

  if (parts.length === 0) {
    return <QuestionText text="Без текста" />;
  }

  return (
    <>
      {parts.map((part, i) => {
        if (part.kind === 'blank') return <QuestionBlank key={i} />;
        if (part.kind === 'math') return <QuestionText key={i} text={`$${part.latex}$`} />;
        if (part.kind === 'youtube') {
          return (
            <Box key={i} sx={{ my: 1.5, maxWidth: 640 }}>
              <QuestionYouTubeReadOnly data={part.data} />
            </Box>
          );
        }
        return <QuestionText key={i} text={part.text} />;
      })}
    </>
  );
}

const questionBodySx = {
  fontSize: '16px',
  lineHeight: '26px',
  color: '#F3F4F6',
  wordBreak: 'break-word',
  '& .katex': {
    fontSize: '1em',
  },
  '& .katex-display': {
    my: 0.5,
  },
};

/** Human-readable card title; never use the auto-generated “Вопрос N” label. */
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

function questionCardTitle(
  title: string | undefined,
  type: QuestionType | undefined,
  questionText?: string,
): string {
  const normalized = title?.trim();
  const normalizedText = questionText?.trim();
  if (
    normalized &&
    !UUID_RE.test(normalized) &&
    !normalized.startsWith('Вопрос') &&
    normalized !== normalizedText
  ) {
    return normalized;
  }
  return type ? QUESTION_TYPE_LABELS[type] ?? 'Вопрос' : 'Вопрос';
}

/**
 * Maximum width of the TEXT question card on the canvas.
 *
 * The card uses the Canvas working area, but NOT the whole of it: a task text
 * stretched over a 1200+ px column produces very long lines and hurts
 * readability. 860 px keeps the measure comfortable (≈ 90–110 characters per
 * line) while the card still uses most of a normal working area.
 *
 * The width is a MAXIMUM, not a fixed value: on a narrower working area the
 * card shrinks to what is available (minus its own insets), so it never
 * overflows the canvas.
 */
const QUESTION_CARD_MAX_WIDTH = 860;

/**
 * Shared transparent card shell for text question types, matching the
 * SENTENCE_BUILDER reference card on the canvas. Specialized interactive
 * PDF/image cards keep their own layout.
 *
 * `availableWidth` is the Canvas WORKING-AREA width in flow units (the pane
 * CSS px ÷ the live zoom, `useCanvasPaneWidth`). When it is known the card
 * fills the working area up to `QUESTION_CARD_MAX_WIDTH` — the long task text
 * and the inline answer fields then use a comfortable measure instead of
 * wrapping inside a narrow column. The width comes from the PANE, never from
 * the browser window (`100vw` would ignore the sidebar, the lesson header and
 * the pinned dock), and it is expressed in flow units, so the card keeps its
 * size at every zoom and never leaves the canvas. Outside the canvas
 * (preview, exported document) `availableWidth` is `null` and the card keeps
 * its fixed width.
 */
function QuestionCardShell({
  blockId,
  title,
  points,
  isSelected,
  isInsideLessonEditor,
  canMoveToTop,
  onMoveToTop,
  metadata,
  availableWidth,
  widthOverride,
  children,
}: {
  blockId: string;
  title: string;
  points?: number | null;
  isSelected: boolean;
  isInsideLessonEditor: boolean;
  canMoveToTop: boolean;
  onMoveToTop: () => void;
  metadata?: ReactNode;
  /** Canvas working-area width in flow units, or `null` outside the canvas. */
  availableWidth?: number | null;
  /** Locked unscaled card width when the canvas card is proportionally scaled. */
  widthOverride?: number | null;
  children: ReactNode;
}): ReactNode {
  // The working area, capped to the comfortable measure; on a narrow pane the
  // card shrinks to the available width (its own padding/border are inside it).
  const cardWidth =
    widthOverride != null && Number.isFinite(widthOverride) && widthOverride > 0
      ? widthOverride
      : availableWidth != null
        ? Math.min(QUESTION_CARD_MAX_WIDTH, availableWidth)
        : null;
  return (
    <Box
      data-testid="question-card"
      onClick={() => {
        if (isInsideLessonEditor) useEditorStore.getState().selectBlock(blockId);
      }}
      tabIndex={isInsideLessonEditor ? 0 : -1}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        // The 260 px floor is dropped on a narrow pane, so the card can never
        // overflow the working area horizontally.
        minWidth: cardWidth != null ? Math.min(260, cardWidth) : 260,
        width: cardWidth != null ? cardWidth : 'min(640px, 92vw)',
        maxWidth: 'none',
        boxSizing: 'border-box',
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
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flex: 1, minWidth: 0 }}>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 24,
              height: 24,
              color: '#9CA3AF',
              flexShrink: 0,
            }}
          >
            <QuestionIcon sx={{ fontSize: 20 }} />
          </Box>
          <Typography
            component="div"
            sx={{
              fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
              fontWeight: 600,
              fontSize: '20px',
              lineHeight: '28px',
              color: '#F3F4F6',
              flex: 1,
              minWidth: 0,
              wordBreak: 'break-word',
            }}
          >
            {title}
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
          <Tooltip title="Переместить наверх">
            <IconButton
              size="small"
              className="nodrag nopan"
              aria-label="Переместить наверх"
              disabled={!canMoveToTop}
              onPointerDownCapture={(event) => event.stopPropagation()}
              onMouseDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                onMoveToTop();
              }}
              sx={{
                color: '#9CA3AF',
                flexShrink: 0,
                '&:hover': { color: '#F3F4F6', bgcolor: 'rgba(255,255,255,0.06)' },
              }}
            >
              <MoveTopIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </Box>
      <Box sx={{ mt: '16px', width: '100%' }}>{children}</Box>
      {metadata && <Box sx={{ mt: '14px' }}>{metadata}</Box>}
    </Box>
  );
}

/**
 * Отпечаток данных, определяющих результат локальной проверки.
 *
 * Включены ровно те поля `InputDefinition`, которые читает зеркало
 * `answerCheck.ts` (`TextAnswerValidator` / `NumberAnswerValidator` /
 * `DecimalAnswerValidator` + `EvaluationMode`): идентификатор поля, тип,
 * эталонные ответы, настройки регистра/нормализации и оцениваемости.
 * Состав полей (порядок и id) тоже значим — от него зависят и агрегат
 * результата, и подписи «Поле N».
 *
 * НЕ включены `title`, `points`, `explanation`, `questionText` и прочие поля
 * версии: они не влияют на вычисление вердикта, поэтому их изменение не
 * должно сбрасывать ни результат, ни пользовательский ввод.
 */
function inputCheckFingerprint(inputs: InputDefinition[]): string {
  return inputs
    .map((definition) => [
      definition.id,
      definition.inputType,
      JSON.stringify(definition.correctAnswers ?? []),
      definition.caseSensitive ? '1' : '0',
      // null/undefined трактуются как true — как в серверном TextAnswerValidator.
      definition.trimWhitespace === false ? '0' : '1',
      definition.normalizeWhitespace === true ? '1' : '0',
      definition.normalizeYo === true ? '1' : '0',
      definition.evaluationMode ?? 'IMMEDIATE',
    ].join('\u001f'))
    .join('\u001e');
}

/**
 * Отпечаток канонических токенов SENTENCE_BUILDER.
 *
 * Оценка идёт по упорядоченной последовательности `tokenId`
 * (`isSentenceBuilderAnswerCorrect` → `SentenceBuilderAnswerEvaluator`), поэтому
 * значимы только идентификаторы токенов и их порядок. `presentationOrder` НЕ
 * включён: он влияет лишь на порядок предъявления банка слов, а не на
 * канонический ответ.
 */
function sentenceTokensFingerprint(tokens: SentenceToken[]): string {
  return tokens.map((token) => token.id).join('\u001e');
}

/**
 * Local answer DRAFT for the INPUT/FILL_GAPS body — a teacher-side preview.
 *
 * NOTHING leaves the browser:
 * - no `POST /api/v1/questions/{questionVersionId}/answer`;
 * - no `question_attempt` row is created;
 * - the authored question, the published version and the lesson document are
 *   never touched.
 *
 * The values live in the component state of THIS placement only, so two
 * placements of the same exercise never share an answer. The field structure
 * comes from the question version the card already displays (`content_json`
 * of the current version), which the author endpoint returns under
 * `QUESTION_VIEW` — the `QUESTION_ANSWER`-protected student endpoint is not
 * involved and is not required.
 *
 * `readOnly` is the editor's own flag: in a read-only lesson the values stay
 * visible but the fields cannot be edited and the local actions disappear.
 */
function LocalAnswerDraft({
  content,
  inputs,
  readOnly,
  draftKey,
  explanation,
  feedback,
}: {
  content: InputContentElement[];
  inputs: InputDefinition[];
  readOnly: boolean;
  /** Identity of the source question version — a change starts a new draft. */
  draftKey: string;
  /** Authored explanation, shown only after a completed local check. */
  explanation?: string | null;
  /**
   * Политика раскрытия (уровень 1 — вердикт, уровень 2 — авторская обратная
   * связь). Считается карточкой, чтобы правило жило в одном месте.
   */
  feedback: FeedbackVisibility;
}): ReactNode {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  // Результат хранится вместе с отпечатком данных, для которых он вычислен:
  // вердикт показывается только если он описывает ТЕКУЩИЕ проверяемые данные.
  const [check, setCheck] = useState<{ fingerprint: string; result: InputCheckResult } | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Отпечаток проверяемых данных: меняется, только если изменились эталоны,
  // настройки проверки или состав полей.
  const fingerprint = useMemo(() => inputCheckFingerprint(inputs), [inputs]);

  // Convert InputDefinition[] to StudentInputDefinition[] for the renderer.
  // StudentInputDefinition requires evaluationMode (defaults to IMMEDIATE).
  const studentInputDefinitions: StudentInputDefinition[] = useMemo(
    () =>
      inputs.map((d) => ({
        id: d.id,
        inputType: d.inputType,
        evaluationMode: d.evaluationMode ?? 'IMMEDIATE',
      })),
    [inputs],
  );

  // A different exercise (or a new version of it) starts from an empty draft:
  // answers never migrate from one question to another.
  useEffect(() => {
    setAnswers({});
    setCheck(null);
  }, [draftKey]);

  const handleAnswerChange = useCallback((id: string, value: string) => {
    // Any edit invalidates the previous check: the result must describe the
    // CURRENT input, never a stale one.
    setCheck(null);
    setAnswers((prev) => ({ ...prev, [id]: value }));
  }, []);

  const handleReset = useCallback(() => {
    setAnswers({});
    setCheck(null);
  }, []);

  const handleCheck = useCallback(() => {
    if (readOnly) return;
    setCheck({ fingerprint, result: checkInputAnswers(inputs, answers) });
  }, [answers, inputs, readOnly, fingerprint]);

  const availability = useMemo(() => getInputCheckAvailability(inputs), [inputs]);
  const allFilled = useMemo(
    () => !hasBlankInputAnswer(inputs, answers),
    [answers, inputs],
  );
  const hasAnyValue = useMemo(
    () => Object.values(answers).some((value) => !isBlankAnswer(value)),
    [answers],
  );
  // Проверка, вычисленная для ДРУГИХ данных (эталоны/настройки/состав полей
  // изменились), не показывается: иначе карточка показывала бы вердикт,
  // не соответствующий тому, что сейчас на экране. Сравнение выполняется
  // при рендере, поэтому промежуточного кадра со старым вердиктом не бывает.
  const activeResult = check && check.fingerprint === fingerprint ? check.result : null;
  const details = useMemo<LocalCheckDetail[]>(
    () => inputs.map((definition, index) => ({
      id: definition.id,
      label: `Поле ${index + 1}`,
      status: activeResult?.inputStatuses[definition.id] ?? 'NOT_EVALUATED',
    })),
    [inputs, activeResult],
  );
  // `NOT_EVALUATED` is not a user-facing check outcome: it only appears when
  // every field bypasses evaluation, and the check button is hidden in that
  // case (`getInputCheckAvailability`). Keep the banner honest if it happens.
  const checkStatus = activeResult == null || activeResult.status === 'NOT_EVALUATED'
    ? null
    : activeResult.status;

  const unavailableMessage = availability.available
    ? null
    : availability.reason === 'MISSING_CORRECT_ANSWERS'
      ? 'Для этого задания не задан правильный ответ, проверка недоступна.'
      : availability.reason === 'UNSUPPORTED_INPUT_TYPE'
        ? 'Проверка этого типа задания пока недоступна.'
        : 'Для этого задания проверка недоступна.';

  const hint = allFilled
    ? null
    : hasAnyValue
      ? 'Заполните все поля, чтобы проверить ответ.'
      : 'Введите ответ и нажмите „Проверить“.';

  const hasValue = useMemo(
    () => Object.values(answers).some((value) => value !== ''),
    [answers],
  );

  // Enter moves to the next field of THIS card. It never submits anything —
  // there is no server call in this component at all.
  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key !== 'Enter' || readOnly) return;
      const target = event.target as HTMLElement | null;
      const currentId = target?.getAttribute?.('data-input-id');
      if (!currentId) return;
      const fields = containerRef.current?.querySelectorAll<HTMLInputElement>(
        'input[data-input-id]',
      );
      if (!fields || fields.length === 0) return;
      const list = Array.from(fields);
      const index = list.findIndex(
        (field) => field.getAttribute('data-input-id') === currentId,
      );
      const next = index >= 0 ? list[index + 1] : undefined;
      if (!next) return;
      event.preventDefault();
      next.focus({ preventScroll: true });
    },
    [readOnly],
  );

  return (
    <Box
      ref={containerRef}
      className="nodrag nopan"
      onPointerDown={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      onKeyDown={handleKeyDown}
      sx={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch' }}
    >
      <InlineInputQuestionRenderer
        content={content}
        inputs={studentInputDefinitions}
        answers={answers}
        onAnswerChange={handleAnswerChange}
        disabled={readOnly}
        inputAppearance="inline"
        inputClassName="nodrag nopan"
        textSx={{ fontSize: '16px', lineHeight: 2.15, color: '#F3F4F6' }}
      />
      <Box
        sx={{
          mt: 1.5,
          display: 'flex',
          alignItems: 'center',
          gap: 1.5,
          flexWrap: 'wrap',
        }}
      >
        {!readOnly && availability.available && (
          <Button
            size="small"
            variant="contained"
            onClick={handleCheck}
            disabled={!allFilled}
            sx={{ textTransform: 'none' }}
          >
            Проверить
          </Button>
        )}
        {!readOnly && (
          <Button
            size="small"
            variant="outlined"
            startIcon={<ResetIcon />}
            onClick={handleReset}
            disabled={!hasValue}
            sx={{ textTransform: 'none' }}
          >
            Сбросить ответы
          </Button>
        )}
        <Typography sx={{ fontSize: '12px', lineHeight: '16px', color: '#9CA3AF' }}>
          Локальный предпросмотр: ответы не отправляются и нигде не сохраняются.
        </Typography>
      </Box>

      {!readOnly && !availability.available && (
        <LocalCheckFeedback status={null} unavailableMessage={unavailableMessage} />
      )}
      {availability.available && (activeResult != null || !readOnly) && (
        <LocalCheckFeedback
          status={checkStatus}
          details={details}
          // Уровень 2: авторское объяснение раскрывается только по политике
          // (ученику — после завершения всего задания). Вердикт (уровень 1)
          // показывается сразу после проверки.
          explanation={checkStatus != null && feedback.showExplanation ? explanation : null}
          hint={readOnly ? null : hint}
        />
      )}
    </Box>
  );
}

/** Do not repeat the type label when it is already the card title. */
function questionMetadataType(
  type: QuestionType | undefined,
  title: string,
): QuestionType | undefined {
  if (!type) return undefined;
  return title === (QUESTION_TYPE_LABELS[type] ?? type) ? undefined : type;
}

function QuestionCardMetadata({
  type,
  optionsCount,
}: {
  type?: QuestionType;
  optionsCount: number;
}): ReactNode {
  if (!type && optionsCount === 0) return null;
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
      {type && (
        <Typography sx={{ fontSize: '13px', lineHeight: '18px', color: '#9CA3AF' }}>
          {QUESTION_TYPE_LABELS[type] ?? type}
        </Typography>
      )}
      {optionsCount > 0 && (
        <Typography sx={{ fontSize: '13px', lineHeight: '18px', color: '#9CA3AF' }}>
          · {optionsCount} вариантов
        </Typography>
      )}
    </Box>
  );
}

function InteractivePdfSection({ block, exerciseId, points, readOnly }: { block: QuestionReferenceBlock; exerciseId: number; points?: number | null; readOnly?: boolean }): ReactNode {
  const [localCollapsed, setLocalCollapsed] = useState(false);

  // INTERACTIVE_PDF is a normal lesson block: render the card inline inside
  // its QUESTION_REFERENCE node in document flow (no overlay portal, no
  // absolute positioning). Collapse is local to this card placement; pinning
  // outside the flow is intentionally not offered for this block.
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
      readOnly={readOnly}
    />
  );
}

// Phase 9 M4: same section pattern for interactive images.
function InteractiveImageSection({ block, exerciseId, points, readOnly }: { block: QuestionReferenceBlock; exerciseId: number; points?: number | null; readOnly?: boolean }): ReactNode {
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
        readOnly={readOnly}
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
export interface QuestionReferenceCardProps {
  block: QuestionReferenceBlock;
  /**
   * Подтверждённое завершение ВСЕГО задания (не отдельного вопроса).
   *
   * Раскрытие авторской обратной связи (эталонный ответ, объяснение) ученику
   * разрешено только после такого подтверждения. Проверка отдельного вопроса
   * завершением задания не является, поэтому по умолчанию состояние —
   * «не завершено» (fail-closed).
   */
  assignmentCompleted?: boolean;
  /** Unscaled base width when the card is proportionally scaled on the canvas. */
  widthOverride?: number | null;
}

export function QuestionReferenceCard({
  block,
  assignmentCompleted = false,
  widthOverride,
}: QuestionReferenceCardProps): ReactNode {
  const theme = useTheme();
  const { data: question, isLoading, error } = useQuestion(block.data.questionId);
  const [sentenceAnswer, setSentenceAnswer] = useState<{ tokenIds: string[] }>({ tokenIds: [] });
  const [sentenceResult, setSentenceResult] = useState<'CORRECT' | 'INCORRECT' | null>(null);
  const [generatedExplanation, setGeneratedExplanation] = useState<string | null>(null);
  const mathSource = useMemo((): string => {
    const version = question?.currentVersion ?? question?.publishedVersion;
    const mathParts = questionDisplayParts(version)
      .filter((part) => part.kind === 'math')
      .map((part) => part.latex);
    if (mathParts.length > 0) return mathParts.join(' ');

    // Legacy NUMBER questions store display LaTeX in questionText, not content.
    return legacyNumberMathSource(version) ?? '';
  }, [question]);
  const mathStep = useMathStepEvaluation(mathSource);
  const canGenerateSteps = mathStep.analysis?.status === 'ok';

  // Генерация пошагового решения
  const handleGenerateSteps = useCallback(() => {
    if (!canGenerateSteps) return;
    const text = buildStepsExplanationText([{ index: 1, analysis: mathStep.analysis }]);
    if (text) {
      setGeneratedExplanation(text);
    }
  }, [canGenerateSteps, mathStep.analysis]);

  // ── Hooks must be unconditional (Rules of Hooks) ──
  const lessonEditorCtx = useContext(LessonEditorContext);
  const lessonId = lessonEditorCtx?.lessonId ?? null;
  const isSelected = useEditorStore((s) => s.selectedBlockIds.includes(block.id));
  const storeReadOnly = useEditorStore((s) => s.readOnly);
  const isInsideLessonEditor = lessonEditorCtx != null;
  /**
   * The editor's own read-only flag (`editorReadOnly` in LessonEditorPage:
   * archived lesson || no LESSON_EDIT || no lesson id).
   *
   * The context value is computed during render, while the store flag is set
   * in an effect and therefore lags by one render — the context wins inside
   * the editor. Outside the editor (no provider) the store flag is the only
   * available source.
   */
  const editorReadOnly = lessonEditorCtx ? lessonEditorCtx.readOnly : storeReadOnly;
  // Live rendered card size (canvas surface) so «Переместить наверх» uses the
  // actual geometry rather than the per-type floor — `undefined` in preview.
  const measureBlock = useBlockMeasurement();
  // Blocks that paint in another plane (the pinned band, the panel's
  // expanded PDF) occupy no canvas space — they must not push the moved
  // card down.
  const isCanvasBlock = useCanvasBlockPresence();
  // Live visible pane for the canvas branch. The pinned branch ignores it:
  // that card lives in a flex `order` container, not in React Flow flow space.
  const visiblePane = useCanvasVisiblePane();
  // The Canvas WORKING-AREA width in flow units — the text card fills it (the
  // long task text and the inline answer fields then use the whole width).
  // `null` outside the canvas surface (preview / published document): the card
  // keeps its fixed width there.
  const availableWidth = useCanvasPaneWidth();
  // The same card renders in two places: the canvas node (geometry command) and
  // the pinned flex band for SENTENCE_BUILDER (`order = position.y`, no canvas
  // node). The pinned band needs the "above the top row" branch; on the canvas
  // the command goes to the VISIBLE pane's padded top-left corner instead.
  // `undefined` outside the editor (preview).
  const isPinnedOverlayCard = usePdfCardStateOptional(block.id)?.pinned ?? false;

  // Derive display title early for delete confirmation (stable even while loading)
  const versionEarly = question?.currentVersion ?? question?.publishedVersion;
  const questionTypeEarly = versionEarly?.questionType;
  const isSentenceBuilderEarly = questionTypeEarly === 'SENTENCE_BUILDER';
  const sentenceTokensEarly = versionEarly?.sentenceBuilderContent?.tokens ?? EMPTY_SENTENCE_TOKENS;
  const canonicalTextEarly = sentenceTokensEarly.map((t) => t.text).join(' ');
  const questionTextEarly = versionEarly?.questionText ?? 'Без текста';
  const displayTitleEarly = isSentenceBuilderEarly
    ? (versionEarly?.title && !versionEarly.title.startsWith('Вопрос') ? versionEarly.title : 'Соберите предложение')
    : (questionDisplayText(versionEarly) || 'Без текста');
  const finalDisplayTitleEarly =
    isSentenceBuilderEarly && questionTextEarly.trim() === canonicalTextEarly.trim()
      ? 'Соберите предложение'
      : displayTitleEarly;

  /**
   * The sentence answer belongs to THIS placement and THIS question version.
   * A placement pointing to another exercise (or a new version) starts with an
   * empty answer and no result — the token ids of the previous version are
   * meaningless for the new one.
   */
  const sentenceDraftKey = `${block.data.questionId}:${versionEarly?.id ?? ''}`;
  useEffect(() => {
    setSentenceAnswer({ tokenIds: [] });
    setSentenceResult(null);
  }, [sentenceDraftKey]);

  /**
   * Канонические токены изменились (id/состав/порядок), а идентификатор
   * версии остался прежним: собранный ответ (id токенов) и прежний вердикт
   * больше не соответствуют структуре — сбрасываем их.
   *
   * Сброс выполняется В РЕНДЕРЕ (React применяет правку состояния до
   * коммита), поэтому промежуточного кадра со старым вердиктом или с
   * «урезанным» ответом не возникает. `presentationOrder` в отпечаток не
   * входит: он влияет только на порядок показа банка слов.
   */
  const sentenceFingerprint = useMemo(
    () => sentenceTokensFingerprint(sentenceTokensEarly),
    [sentenceTokensEarly],
  );
  const [sentenceFingerprintState, setSentenceFingerprintState] = useState(sentenceFingerprint);
  if (sentenceFingerprintState !== sentenceFingerprint) {
    setSentenceFingerprintState(sentenceFingerprint);
    setSentenceAnswer({ tokenIds: [] });
    setSentenceResult(null);
  }

  /** Any change invalidates the previous check (the result must stay current). */
  const handleSentenceAnswerChange = useCallback((next: { tokenIds: string[] }) => {
    setSentenceAnswer(next);
    setSentenceResult(null);
  }, []);

  /**
   * Удаление РАЗМЕЩЕНИЯ вопроса из урока — только канвас-блок
   * (`deleteBlock`). Исходная Activity / Exercise / Question остаются
   * в библиотеке: `activityId`/`questionId` — ссылки, не владение.
   * Явное удаление Activity — отдельная операция (LessonActivitiesWorkspace).
   */
  const handleDelete = useCallback(() => {
    if (!window.confirm(`Удалить задание "${finalDisplayTitleEarly}"?`)) return;
    useEditorStore.getState().deleteBlock(block.id);
  }, [block.id, finalDisplayTitleEarly]);

  // «Переместить наверх» for this block only (QUESTION_REFERENCE of the
  // exercise). Uses the shared canonical commit (setBlockPositions +
  // saveBlockLayout) — never presentation pin, never another block id. On the
  // canvas it goes to the VISIBLE working area's padded top-left corner; in
  // the pinned flex band it goes above the current top row (see
  // `MoveToTopOptions.pinned`). `visible` is ignored by the pinned branch.
  // Only the true hard blockers: missing lesson identity or document
  // readOnly. Do not over-gate — a disabled button looked dead in the UI.
  // The STORE flag gates this action: «Переместить наверх» is a document
  // mutation (`setBlockPositions`) and the store refuses it while read-only.
  // The store's `readOnly` is the source of truth for this action:
  // commitMoveToTop → setBlockPositions refuses while read-only. In the test
  // suite `setReadOnly(true)` is called directly to exercise the read-only
  // guard; on /edit the store flag is synced from `editorReadOnly` (archived /
  // unknown lifecycle / no edit permission) by an effect, so reading it here
  // correctly disables the button exactly when the document cannot mutate.
  const canMoveToTop = isInsideLessonEditor && lessonId != null && !storeReadOnly;
  const handleMoveToTop = () => {
    const storeReadOnlyAtClick = useEditorStore.getState().readOnly;
    if (lessonId == null) {
      return;
    }
    if (storeReadOnlyAtClick) {
      return;
    }
    commitMoveToTop(block.id, lessonId, measureBlock, {
      pinned: isPinnedOverlayCard,
      visible: visiblePane?.(),
      isCanvasBlock,
    });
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
  const storedPresentationOrder = version?.sentenceBuilderContent?.presentationOrder;
  const hasAuthoredPresentationOrder = isValidPresentationOrder(sentenceTokens, storedPresentationOrder);
  const sentencePresentationTokens = hasAuthoredPresentationOrder
    ? orderTokens(sentenceTokens, storedPresentationOrder)
    : sentenceTokens;
  const isSentenceBuilder = questionType === 'SENTENCE_BUILDER';
  const canonicalText = sentenceTokens.map((t) => t.text).join(' ');
  // Для SENTENCE_BUILDER не показываем каноническое предложение-ответ как заголовок
  const displayTitle = isSentenceBuilder
    ? (version?.title && !version.title.startsWith('Вопрос') ? version.title : 'Соберите предложение')
    : (questionDisplayText(version) || 'Без текста');
  // Дополнительная защита: если questionText совпадает с каноном — принудительно нейтральная инструкция
  const finalDisplayTitle =
    isSentenceBuilder && questionText.trim() === canonicalText.trim() ? 'Соберите предложение' : displayTitle;
  const isInteractivePdf = questionType === 'INTERACTIVE_PDF' && question.exerciseId != null;
  const isInteractiveImage = questionType === 'INTERACTIVE_IMAGE' && question.exerciseId != null;

  /**
   * Политика раскрытия обратной связи (единый источник — `answerFeedback.ts`).
   *
   * Внутри редактора урока карточку видит автор: он создатель вопроса и свою
   * авторскую обратную связь (эталонный ответ, объяснение) видит всегда.
   * Вне редактора (ученическая поверхность) действует политика уровня 2:
   * авторская обратная связь — только после подтверждённого завершения всего
   * задания и никогда в режиме `CREATOR_ONLY`.
   */
  const feedbackVisibility = resolveFeedbackVisibility({
    audience: isInsideLessonEditor ? 'AUTHOR' : 'STUDENT',
    answerFeedbackMode: version?.answerFeedbackMode ?? 'IMMEDIATE',
    assignmentCompleted,
  });

  // Interactive PDF — with pinned overlay support
  if (isInteractivePdf) {
    return <InteractivePdfSection block={block} exerciseId={question.exerciseId as number} points={points} readOnly={editorReadOnly} />;
  }

  // Interactive Image (Phase 9 M4) — same overlay pattern, shared card component
  if (isInteractiveImage) {
    return <InteractiveImageSection block={block} exerciseId={question.exerciseId as number} points={points} readOnly={editorReadOnly} />;
  }

  // ── Student-facing SENTENCE_BUILDER — transparent card on canvas ──
  if (isSentenceBuilder) {

    return (
      <Box
        data-testid="question-card-sentence-builder"
        onClick={() => {
          if (isInsideLessonEditor) useEditorStore.getState().selectBlock(block.id);
        }}
        tabIndex={isInsideLessonEditor ? 0 : -1}
        sx={{
          display: 'flex',
          flexDirection: 'column',
          minWidth: widthOverride != null ? Math.min(260, widthOverride) : 260,
          width: widthOverride != null ? widthOverride : 'min(640px, 92vw)',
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
            <Tooltip title="Переместить наверх">
              <IconButton
                size="small"
                className="nodrag nopan"
                aria-label="Переместить наверх"
                disabled={!canMoveToTop}
                onPointerDownCapture={(event) => event.stopPropagation()}
                onMouseDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  handleMoveToTop();
                }}
                sx={{
                  color: '#9CA3AF',
                  flexShrink: 0,
                  '&:hover': { color: '#F3F4F6', bgcolor: 'rgba(255,255,255,0.06)' },
                }}
              >
                <MoveTopIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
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
          <>
            <Box sx={{ width: '100%', mt: '24px' }}>
              <SentenceBuilderPlayer
                tokens={sentencePresentationTokens}
                value={sentenceAnswer}
                onChange={handleSentenceAnswerChange}
                disabled={editorReadOnly}
                shuffle={!hasAuthoredPresentationOrder}
              />
            </Box>
            <Box
              className="nodrag nopan"
              onPointerDown={(event) => event.stopPropagation()}
              onMouseDown={(event) => event.stopPropagation()}
              sx={{
                mt: '16px',
                display: 'flex',
                alignItems: 'center',
                gap: 1.5,
                flexWrap: 'wrap',
              }}
            >
              {!editorReadOnly && (
                <Button
                  size="small"
                  variant="contained"
                  onClick={() => {
                    setSentenceResult(
                      isSentenceBuilderAnswerCorrect(sentenceTokens, sentenceAnswer.tokenIds)
                        ? 'CORRECT'
                        : 'INCORRECT',
                    );
                  }}
                  disabled={sentenceAnswer.tokenIds.length !== sentenceTokens.length}
                  sx={{ textTransform: 'none' }}
                >
                  Проверить
                </Button>
              )}
              {!editorReadOnly && sentenceAnswer.tokenIds.length > 0
                && sentenceAnswer.tokenIds.length < sentenceTokens.length && (
                  <Typography sx={{ fontSize: '12px', lineHeight: '16px', color: '#9CA3AF' }}>
                    Соберите предложение полностью, чтобы проверить ответ.
                  </Typography>
                )}
            </Box>
            {!editorReadOnly && (
              <LocalCheckFeedback
                status={sentenceResult}
                // Уровень 2: объяснение раскрывается только по политике
                // (ученику — после завершения всего задания).
                explanation={sentenceResult != null && feedbackVisibility.showExplanation
                  ? version?.explanation
                  : null}
              />
            )}
          </>
        )}
        {sentenceTokens.length === 0 && (
          <LocalCheckFeedback
            status={null}
            unavailableMessage="Для этого задания проверка недоступна."
          />
        )}
      </Box>
    );
  }

  // ── Card chrome shared by the interactive and the read-only body ──
  const cardTitle = questionCardTitle(
    version?.title,
    questionType,
    questionDisplayText(version),
  );
  const metadataType = questionMetadataType(questionType, cardTitle);
  const metadata =
    metadataType || optionsCount > 0 ? (
      <QuestionCardMetadata type={metadataType} optionsCount={optionsCount} />
    ) : undefined;

  // ── INPUT/FILL_GAPS — LOCAL answer draft, no server round-trip ──
  //
  // The field structure is the structured `content` of the version the card
  // displays. The author endpoint (`QUESTION_VIEW`) already returns it, so
  // the `QUESTION_ANSWER`-protected student endpoint is NOT involved: no
  // answer is submitted and no `question_attempt` is created.
  const structuredContent = version?.content ?? null;
  // `content_json` is raw JSONB: a malformed/legacy row may carry a null
  // list. The same defensive read as `deserializeContentBlocks`.
  const contentElements = structuredContent?.content ?? [];
  const inputDefinitions = structuredContent?.inputs ?? [];
  const hasLocalInputFields = contentElements.some(
    (element) => element.type === 'INPUT' && Boolean(element.id),
  );

  if (hasLocalInputFields && structuredContent) {
    return (
      <QuestionCardShell
        blockId={block.id}
        title={cardTitle}
        points={points}
        isSelected={isSelected}
        isInsideLessonEditor={isInsideLessonEditor}
        canMoveToTop={canMoveToTop}
        onMoveToTop={handleMoveToTop}
        metadata={metadata}
        availableWidth={availableWidth}
        widthOverride={widthOverride}
      >
        <LocalAnswerDraft
          content={contentElements}
          inputs={inputDefinitions}
          readOnly={editorReadOnly}
          draftKey={`${block.data.questionId}:${version?.id ?? ''}`}
          explanation={version?.explanation ?? null}
          feedback={feedbackVisibility}
        />
      </QuestionCardShell>
    );
  }

  // Default read-only card for other text question types
  return (
    <QuestionCardShell
      blockId={block.id}
      title={cardTitle}
      points={points}
      isSelected={isSelected}
      isInsideLessonEditor={isInsideLessonEditor}
      canMoveToTop={canMoveToTop}
      onMoveToTop={handleMoveToTop}
      metadata={metadata}
      availableWidth={availableWidth}
      widthOverride={widthOverride}
    >
      <Typography component="div" sx={questionBodySx}>
        <QuestionDisplay version={version} />
      </Typography>
      {questionType === 'INPUT' || questionType === 'FILL_GAPS' ? (
        <Typography sx={{ mt: 1.5, fontSize: '13px', lineHeight: '18px', color: '#9CA3AF' }}>
          Поля ввода недоступны: у версии вопроса нет структурированного содержимого.
        </Typography>
      ) : null}

      {/* Кнопка «Вставить шаги» */}
      <Box sx={{ mt: 2, pt: 2, borderTop: '1px solid', borderColor: 'divider' }}>
        {!generatedExplanation ? (
          <Button
            size="small"
            variant="outlined"
            onClick={handleGenerateSteps}
            disabled={!canGenerateSteps}
            sx={{ textTransform: 'none' }}
          >
            Вставить шаги
          </Button>
        ) : (
          <Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
              <Typography variant="caption" sx={{ textTransform: 'uppercase', fontWeight: 600 }}>
                Объяснение
              </Typography>
              <Button size="small" onClick={() => setGeneratedExplanation(null)}>
                Скрыть
              </Button>
            </Box>
            <Box sx={{ fontSize: '0.9375rem', lineHeight: 1.7 }}>
              {parseExplanation(generatedExplanation).map((seg, i) => {
                if (seg.type === 'text') {
                  const lines = seg.content.split('\n');
                  return lines.map((line, j) => (
                    <Box key={`${i}-${j}`} component="span">
                      {j > 0 && <br />}
                      {line}
                    </Box>
                  ));
                }
                return (
                  <Box
                    key={i}
                    dangerouslySetInnerHTML={{ __html: seg.html }}
                    sx={{ display: 'block', textAlign: 'center', my: 0.5 }}
                  />
                );
              })}
            </Box>
          </Box>
        )}
        {mathStep.analysis && !canGenerateSteps ? (
          <Typography variant="caption" sx={{ display: 'block', mt: 1, color: 'text.secondary' }}>
            Выражение не распознано, пошаговое решение недоступно
          </Typography>
        ) : null}
      </Box>
    </QuestionCardShell>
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
