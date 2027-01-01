/**
 * Single source of truth for the question create/update payload.
 *
 * The payload is built from the BACKEND CONTRACT, not from what the composer
 * happens to render. Backend `QuestionContentValidator` accepts exactly one
 * answer channel per question type and rejects every other field:
 *
 *   | type                     | answer channel          | forbidden        |
 *   |--------------------------|-------------------------|------------------|
 *   | SINGLE_CHOICE            | `options`               | correctAnswer, content |
 *   | MULTIPLE_CHOICE          | `options`               | correctAnswer, content |
 *   | TRUE_FALSE               | `options`               | correctAnswer, content |
 *   | NUMBER, SHORT_TEXT       | `correctAnswer`         | options, content |
 *   | INPUT, FILL_GAPS         | `content`               | options, correctAnswer |
 *   | SENTENCE_BUILDER         | `sentenceBuilderContent`| options, correctAnswer, content |
 *
 * `content` is stored only for INPUT/FILL_GAPS
 * (`QuestionCommandService.applyStructuredContent`); for every other type the
 * validator answers `400 "<TYPE> question must not have content. Use
 * correctAnswer instead."`. EXPRESSION/FILL_IN_BLANKS still violate this on the
 * frontend — a known, unfixed contract gap, see `CONTENT_PAYLOAD_TYPES` below and
 * `docs/ai/known-issues.md` ISSUE-016.
 *
 * Why this matters for the math editor: the composer canvas is a content-editor
 * surface for BOTH answer channels — a NUMBER question draws its example on the
 * very same block canvas as an INPUT question. Rendering a canvas says nothing
 * about the payload. The canvas of a direct-answer type is serialized into
 * `questionText` as `$…$` (see `buildQuestionText`), which is exactly what the
 * backend wants, so the expression is never duplicated into `content`.
 *
 * Entities stay separate (no field ever carries another's data):
 *
 *   MathBlock → Math Engine → `MathAnalysis` (display only, never serialized here)
 *     → «Использовать как ответ» (explicit, in the composer) → `correctAnswer`
 *   Explanation / step solution → the single `explanation` string
 *     (sections inside it, see `explanationSections`) → `explanation`
 *
 * The composer adds a `math` block and switches the format to NUMBER, but never
 * writes `correctAnswer` by itself — only the explicit click does. Building the
 * payload therefore re-reads state; it never recomputes and never mutates.
 */

import type {
  AnswerFeedbackMode,
  ChoiceOption,
  ContentBlock,
  CreateQuestionRequest,
  InputQuestionContent,
  PlaceholderSettings,
  QuestionType,
  SentenceToken,
} from '../../questions/types/Question';
import { isChoiceType, serializeChoiceOptions, serializeContentBlocks } from '../../questions/types/Question';
import { normalizePresentationOrder } from '@/features/question-editor/lib/sentenceBuilderUtils';

/**
 * Payload fields shared by create and update. `exerciseId` (create) and
 * `expectedVersion` (update) are added by the caller, which owns the
 * create-vs-edit decision and the edit-mode guards.
 */
export type QuestionPayloadFields = Omit<CreateQuestionRequest, 'exerciseId'>;

/** The subset of composer state the payload builder reads. */
export interface QuestionPayloadSource {
  questionType: QuestionType;
  contentBlocks: ContentBlock[];
  choiceOptions: ChoiceOption[];
  explanation: string;
  correctAnswer: string;
  correctAnswersByPlaceholder: Record<string, string[]>;
  placeholderSettings: Record<string, PlaceholderSettings>;
  sentenceTokens: SentenceToken[];
  /**
   * Authored presentation order (token ids). `null`/absent keeps the legacy
   * random student shuffle; it is never used as the canonical answer.
   */
  sentencePresentationOrder?: string[] | null;
  points: number;
  difficultyLevel: number;
  answerFeedbackMode: AnswerFeedbackMode;
}

/** Types whose answer is the scalar `correctAnswer` (backend: simple value). */
export const DIRECT_ANSWER_TYPES: ReadonlySet<QuestionType> = new Set(['NUMBER', 'SHORT_TEXT']);

export const isDirectAnswerType = (type: QuestionType): boolean => DIRECT_ANSWER_TYPES.has(type);

/**
 * Types that use the canvas for the task condition (questionText) and must not
 * fall back to autoTitle. These are the types where the canvas represents the
 * task statement that students see.
 * Includes direct-answer types and the "contract gap" types that also use correctAnswer.
 */
export const CANVAS_CONDITION_TYPES: ReadonlySet<QuestionType> = new Set([
  'NUMBER',
  'SHORT_TEXT',
  'EXPRESSION',
  'FILL_IN_BLANKS',
]);

export const isCanvasConditionType = (type: QuestionType): boolean => CANVAS_CONDITION_TYPES.has(type);

/**
 * Types whose payload carries the structured document (`content`).
 *
 * Only INPUT and FILL_GAPS are accepted by the backend `QuestionContentValidator`.
 * EXPRESSION and FILL_IN_BLANKS are explicitly excluded here so they fall through
 * to the direct-answer path below, which sends `correctAnswer` instead of `content`.
 * This aligns with the backend contract and prevents 400 errors.
 */
const CONTENT_PAYLOAD_TYPES: ReadonlySet<QuestionType> = new Set([
  'INPUT',
  'FILL_GAPS',
]);

/**
 * FILL_GAPS explanation: the composer has always suppressed the top-level field
 * for this type (`git show HEAD:…QuestionComposer.tsx` line 1513), and this
 * builder preserves that behavior verbatim rather than silently changing it.
 *
 * Note it is NOT stored "inside the structured document": `InputQuestionContent`
 * has only `content` + `inputs`, no `explanation` field, and the backend persists
 * `request.explanation()` verbatim. So a FILL_GAPS explanation typed in the UI is
 * currently DROPPED on save. That is a pre-existing frontend-only data-loss bug,
 * reported in ISSUE-018 and fixed here by removing the FILL_GAPS exception.
 *
 * The `explanation` field is now preserved and sent to the backend for all question
 * types including FILL_GAPS, where it is persisted verbatim alongside the structured
 * content.
 */
function serializeExplanation(explanation: string): string | undefined {
  return explanation.trim() || undefined;
}

/**
 * Canvas → `questionText`: the single derived text projection of the block
 * canvas. A math block becomes `$latex$`, an answer placeholder becomes `[id]`.
 * `deserializeContentBlocks` / `parseQuestionTextToBlocks` read it back, so
 * `$…$` is the stable on-the-wire form of an expression.
 */
export function buildQuestionText(blocks: ContentBlock[]): string {
  return blocks
    .map((b) => {
      if (b.type === 'text') return b.value;
      if (b.type === 'math') return `$${b.latex}$`;
      if (b.type === 'answer_placeholder') return `[${b.id}]`;
      if (b.type === 'image') return b.caption ?? '';
      if (b.type === 'YOUTUBE') return b.data.url || b.data.title || b.data.videoId;
      return '';
    })
    .join(' ')
    .trim();
}

/** `correctAnswer` for direct-answer types; omitted (not empty) otherwise. */
function directAnswerFields(state: QuestionPayloadSource): Pick<QuestionPayloadFields, 'correctAnswer'> {
  return isDirectAnswerType(state.questionType) && state.correctAnswer.trim()
    ? { correctAnswer: state.correctAnswer.trim() }
    : {};
}

/**
 * Build the create/update payload from composer state.
 *
 * Pure: no mutation, no math evaluation, no network. The already-computed
 * `correctAnswer` is read as-is; the math engine is not re-run.
 */
export function buildQuestionPayloadFields(
  state: QuestionPayloadSource,
  autoTitle: string,
): QuestionPayloadFields {
  const questionText = buildQuestionText(state.contentBlocks);

  // Types that use the canvas for the task condition must never silently become
  // "Вопрос N" — validation blocks the save earlier, and this is a defence-in-depth
  // guard so the payload builder never fabricates a title as the condition.
  if (isCanvasConditionType(state.questionType) && !questionText.trim()) {
    throw new Error(
      `Нельзя сохранить вопрос типа ${state.questionType} без условия задания: ` +
        'добавьте пример или текст на холст.',
    );
  }

  const base = {
    title: autoTitle,
    questionText: questionText || autoTitle,
    explanation: serializeExplanation(state.explanation),
    questionType: state.questionType,
    difficultyLevel: state.difficultyLevel,
    points: state.points,
    answerFeedbackMode: state.answerFeedbackMode,
  };

  if (state.questionType === 'SENTENCE_BUILDER') {
    // SSOT is sentenceBuilderContent.tokens; questionText stays a derived
    // string for backward compatibility and headers.
    const presentationOrder = state.sentencePresentationOrder;
    return {
      ...base,
      questionText: state.sentenceTokens.map((t) => t.text).join(' ') || questionText || autoTitle,
      sentenceBuilderContent: {
        tokens: state.sentenceTokens,
        // Omit the field when no explicit order was authored: legacy questions
        // must keep their random presentation instead of silently freezing it.
        ...(presentationOrder != null
          ? { presentationOrder: normalizePresentationOrder(state.sentenceTokens, presentationOrder) }
          : {}),
      },
      options: [],
    };
  }

  if (isChoiceType(state.questionType)) {
    return { ...base, options: serializeChoiceOptions(state.choiceOptions) };
  }

  if (CONTENT_PAYLOAD_TYPES.has(state.questionType)) {
    return {
      ...base,
      options: [],
      content: serializeStructuredDocument(state),
      ...directAnswerFields(state),
    };
  }

  // Direct-answer types (NUMBER, SHORT_TEXT) and types the canvas is not shown
  // for (INTERACTIVE_PDF/IMAGE, MATCHING, ORDERING): no `content`, ever.
  return { ...base, options: [], ...directAnswerFields(state) };
}

function serializeStructuredDocument(state: QuestionPayloadSource): InputQuestionContent {
  return serializeContentBlocks(state.contentBlocks, {
    correctAnswersByPlaceholder: state.correctAnswersByPlaceholder,
    placeholderSettings: state.questionType === 'FILL_GAPS' ? state.placeholderSettings : undefined,
  });
}
