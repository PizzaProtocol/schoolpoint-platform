/**
 * Frontend lesson document model.
 *
 * Editor-independent representation of the SchoolPoint Lesson Document
 * (backend contract: LESSON_DOCUMENT_RFC v3 + resources/document-schema/*.json).
 *
 * The editor NEVER stores raw backend DTOs — `model/adapters.ts` converts
 * between backend payloads and this model. The model is a flat block list
 * (no nesting), each block has a stable UUID `id`.
 */

import type { InputType } from '../../content-studio/questions/types/Question';

import type { CalloutVariant } from './calloutRegistry';
import type { InlineIconDefinition } from './inlineIconRegistry';
import type { PdfRect } from '../../pdf-form/model/types';
import type { PdfAnnotation } from '../../pdf-form/model/annotationTypes';

export type { InputType };
export type AnswerInputType = InputType;

export const DOCUMENT_SCHEMA_VERSION = 1 as const;

export const BLOCK_VERSION = 1 as const;

/** Maximum persisted fields per PDF block (protects the 512KB document budget). */
export const MAX_PDF_FIELDS_PER_BLOCK = 1000;

/** Maximum persisted annotations per PDF block (protects the 512KB document budget). */
export const MAX_PDF_ANNOTATIONS_PER_BLOCK = 2000;

/** Maximum source page indices stored on a PDF block. */
export const MAX_PDF_SOURCE_PAGES = 2000;

/** Maximum length of a generic PDF field name. */
export const MAX_PDF_FIELD_NAME_LENGTH = 128;

/** Maximum length of a PDF block display title (mirrors backend MAX_TITLE_LENGTH). */
export const MAX_PDF_TITLE_LENGTH = 255;

/** Maximum length of a generic PDF field default value. */
export const MAX_PDF_FIELD_VALUE_LENGTH = 2000;

/** Maximum length of an EPUB location (author initial position / personal progress). */
export const MAX_EPUB_LOCATION_LENGTH = 2048;

/** Maximum persisted YouTube title length (mirrors backend MAX_TITLE_LENGTH). */
export const MAX_YOUTUBE_TITLE_LENGTH = 255;

/** Persisted YouTube display dimensions are bounded like IMAGE dimensions. */
export const MAX_YOUTUBE_DIMENSION = 4000;

/* ── Block types ─────────────────────────────────────────────────────────── */

/**
 * CLOSED LessonBlockType contract. Mirrors the backend `BlockType` enum
 * (LESSON_DOCUMENT_RFC v3), including the V1-disabled types: EXCALIDRAW and
 * CALCULATOR are registered in the type system (and may exist in the registry),
 * but are `enabled = false` / `publishable = false` until their own
 * implementation (validator + editor) lands.
 */
export const LESSON_BLOCK_TYPES = [
  'TEXT',
  'HEADING',
  'QUOTE',
  'CALLOUT',
  'DIVIDER',
  'MATH',
  'YOUTUBE',
  'IMAGE',
  'FILE',
  'AUDIO',
  'PDF',
  'EPUB',
  'DRAWING',
  'EXCALIDRAW',
  'CALCULATOR',
  'ACTIVITY_REFERENCE',
  'QUESTION_REFERENCE',
  'STICKY_NOTE',
] as const;

export type LessonBlockType = (typeof LESSON_BLOCK_TYPES)[number];

/* ── Sticky note block types ─────────────────────────────────────────────── */

export type StickyNoteColor = 'SUNSHINE' | 'LAVENDER' | 'SKY' | 'MINT' | 'ROSE' | 'CLOUD';
export type StickyNoteFontWeight = 'NORMAL' | 'BOLD';
export type StickyNoteTextAlign = 'LEFT' | 'CENTER' | 'RIGHT';

/* ── Inline text AST (SchoolPoint Text AST) ─────────────────────────────── */

export const INLINE_MARKS = [
  'bold',
  'italic',
  'underline',
  'strikethrough',
  'inlineCode',
] as const;

/** Legacy string marks (backend: string enum in the marks oneOf). */
export type InlineMark = (typeof INLINE_MARKS)[number];

/**
 * textColor mark — canonical HEX `#RRGGBB`, stored verbatim (case preserved,
 * no normalization). Mirrors backend schema: additionalProperties false,
 * `color` pattern `^#[0-9A-Fa-f]{6}$`.
 */
export interface TextColorMark {
  type: 'textColor';
  color: string;
}

/**
 * fontSize mark — integer only, 8..96 (backend: integer minimum 8 maximum 96,
 * additionalProperties false). Never `'24px'` / 24.5.
 */
export interface FontSizeMark {
  type: 'fontSize';
  value: number;
}

/** Closed TextMark contract — the only accepted marks shape (no any/Record). */
export type TextMark = InlineMark | TextColorMark | FontSizeMark;

export interface InlineTextNode {
  type: 'text';
  text: string;
  marks?: TextMark[];
}

export interface InlineLinkNode {
  type: 'link';
  url: string;
  /** min 1, max 64 */
  children: InlineTextNode[];
}

/**
 * Inline answer node — represents a fill-in-the-blank field within text content.
 * Part of the SchoolPoint Text AST extension for INPUT questions.
 *
 * Each InlineAnswerNode has a stable ID that links to an InputDefinition
 * in the question's inputs[] array. Answer metadata (correctAnswers,
 * caseSensitive) lives in document.inputs[], NOT on this node.
 */
export interface InlineAnswerNode {
  type: 'inline-answer';
  /** Stable ID for answer reference. Format: 'answer_N' (sequential). */
  id: string;
  /** Answer field type: TEXT, NUMBER, or DECIMAL. */
  answerType: InputType;
}

/**
 * Inline highlight node — an annotated inline segment within text content.
 * Renders as an icon + content wrapper (e.g. "💡 Идея: ...").
 *
 * The `variant` determines the icon and label; `children` hold the
 * highlighted text content. Content is NOT stored as raw emoji characters.
 */
export interface InlineHighlightNode {
  type: 'inline-highlight';
  /** Stable ID for this highlight instance. */
  id: string;
  /** Which callout variant this highlight uses (determines icon + label). */
  variant: CalloutVariant;
  /** The highlighted text content (inline nodes). */
  children: InlineNode[];
}

/**
 * Inline icon node — a decorative emoji icon embedded within text content.
 * Renders as a small inline image (20×20) at the cursor position.
 *
 * The `iconId` references a predefined icon from the inlineIconRegistry;
 * the actual asset path is resolved at render time, not stored in the AST.
 */
export interface InlineIconNode {
  type: 'inline-icon';
  /** Stable ID for this icon instance. */
  id: string;
  /** The icon ID referencing an InlineIconDefinition (kebab-case). */
  iconId: InlineIconDefinition['id'];
}

export type InlineNode = InlineTextNode | InlineLinkNode | InlineAnswerNode | InlineHighlightNode | InlineIconNode;

export interface ParagraphNode {
  type: 'paragraph';
  /** max 256 */
  children: InlineNode[];
}

export interface ListItemNode {
  type: 'list-item';
  /** max 256 */
  children: BlockChildNode[];
}

export interface ListNode {
  type: 'list';
  ordered: boolean;
  /** max 64 */
  items: ListItemNode[];
}

/**
 * Valid child of TEXT / QUOTE / CALLOUT blocks.
 */
export type BlockChildNode = ParagraphNode | ListNode | InlineNode;

/* ── Inline blank (Cloze) ─────────────────────────────────────────────── */

export interface InlineBlankAnswer {
  id: string;
  answers: string[];
  caseSensitive?: boolean;
}

/* ── Block data payloads (mirror backend document-schema) ───────────────── */

/**
 * How a TEXT block can be temporarily hidden while the lesson is shown to
 * students (the document itself is never edited by the hide action).
 *  - 'none'     — no configured hide style (interactive quick action falls
 *                 back to blur);
 *  - 'blur'     — the text stays in place, blurred and non-interactive;
 *  - 'collapse' — the text folds into a compact "text collapsed" bar.
 * Missing/legacy value is treated as 'none'.
 */
export const TEXT_HIDE_MODES = ['none', 'blur', 'collapse'] as const;
export type TextHideMode = (typeof TEXT_HIDE_MODES)[number];

export interface TextBlockData {
  children: BlockChildNode[];
  blanks?: Record<string, InlineBlankAnswer>;
  /** Preferred hide style for viewer/preview controls (default 'none'). */
  hideMode?: TextHideMode;
  /**
   * Whether the block starts hidden when a lesson/preview is opened
   * (default false). Purely a local viewing default — the teacher can reveal
   * or hide it at any time without changing the document.
   */
  hiddenByDefault?: boolean;
}

export interface HeadingBlockData {
  level: 1 | 2 | 3 | 4 | 5 | 6;
  /** inline only (no paragraph), min 1 (serializer inserts a blank marker) */
  children: InlineNode[];
}

export interface QuoteBlockData {
  children: BlockChildNode[];
}

export interface CalloutBlockData {
  /** Visual variant determining the icon and label. Defaults to 'idea'. */
  variant: CalloutVariant;
  children: BlockChildNode[];
}

/** No data fields (backend: additionalProperties false, no required) */
export type DividerBlockData = Record<string, never>;

export interface StickyNoteBlockData {
  text: string;
  color: StickyNoteColor;
  fontSize: number;
  fontWeight: StickyNoteFontWeight;
  textAlign: StickyNoteTextAlign;
  width: number;
  height: number;
}

export interface MathBlockData {
  latex: string;
}

export type YoutubeAspectRatio = '16:9' | '9:16';

/**
 * YOUTUBE block data persisted inside the canonical document block.
 *
 * The canonical block keeps `id` and `type` at the top level and the block's
 * canvas coordinates in `position: {x, y}`; `width`/`height` below are the
 * persisted YouTube footprint. `isPlaying` is intentionally NOT part of this
 * persisted type — see {@link YoutubeBlockUIState}.
 *
 * `startAt` is a legacy read-only alias accepted by the adapter when loading
 * old documents. When both are present, `startTime` wins; new writes always
 * use `startTime` (seconds from video start) and never persist `startAt`.
 */
export interface YoutubeBlockData {
  url: string;
  videoId: string;
  title: string;
  /** Seconds from the beginning of the video. Optional; omitted = 0. */
  startTime?: number;
  /** Computed from the URL when the block is added, then persisted. */
  aspectRatio: YoutubeAspectRatio;
  /**
   * Persisted initial/orientation footprint. Canvas resize lives in the
   * editor layout overlay; it never recomputes the saved aspectRatio.
   */
  width: number;
  height: number;
  /** Default true. */
  controls?: boolean;
  /** Default true. */
  allowFullscreen?: boolean;
  /**
   * Optional diagnostic cache of video embeddability, not an authoritative
   * server check. `false` produces a non-blocking publish warning only.
   */
  embeddable?: boolean;
  /** @deprecated legacy persistence alias for startTime; normalized on load/save. */
  startAt?: number;
}

/**
 * Runtime playback state. It belongs to the editor/component state only and
 * must never be added to {@link YoutubeBlockData} or serialized to the lesson.
 */
export interface YoutubeBlockUIState {
  isPlaying: boolean;
}

export interface ImageBlockData {
  assetId: string;
  alt?: string;
  caption?: string;
  /**
   * Display width in CSS px (optional). Height is always derived from the
   * natural aspect ratio (`height: auto`), so only the width is persisted —
   * the aspect ratio survives reload without storing redundant dimensions.
   * Backend contract: integer 1..4000 (block-image.json).
   */
  width?: number;
}

export interface FileBlockData {
  assetId: string;
  title?: string;
}

/**
 * AUDIO block data — mirrors the backend `block-audio.json` schema:
 * required `assetId` (UUID of the media asset), optional `title`
 * (max 255), optional `pinned` presentation flag. Only the reference is
 * persisted: audio bytes, peaks, playback position and every other runtime
 * concern stay in `SchoolPointAudioPlayer` and are never written to the
 * document.
 *
 * `pinned` is a placement property, NOT geometry: `true` renders the block
 * in the editor-level `PinnedAudioArea` (outside the ReactFlow viewport
 * transform) and excludes it from the canvas node projection; missing/false
 * renders a normal canvas node. Missing = canvas (backward compatible with
 * documents written before pinning existed). The pinned order is the
 * document order — no separate order field. The canvas `position` is kept
 * intact while pinned so unpin restores it.
 */
export interface AudioBlockData {
  assetId: string;
  title?: string;
  pinned?: boolean;
}

/* ── PDF block data (generic lesson PDF, NOT exercise-bound) ─────────────── */

/**
 * Generic PDF form field for a lesson PDF block.
 *
 * Deliberately NOT `PdfExerciseField`: the exercise type carries
 * exercise-only concerns (grading, correctAnswers, points, explanations,
 * detector/import metadata, runtime fill values) that must never leak into
 * the generic lesson document. Only authoring geometry + an optional
 * prefill default are persisted here.
 *
 * Geometry reuses the canonical `PdfRect` (PDF page coordinates,
 * bottom-left origin, points) — no second coordinate system.
 */
export type PdfBlockFieldType = 'TEXT' | 'CHECKBOX';

export interface PdfBlockField {
  /** Stable UUID (per-field identity, survives reload/duplication). */
  id: string;
  /** Zero-based source PDF page index (single source of page association). */
  pageIndex: number;
  /** Field geometry in PDF page coordinates (points, bottom-left origin). */
  rect: PdfRect;
  fieldType: PdfBlockFieldType;
  /** Human-readable field name (1..128 chars). */
  name: string;
  required?: boolean;
  readOnly?: boolean;
  /**
   * Authoring display typography (PDF points / CSS color), mirrored from the
   * shared `PdfExerciseField` subset. Additive optional: absent = the shared
   * pipeline default. Persisted since the additive backend schema extension
   * (`block-pdf.json` field `fontSize`/`textColor` + `PdfBlockValidator`
   * checks): the lesson field-properties sidebar edits them and they survive
   * save/reload. The adapter round-trips them so a commit/mapping never
   * silently resets typography that arrived from elsewhere.
   */
  fontSize?: number;
  textColor?: string;
  /**
   * Authoring prefill default shown to the student. This is NOT the student's
   * answer: runtime fill values (`FillValuesMap`) are ephemeral and are never
   * written to the document.
   */
  value?: string | boolean;
}

/**
 * PDF block data — mirrors the backend `block-pdf.json` schema.
 *
 * Persisted (canonical, serializable only):
 * - `assetId` — UUID of the lesson media asset holding the PDF bytes
 *   (same abstraction as IMAGE/AUDIO; bytes never live in the document);
 * - `title` — display name;
 * - `pageCount` — cached page count (absent = unknown, asset not loaded yet);
 * - `sourcePageIndices` — null/absent = all pages (same semantics as
 *   exercise PDF documents);
 * - `initialPageIndex` — authoring default for the first visible page.
 *   This is NOT the runtime current page: page navigation state
 *   (`currentPageIndex`, zoom, selection, undo/redo, loading) stays
 *   ephemeral in the viewer and is never persisted;
 * - `fields` / `annotations` — flat arrays with per-entry `pageIndex`
 *   (same organization as the pdf-form `EditorState` and the backend
 *   `pdf_exercise_fields` / `pdf_exercise_annotations` tables). There is
 *   exactly ONE page-state organization — no competing `pages[]` wrapper.
 *
 * Never persisted here: PDFDocumentProxy, page proxies, loading tasks, blob
 * URLs, PDF bytes, PageViewport, DOM refs, history stacks, selection, zoom,
 * pointer or loading/error state.
 */
export interface PdfBlockData {
  assetId: string;
  title?: string;
  pageCount?: number;
  sourcePageIndices?: number[] | null;
  initialPageIndex?: number;
  fields: PdfBlockField[];
  annotations: PdfAnnotation[];
}

/**
 * EPUB book data. Mirrors the backend `block-epub.json` schema: a reference
 * to a FILE-type media asset holding the book bytes (`assetId`, storage key
 * like PDF — there is no separate EPUB AssetType) plus the optional
 * AUTHOR's initial reading position (`initialEpubLocation`: CFI/href owned
 * by the lesson content).
 *
 * NEVER persisted here (three-level state separation, ADR-011):
 * - the reader's PERSONAL progress (CFI/href) lives in `lesson_editor_state`
 *   (per-user, per-lesson) and is mirrored optimistically in `pdfPanelStore`;
 * - canvas geometry lives in the `blockLayout` overlay;
 * - runtime objects (Book/Rendition, blob buffers, DOM refs, TOC) live in
 *   `LessonEpubHost` memory only.
 *
 * PDF fields (pageCount/sourcePageIndices/fields/annotations) do not apply:
 * a book has chapters, not fixed pages — the schema rejects them
 * (`additionalProperties: false`).
 */
export interface EpubBlockData {
  assetId: string;
  title?: string;
  /** Author's initial position (CFI or href), ≤2048 chars. Absent = book start. */
  initialEpubLocation?: string;
}

/**
 * Freehand drawing data (Pencil tool). Mirrors the backend
 * `block-drawing.json` schema: `strokes` is an array of stroke objects, each
 * with a UUID `id`, a HEX `color` (`^#[0-9A-Fa-f]{6}$`), a `width` in
 * (0, 100] and a `points` array (1..2000) of `{x, y}` flow-coordinate
 * numbers. The editor enforces its own defensive caps when drawing.
 */
export interface DrawingPoint {
  x: number;
  y: number;
}

export interface DrawingStroke {
  id: string;
  points: DrawingPoint[];
  color: string;
  width: number;
}

export interface DrawingBlockData {
  strokes: DrawingStroke[];
}

/**
 * EXCALIDRAW — disabled in V1 (backend registers the type, validator lands
 * with the feature). No payload fields are invented ahead of the backend
 * JSON schema; the no-data payload mirrors DIVIDER until the feature lands.
 */
export type ExcalidrawBlockData = Record<string, never>;

/** CALCULATOR — disabled in V1 (see EXCALIDRAW note). */
export type CalculatorBlockData = Record<string, never>;

/**
 * Activity Reference block data — an embed of an Activity card into the
 * lesson canvas. The block stores only the activity ID; the renderer
 * fetches/display metadata from the Activity object passed via context.
 */
export interface ActivityReferenceBlockData {
  /** Activity ID (stable reference to the Activity entity — source of truth). */
  activityId: number;
}

/**
 * Question Reference block data — an embed of a single Question card into the
 * lesson canvas. The block stores only the activity and question IDs; the
 * renderer fetches/display metadata from the Question object via the API.
 */
export interface QuestionReferenceBlockData {
  /** Activity ID (stable reference to the Activity entity). */
  activityId: number;
  /** Question ID (stable reference to the Question entity — source of truth). */
  questionId: string;
  /**
   * Optional lesson-owned AUDIO asset attached to an interactive PDF/image
   * card (UUID of the lesson media asset). Persisted with the block so the
   * sticky audio header renders in editor and preview alike.
   */
  audioAssetId?: string;
  /** Optional display title for the attached audio (max 255 chars). */
  audioTitle?: string;
}

export type EditorBlockData =
  | TextBlockData
  | HeadingBlockData
  | QuoteBlockData
  | CalloutBlockData
  | DividerBlockData
  | MathBlockData
  | YoutubeBlockData
  | ImageBlockData
  | FileBlockData
   | AudioBlockData
   | PdfBlockData
   | EpubBlockData
   | DrawingBlockData
  | ExcalidrawBlockData
  | CalculatorBlockData
  | ActivityReferenceBlockData
  | QuestionReferenceBlockData
  | StickyNoteBlockData;

/* ── Blocks (discriminated union) ───────────────────────────────────────── */

/**
 * Spatial position of a block on the canvas (React Flow flow coordinates,
 * NOT browser screen coordinates — survives zoom/pan). Part of the canonical
 * document (persisted in lesson_document.content JSONB) so a block restores
 * at exactly the same spot after reload, on any device.
 */
export interface BlockPosition {
  x: number;
  y: number;
}

interface BaseBlock {
  id: string;
  version: typeof BLOCK_VERSION;
  position: BlockPosition;
  /**
   * Булавка: блок закреплён у верхнего края канваса. Только toggle
   * закрепления — НЕ свёртка. При unpin позиция восстанавливается из
   * pinnedFromPosition / pinnedFromIndex.
   */
  isPinned?: boolean;
  /**
   * Свёртка/развёртка (стрелка). Независима от булавки: закреплённый блок
   * можно свернуть без потери закрепления.
   */
  collapsed?: boolean;
  /** Array index до закрепления (восстановление порядка при unpin). */
  pinnedFromIndex?: number;
  /** Snapshot до закрепления: позиция + (опц.) исходные размеры для unpin. */
  pinnedFromPosition?: BlockPosition & { width?: number; height?: number };
}

export interface TextBlock extends BaseBlock {
  type: 'TEXT';
  data: TextBlockData;
}

export interface HeadingBlock extends BaseBlock {
  type: 'HEADING';
  data: HeadingBlockData;
}

export interface QuoteBlock extends BaseBlock {
  type: 'QUOTE';
  data: QuoteBlockData;
}

export interface CalloutBlock extends BaseBlock {
  type: 'CALLOUT';
  data: CalloutBlockData;
}

export interface DividerBlock extends BaseBlock {
  type: 'DIVIDER';
  data: DividerBlockData;
}

export interface StickyNoteBlock extends BaseBlock {
  type: 'STICKY_NOTE';
  data: StickyNoteBlockData;
}

export interface MathBlock extends BaseBlock {
  type: 'MATH';
  data: MathBlockData;
}

export interface YoutubeBlock extends BaseBlock {
  type: 'YOUTUBE';
  data: YoutubeBlockData;
}

export interface ImageBlock extends BaseBlock {
  type: 'IMAGE';
  data: ImageBlockData;
}

export interface FileBlock extends BaseBlock {
  type: 'FILE';
  data: FileBlockData;
}

export interface AudioBlock extends BaseBlock {
  type: 'AUDIO';
  data: AudioBlockData;
}

export interface PdfBlock extends BaseBlock {
  type: 'PDF';
  data: PdfBlockData;
}

export interface EpubBlock extends BaseBlock {
  type: 'EPUB';
  data: EpubBlockData;
}

export interface DrawingBlock extends BaseBlock {
  type: 'DRAWING';
  data: DrawingBlockData;
}

export interface ExcalidrawBlock extends BaseBlock {
  type: 'EXCALIDRAW';
  data: ExcalidrawBlockData;
}

export interface CalculatorBlock extends BaseBlock {
  type: 'CALCULATOR';
  data: CalculatorBlockData;
}

export interface ActivityReferenceBlock extends BaseBlock {
  type: 'ACTIVITY_REFERENCE';
  data: ActivityReferenceBlockData;
}

export interface QuestionReferenceBlock extends BaseBlock {
  type: 'QUESTION_REFERENCE';
  data: QuestionReferenceBlockData;
}

export type LessonBlock =
  | TextBlock
  | HeadingBlock
  | QuoteBlock
  | CalloutBlock
  | DividerBlock
  | MathBlock
  | YoutubeBlock
  | ImageBlock
  | FileBlock
   | AudioBlock
   | PdfBlock
   | EpubBlock
   | DrawingBlock
  | ExcalidrawBlock
  | CalculatorBlock
  | ActivityReferenceBlock
  | QuestionReferenceBlock
  | StickyNoteBlock;

/**
 * Links each LessonBlockType literal to its concrete block shape.
 * The block registry uses this mapping to keep every definition's
 * `createDefault` / `render` / `editor` paired with the right block.
 */
export type LessonBlockByType = {
  TEXT: TextBlock;
  HEADING: HeadingBlock;
  QUOTE: QuoteBlock;
  CALLOUT: CalloutBlock;
  DIVIDER: DividerBlock;
  MATH: MathBlock;
  YOUTUBE: YoutubeBlock;
  IMAGE: ImageBlock;
  FILE: FileBlock;
  AUDIO: AudioBlock;
  PDF: PdfBlock;
  EPUB: EpubBlock;
  DRAWING: DrawingBlock;
  EXCALIDRAW: ExcalidrawBlock;
  CALCULATOR: CalculatorBlock;
  ACTIVITY_REFERENCE: ActivityReferenceBlock;
  QUESTION_REFERENCE: QuestionReferenceBlock;
  STICKY_NOTE: StickyNoteBlock;
};

/** Editor document state (single source of truth inside the editor). */
export interface EditorDocument {
  schemaVersion: typeof DOCUMENT_SCHEMA_VERSION;
  blocks: LessonBlock[];
}

/** Payload sent to the backend (same shape, sanitized by adapter). */
export type LessonDocumentPayload = EditorDocument;
