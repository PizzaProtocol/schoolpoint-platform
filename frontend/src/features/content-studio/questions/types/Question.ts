export type QuestionType = 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TRUE_FALSE' | 'SHORT_TEXT' | 'NUMBER' | 'INPUT' | 'MATCHING' | 'ORDERING' | 'EXPRESSION' | 'FILL_IN_BLANKS' | 'FILL_GAPS' | 'INTERACTIVE_PDF' | 'INTERACTIVE_IMAGE' | 'SENTENCE_BUILDER';

export type InputType = 'TEXT' | 'NUMBER' | 'DECIMAL';

/**
 * Per-input evaluation mode (mirrors the backend `EvaluationMode`).
 *
 * The authoring UI never writes this field, so new questions always carry
 * `undefined` (backend default: IMMEDIATE). Legacy/hand-edited versions can
 * still contain it, and the local lesson preview must respect it instead of
 * guessing: `NO_EVALUATION` inputs are "not evaluated", not "incorrect".
 */
export type EvaluationMode = 'IMMEDIATE' | 'DEFERRED' | 'NO_EVALUATION';

export type QuestionStatus = 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED' | 'ARCHIVED';

export type AnswerFeedbackMode = 'CREATOR_ONLY' | 'IMMEDIATE' | 'AFTER_COMPLETION';

export type ContentBlockType = 'text' | 'math' | 'answer_placeholder' | 'image' | 'YOUTUBE';

export type YoutubeBlockAspectRatio = '16:9' | '9:16';

/**
 * Persisted YouTube block data inside a question content element.
 * Intentionally has no `position`/`x`/`y` (question flow is linear, array
 * order is the layout) and no `isPlaying` (runtime UI state only).
 */
export interface YoutubeBlockData {
  url: string;
  videoId: string;
  title: string;
  startTime?: number;
  aspectRatio: YoutubeBlockAspectRatio;
  controls?: boolean;
  allowFullscreen?: boolean;
  embeddable?: boolean;
}

export interface YoutubeContentBlock {
  type: 'YOUTUBE';
  id: string;
  data: YoutubeBlockData;
}

export interface TextContentBlock {
  type: 'text';
  id: string;
  value: string;
}

export interface MathContentBlock {
  type: 'math';
  id: string;
  latex: string;
  displayMode?: boolean;
}

export interface AnswerPlaceholderContentBlock {
  type: 'answer_placeholder';
  id: string;
  expectedType: 'NUMBER' | 'EXPRESSION' | 'TEXT' | 'DECIMAL';
  /**
   * Исходный текст, закрытый пропуском (текст автора до разбиения блока).
   *
   * Нужен, чтобы удаление пропуска восстановило предложение ТОЧНО ТАК, как
   * оно было написано: «правильный ответ» автор может изменить (синоним,
   * допустимые варианты), и восстановление ответа искажало бы предложение.
   *
   * Поле НЕ сериализуется на бэкенд (`serializeContentBlocks` читает только
   * `id`/`expectedType`) — контракт payload не меняется. Для вопросов,
   * загруженных с сервера, поле отсутствует: там используется первый вариант
   * ответа.
   */
  sourceText?: string;
}

export interface ImageContentBlock {
  type: 'image';
  id: string;
  url: string;
  caption?: string;
}

export type ContentBlock =
  | TextContentBlock
  | MathContentBlock
  | AnswerPlaceholderContentBlock
  | ImageContentBlock
  | YoutubeContentBlock;

export function isTextBlock(b: ContentBlock): b is TextContentBlock { return b.type === 'text'; }
export function isMathBlock(b: ContentBlock): b is MathContentBlock { return b.type === 'math'; }
export function isPlaceholderBlock(b: ContentBlock): b is AnswerPlaceholderContentBlock { return b.type === 'answer_placeholder'; }
export function isImageBlock(b: ContentBlock): b is ImageContentBlock { return b.type === 'image'; }
export function isYoutubeBlock(b: ContentBlock): b is YoutubeContentBlock { return b.type === 'YOUTUBE'; }

export function isChoiceType(t: QuestionType): boolean {
  return t === 'SINGLE_CHOICE' || t === 'MULTIPLE_CHOICE' || t === 'TRUE_FALSE';
}

export interface ChoiceOption {
  id: string;
  text: string;
  isCorrect: boolean;
}

export interface NumberAnswerSchema {
  kind: 'number';
  correctValue: string;
}

export interface ExpressionAnswerSchema {
  kind: 'expression';
  correctLatex: string;
}

export interface FillInBlanksAnswerSchema {
  kind: 'fill_in_blanks';
  placeholders: Record<string, string>;
}

export interface ChoiceAnswerSchema {
  kind: 'choice';
  options: ChoiceOption[];
}

export type AnswerSchema = NumberAnswerSchema | ExpressionAnswerSchema | FillInBlanksAnswerSchema | ChoiceAnswerSchema;

export interface ComposedQuestionContent {
  contentBlocks: ContentBlock[];
  answerSchema: AnswerSchema;
}

/* ── Legacy types (backend-compatible serialization) ── */

export interface InputContentElement {
  type: 'TEXT' | 'INPUT' | 'MATH' | 'YOUTUBE';
  value?: string;
  id?: string;
  position?: { x: number; y: number };
  /** YOUTUBE block data (no position; shared youtube-block-data contract). */
  data?: YoutubeBlockData;
}

export interface InputDefinition {
  id: string;
  inputType: InputType;
  correctAnswers: string[];
  caseSensitive: boolean;
  trimWhitespace?: boolean | null;
  normalizeWhitespace?: boolean | null;
  normalizeYo?: boolean | null;
  /** Optional in the authored payload; `undefined` means IMMEDIATE (backend default). */
  evaluationMode?: EvaluationMode | null;
}

export interface InputQuestionContent {
  content: InputContentElement[];
  inputs: InputDefinition[];
}

export interface PlaceholderSettings {
  caseSensitive: boolean;
  trimWhitespace: boolean;
  normalizeWhitespace: boolean;
  normalizeYo: boolean;
}

export interface SerializeContentOptions {
  correctAnswersByPlaceholder?: Record<string, string[]>;
  placeholderSettings?: Record<string, PlaceholderSettings>;
}

export interface QuestionOption {
  id: string;
  text: string;
  correct: boolean;
  orderNumber: number;
}

export interface TagResponse {
  id: string;
  name: string;
  color: string;
}

export interface SentenceToken {
  id: string;
  text: string;
}

export interface SentenceBuilderContent {
  /** Canonical answer: the array order is the correct sentence. */
  tokens: SentenceToken[];
  /**
   * Token ids in the order shown to the student. Optional for legacy questions:
   * missing/invalid means the backend keeps the historical random shuffle.
   * This field never changes the canonical answer.
   */
  presentationOrder?: string[] | null;
}

export interface SentenceBuilderAnswer {
  tokenIds: string[];
}

export interface QuestionVersionResponse {
  id: string;
  versionNumber: number;
  title: string;
  questionText: string;
  explanation: string;
  questionType: QuestionType;
  difficultyLevel: number;
  points: number;
  xpReward: number | null;
  status: QuestionStatus;
  contentScope: string;
  subjectId: number | null;
  topicId: number | null;
  chapterId: number | null;
  version: number;
  tags: TagResponse[];
  options: QuestionOption[];
  content: InputQuestionContent | null;
  sentenceBuilderContent: SentenceBuilderContent | null;
  answerFeedbackMode: AnswerFeedbackMode;
  createdAt: string;
}

export interface QuestionResponse {
  id: string;
  createdBy: number;
  exerciseId: number | null;
  currentVersion: QuestionVersionResponse | null;
  publishedVersion: QuestionVersionResponse | null;
  snapshotId: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
  versions: QuestionVersionResponse[];
}

export interface CreateQuestionRequest {
  title: string;
  questionText: string;
  explanation?: string;
  questionType: QuestionType;
  difficultyLevel: number;
  points: number;
  xpReward?: number;
  exerciseId: number;
  tagIds?: string[];
  options?: { text: string; correct: boolean; orderNumber: number }[];
  correctAnswer?: string;
  content?: InputQuestionContent;
  sentenceBuilderContent?: SentenceBuilderContent;
  answerFeedbackMode?: AnswerFeedbackMode;
}

export interface UpdateQuestionRequest {
  title: string;
  questionText: string;
  explanation?: string;
  questionType: QuestionType;
  difficultyLevel: number;
  points: number;
  xpReward?: number;
  subjectId?: number;
  topicId?: number;
  chapterId?: number;
  tagIds?: string[];
  options?: { id?: string; text: string; correct: boolean; orderNumber: number }[];
  correctAnswer?: string;
  content?: InputQuestionContent;
  sentenceBuilderContent?: SentenceBuilderContent;
  answerFeedbackMode?: AnswerFeedbackMode;
  expectedVersion: number;
}

export interface SubmitInputAnswerRequest {
  questionVersionId: string;
  answers: Record<string, string>;
}

export interface InputAnswerResult {
  questionVersionId: string;
  inputResults: Record<string, boolean>;
  correct: boolean;
  earnedPoints: number;
  maxPoints: number;
}

/* ── Serialization: ComposedQuestionContent → backend format ── */

export function serializeContentBlocks(
  blocks: ContentBlock[],
  options?: SerializeContentOptions,
): InputQuestionContent {
  const content: InputContentElement[] = [];
  const inputs: InputDefinition[] = [];

  for (const block of blocks) {
    switch (block.type) {
      case 'text':
        content.push({ type: 'TEXT', value: block.value });
        break;
      case 'math':
        content.push({ type: 'MATH', value: block.latex });
        break;
      case 'answer_placeholder': {
        content.push({ type: 'INPUT', id: block.id });
        const settings = options?.placeholderSettings?.[block.id];
        inputs.push({
          id: block.id,
          inputType: block.expectedType === 'NUMBER' ? 'NUMBER' : block.expectedType === 'DECIMAL' ? 'DECIMAL' : 'TEXT',
          correctAnswers: options?.correctAnswersByPlaceholder?.[block.id] ?? [],
          caseSensitive: settings?.caseSensitive ?? false,
          ...(settings && {
            trimWhitespace: settings.trimWhitespace,
            normalizeWhitespace: settings.normalizeWhitespace,
            normalizeYo: settings.normalizeYo,
          }),
        });
        break;
      }
      case 'image':
        content.push({ type: 'TEXT', value: block.caption ? `[${block.caption}]` : '' });
        break;
      case 'YOUTUBE': {
        const data = sanitizeYoutubeBlockData(block.data);
        if (data) content.push({ type: 'YOUTUBE', data });
        break;
      }
    }
  }

  return { content, inputs };
}

/**
 * Whitelist persisted YouTube fields (no runtime `isPlaying`, no position).
 * Shared by serialization and deserialization so the question JSON stays in
 * sync with the backend shared youtube-block-data schema.
 */
export function sanitizeYoutubeBlockData(value: unknown): YoutubeBlockData | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.url !== 'string' || raw.url.trim().length === 0) return null;
  if (typeof raw.videoId !== 'string' || raw.videoId.trim().length === 0) return null;
  const videoId = raw.videoId.trim();
  const title =
    typeof raw.title === 'string' && raw.title.trim().length > 0
      ? raw.title.slice(0, 255)
      : videoId;
  const aspectRatio: YoutubeBlockAspectRatio = raw.aspectRatio === '9:16' ? '9:16' : '16:9';
  const data: YoutubeBlockData = {
    url: raw.url.trim(),
    videoId,
    title,
    aspectRatio,
  };
  if (typeof raw.startTime === 'number' && Number.isFinite(raw.startTime) && raw.startTime >= 0) {
    data.startTime = raw.startTime;
  }
  if (typeof raw.controls === 'boolean') data.controls = raw.controls;
  if (typeof raw.allowFullscreen === 'boolean') data.allowFullscreen = raw.allowFullscreen;
  if (typeof raw.embeddable === 'boolean') data.embeddable = raw.embeddable;
  return data;
}

export function createYoutubeContentBlock(data: YoutubeBlockData): YoutubeContentBlock {
  return {
    type: 'YOUTUBE',
    id: crypto.randomUUID(),
    data: sanitizeYoutubeBlockData(data) ?? data,
  };
}

export function serializeChoiceOptions(options: ChoiceOption[]): { text: string; correct: boolean; orderNumber: number }[] {
  return options
    .filter((o) => o.text.trim())
    .map((o, i) => ({ text: o.text.trim(), correct: o.isCorrect, orderNumber: i + 1 }));
}

/* ── Deserialization: backend format → ComposedQuestionContent ── */

export function deserializeContentBlocks(
  content: InputQuestionContent | null,
): ContentBlock[] {
  if (!content?.content?.length) {
    return [];
  }

  const inputDefs = new Map((content.inputs ?? []).map((inp) => [inp.id, inp]));

  return content.content
    .map((el): ContentBlock | null => {
    switch (el.type) {
      case 'TEXT':
        return { type: 'text', id: crypto.randomUUID(), value: el.value ?? '' } as TextContentBlock;
      case 'MATH':
        return { type: 'math', id: crypto.randomUUID(), latex: el.value ?? '' } as MathContentBlock;
      case 'INPUT': {
        const def = inputDefs.get(el.id ?? '');
        return {
          type: 'answer_placeholder',
          id: el.id ?? crypto.randomUUID(),
          expectedType: def?.inputType === 'NUMBER' ? 'NUMBER' : def?.inputType === 'DECIMAL' ? 'DECIMAL' : 'TEXT',
        } as AnswerPlaceholderContentBlock;
      }
      case 'YOUTUBE': {
        const data = sanitizeYoutubeBlockData(el.data);
        if (!data) return null;
        return { type: 'YOUTUBE', id: crypto.randomUUID(), data } as YoutubeContentBlock;
      }
      default:
        return { type: 'text', id: crypto.randomUUID(), value: el.value ?? '' } as TextContentBlock;
    }
  })
    .filter((block): block is ContentBlock => block != null);
}

export function extractPlaceholderSettingsFromInputs(
  inputs: InputDefinition[],
): Record<string, PlaceholderSettings> {
  const result: Record<string, PlaceholderSettings> = {};
  for (const input of inputs) {
    result[input.id] = {
      caseSensitive: input.caseSensitive,
      trimWhitespace: input.trimWhitespace ?? true,
      normalizeWhitespace: input.normalizeWhitespace ?? true,
      normalizeYo: input.normalizeYo ?? true,
    };
  }
  return result;
}

export function deserializeChoiceOptions(options: QuestionOption[]): ChoiceOption[] {
  if (!options.length) {
    return [
      { id: 'opt_1', text: '', isCorrect: true },
      { id: 'opt_2', text: '', isCorrect: false },
    ];
  }
  return options.map((o) => ({
    id: o.id,
    text: o.text,
    isCorrect: o.correct,
  }));
}
