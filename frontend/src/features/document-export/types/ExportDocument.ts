/**
 * Canonical ExportDocument — the single intermediate representation
 * consumed by both the Paged.js preview and the Playwright PDF renderer.
 *
 * Editors (Exercise, Lesson) produce this model via their domain mappers.
 * The renderer never knows about Question/Exercise/Lesson internals.
 */

/* ── Audience ───────────────────────────────────────────────────────────── */

export type ExportAudience = 'TEACHER' | 'STUDENT';

/* ── Inline content ─────────────────────────────────────────────────────── */

export type ExportInlineMark =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strikethrough'
  | 'inlineCode'
  | { type: 'simple'; value: string }
  | { type: 'textColor'; color: string }
  | { type: 'fontSize'; value: number };

export interface ExportTextNode {
  type: 'text';
  text: string;
  marks?: ExportInlineMark[];
}

export interface ExportLinkNode {
  type: 'link';
  url: string;
  children: ExportTextNode[];
}

export interface ExportMathInlineNode {
  type: 'math';
  latex: string;
}

export interface ExportInputInlineNode {
  type: 'input';
  inputId: string;
  expectedType: string;
  /** Teacher-only: correct answer for this blank. Absent for STUDENT. */
  correctAnswer?: string;
}

export interface ExportYoutubeInlineNode {
  type: 'youtube';
  url?: string;
  videoId?: string;
  title?: string;
}

export type ExportInlineNode =
  | ExportTextNode
  | ExportLinkNode
  | ExportMathInlineNode
  | ExportInputInlineNode
  | ExportYoutubeInlineNode;

export interface ExportParagraph {
  type: 'paragraph';
  children: ExportInlineNode[];
}

export interface ExportListItem {
  type: 'list-item';
  children: ExportBlockChild[];
}

export interface ExportListNode {
  type: 'list';
  ordered: boolean;
  items: ExportListItem[];
}

export type ExportBlockChild = ExportParagraph | ExportListNode | ExportInlineNode;

/* ── Block types ────────────────────────────────────────────────────────── */

export interface ExportTextBlock {
  type: 'text';
  id: string;
  children: ExportBlockChild[];
}

export interface ExportHeadingBlock {
  type: 'heading';
  id: string;
  level: 1 | 2 | 3 | 4 | 5 | 6;
  children: ExportInlineNode[];
}

export interface ExportQuoteBlock {
  type: 'quote';
  id: string;
  children: ExportBlockChild[];
}

export interface ExportCalloutBlock {
  type: 'callout';
  id: string;
  variant: string;
  label: string;
  iconDataUrl: string;
  children: ExportBlockChild[];
}

export interface ExportDividerBlock {
  type: 'divider';
  id: string;
  /** Optional accent override for the divider line (HEX, RGB, or CSS variable). */
  accentColor?: string;
}

export interface ExportMathBlock {
  type: 'math';
  id: string;
  latex: string;
}

export interface ExportYoutubeBlock {
  type: 'youtube';
  id: string;
  url: string;
  videoId?: string;
}

export interface ExportImageBlock {
  type: 'image';
  id: string;
  src: string;
  alt?: string;
  caption?: string;
}

export interface ExportFileBlock {
  type: 'file';
  id: string;
  title: string;
}

/**
 * Задание из банка вопросов, встроенное в урок (блок `QUESTION_REFERENCE`).
 *
 * `children` несёт тело задания в каноническом формате: обычные текстовые
 * узлы и узлы `input` — места для ввода ответа. В PDF места ввода печатаются
 * линиями (`.answer-blank`), поэтому интерактивность HTML-полей в печать не
 * переносится.
 */
export interface ExportQuestionReferenceBlock {
  type: 'questionReference';
  id: string;
  /** Тип задания (`FILL_GAPS`, `SENTENCE_BUILDER`, …) — по нему печатается название. */
  questionType?: string | null;
  /** Осмысленное авторское название; null — печатается название по типу задания. */
  title?: string | null;
  /** Доступные баллы за задание. */
  points?: number | null;
  /** Эталонный ответ — присутствует только в версии для учителя. */
  answer?: string | null;
  children: ExportBlockChild[];
}

/* ── Exercise-specific blocks ───────────────────────────────────────────── */

export type ExportChoiceLabel = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H';

export interface ExportChoiceOption {
  label: ExportChoiceLabel;
  text: string;
}

export interface ExportChoiceQuestion {
  type: 'choice';
  id: string;
  index: number;
  content: ExportBlockChild[];
  options: ExportChoiceOption[];
  /** Teacher-only: indices of correct options (0-based). Absent for STUDENT. */
  correctIndices?: number[];
}

export interface ExportOpenQuestion {
  type: 'open';
  id: string;
  index: number;
  content: ExportBlockChild[];
  /** Teacher-only: correct answer text. Absent for STUDENT. */
  correctAnswer?: string;
}

export interface ExportInputField {
  placeholderId: string;
  expectedType: string;
}

export interface ExportInputQuestion {
  type: 'input';
  id: string;
  index: number;
  content: ExportBlockChild[];
  inputFields: ExportInputField[];
  /** Teacher-only: correct answers by placeholder. Absent for STUDENT. */
  correctAnswersByPlaceholder?: Record<string, string>;
}

export interface ExportMatchingPair {
  leftId: string;
  leftText: string;
  rightId: string;
  rightText: string;
}

export interface ExportMatchingQuestion {
  type: 'matching';
  id: string;
  index: number;
  content: ExportBlockChild[];
  pairs: ExportMatchingPair[];
  /** Teacher-only: correct pairs. Absent for STUDENT. */
  correctPairs?: Array<{ leftId: string; rightId: string }>;
}

export interface ExportOrderingItem {
  id: string;
  text: string;
}

export interface ExportOrderingQuestion {
  type: 'ordering';
  id: string;
  index: number;
  content: ExportBlockChild[];
  items: ExportOrderingItem[];
  /** Teacher-only: correct order (IDs). Absent for STUDENT. */
  correctOrder?: string[];
}

export type ExportQuestion =
  | ExportChoiceQuestion
  | ExportOpenQuestion
  | ExportInputQuestion
  | ExportMatchingQuestion
  | ExportOrderingQuestion;

/* ── Exercise document ──────────────────────────────────────────────────── */

export interface ExportExerciseDocument {
  kind: 'exercise';
  /**
   * Заголовок документа.
   *
   * Необязателен: API отдаёт `title` только когда он заполнен
   * (`@JsonInclude(NON_NULL)`), поэтому у документа без названия поле
   * отсутствует. Рендерер и экспорт обязаны это переживать.
   */
  title?: string | null;
  description?: string;
  exerciseType: string;
  questions: ExportQuestion[];
}

/* ── Lesson document ────────────────────────────────────────────────────── */

export type ExportLessonBlock =
  | ExportTextBlock
  | ExportHeadingBlock
  | ExportQuoteBlock
  | ExportCalloutBlock
  | ExportDividerBlock
  | ExportMathBlock
  | ExportYoutubeBlock
  | ExportImageBlock
  | ExportFileBlock
  | ExportQuestionReferenceBlock;

export interface ExportLessonDocument {
  kind: 'lesson';
  /**
   * Заголовок документа.
   *
   * Необязателен: API отдаёт `title` только когда он заполнен
   * (`@JsonInclude(NON_NULL)`), поэтому у урока без названия поле отсутствует.
   * Рендерер и экспорт обязаны это переживать.
   */
  title?: string | null;
  blocks: ExportLessonBlock[];
}

/* ── Union ──────────────────────────────────────────────────────────────── */

export type ExportDocument = ExportExerciseDocument | ExportLessonDocument;
