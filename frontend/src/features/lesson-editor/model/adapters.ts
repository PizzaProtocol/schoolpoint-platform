import {
  BLOCK_VERSION,
  DOCUMENT_SCHEMA_VERSION,
  LESSON_BLOCK_TYPES,
  MAX_EPUB_LOCATION_LENGTH,
  MAX_PDF_ANNOTATIONS_PER_BLOCK,
  MAX_PDF_FIELDS_PER_BLOCK,
  MAX_PDF_FIELD_NAME_LENGTH,
  MAX_PDF_FIELD_VALUE_LENGTH,
  MAX_PDF_SOURCE_PAGES,
  MAX_PDF_TITLE_LENGTH,
  MAX_YOUTUBE_DIMENSION,
  MAX_YOUTUBE_TITLE_LENGTH,
} from './types';
import type {
  ActivityReferenceBlock,
  AudioBlock,
  BlockChildNode,
  BlockPosition,
  CalloutBlock,
  CalculatorBlock,
  DividerBlock,
  DrawingBlock,
  EditorDocument,
  ExcalidrawBlock,
  EpubBlock,
  EpubBlockData,
  FileBlock,
  HeadingBlock,
  ImageBlock,
  InlineHighlightNode,
  InlineIconNode,
  InlineNode,
  InlineTextNode,
  LessonBlock,
  LessonBlockType,
  LessonDocumentPayload,
  ListItemNode,
  ListNode,
  MathBlock,
  ParagraphNode,
  PdfBlock,
  PdfBlockData,
  PdfBlockField,
  PdfBlockFieldType,
  QuestionReferenceBlock,
  QuoteBlock,
  StickyNoteBlock,
  StickyNoteBlockData,
  StickyNoteColor,
  TextBlock,
  YoutubeBlock,
  YoutubeAspectRatio,
} from './types';
import {
  STICKY_NOTE_COLORS,
  STICKY_NOTE_INITIAL_HEIGHT,
  STICKY_NOTE_INITIAL_POSITION,
  STICKY_NOTE_INITIAL_WIDTH,
  STICKY_NOTE_MAX_FONT_SIZE,
  STICKY_NOTE_MAX_SIZE,
  STICKY_NOTE_MAX_TEXT_LENGTH,
  STICKY_NOTE_MIN_FONT_SIZE,
  STICKY_NOTE_MIN_SIZE,
} from './constants';
import type { PdfRect } from '../../pdf-form/model/types';
import { normalizeAnnotation } from '../../pdf-form/model/annotationTypes';
import type { PdfAnnotation } from '../../pdf-form/model/annotationTypes';
import { inlineNodesHaveContent } from './textAst';
import { normalizeMarks } from './textMarks';
import { drawingHasMeaningfulContent, sanitizeDrawingStrokes } from './drawing';
import { DEFAULT_BLOCK_POSITION } from './blockLayout';
import { isCalloutVariant, DEFAULT_CALLOUT_VARIANT } from './calloutRegistry';
import type { CalloutVariant } from './calloutRegistry';
import { isInlineIconId } from './inlineIconRegistry';
import { isTextHideMode } from './textHide';
import {
  detectYoutubeAspectRatio,
  parseYoutubeUrl,
  youtubeDimensions,
} from '../blocks/youtube/youtubeUrl';

/**
 * Backend ↔ editor model adapter.
 *
 * Responsibilities:
 *  - sanitize backend JSON (unknown blocks, unknown fields, out-of-range values);
 *  - serialize editor state into a valid backend payload (structural rules:
 *    heading children min 1, latex min 1 — blank marker `' '` is used so an
 *    empty heading/math stays structurally valid);
 *  - never mutate editor state in place.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Runtime set of valid block type literals (untrusted-input boundary). */
const LESSON_BLOCK_TYPE_SET: ReadonlySet<string> = new Set<string>(LESSON_BLOCK_TYPES);

/**
 * Runtime type guard for the closed `LessonBlockType` union. Use on
 * untrusted strings (backend JSON, user input) before treating them as a
 * block type; compile-time code should rely on the union directly.
 */
export function isLessonBlockType(value: string): value is LessonBlockType {
  return LESSON_BLOCK_TYPE_SET.has(value);
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

function isStickyNoteColor(value: unknown): value is StickyNoteColor {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(STICKY_NOTE_COLORS, value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeInlineBlanks(value: unknown): Record<string, import('./types').InlineBlankAnswer> | undefined {
  if (!isPlainObject(value)) return undefined;
  const out: Record<string, import('./types').InlineBlankAnswer> = {};
  for (const [key, raw] of Object.entries(value)) {
    if (typeof key !== 'string' || key.length === 0 || key.length > 64) continue;
    if (!isPlainObject(raw)) continue;
    if (typeof raw.id !== 'string' || raw.id !== key) continue;
    if (!Array.isArray(raw.answers)) continue;
    const answers = (raw.answers as unknown[])
      .filter((v): v is string => typeof v === 'string')
      .map((s) => s.slice(0, 500))
      .slice(0, 20);
    const caseSensitive = typeof raw.caseSensitive === 'boolean' ? raw.caseSensitive : undefined;
    out[key] = { id: key, answers, ...(caseSensitive !== undefined ? { caseSensitive } : {}) };
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function clampInt(value: unknown, min: number, max: number): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

function clampNumber(value: unknown, min: number): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return Math.max(min, value);
}

function youtubeAspectRatio(value: unknown): YoutubeAspectRatio | undefined {
  return value === '16:9' || value === '9:16' ? value : undefined;
}

function asString(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value;
  if (trimmed.length === 0) return undefined;
  return trimmed.length > maxLength ? trimmed.slice(0, maxLength) : trimmed;
}

function sanitizeTextNode(value: unknown): InlineTextNode | null {
  if (!isPlainObject(value) || value.type !== 'text') return null;
  if (typeof value.text !== 'string') return null;
  const text = value.text.slice(0, 10_000);
  if (text.length === 0) return null;
  const marks = normalizeMarks(value.marks);
  return marks ? { type: 'text', text, marks } : { type: 'text', text };
}

function sanitizeLinkNode(value: unknown): { type: 'link'; url: string; children: InlineTextNode[] } | null {
  if (!isPlainObject(value) || value.type !== 'link') return null;
  if (typeof value.url !== 'string' || value.url.length === 0 || value.url.length > 2048) return null;
  if (!/^https?:\/\//i.test(value.url)) return null;
  if (!Array.isArray(value.children)) return null;
  const children: InlineTextNode[] = [];
  for (const child of value.children.slice(0, 64)) {
    const node = sanitizeTextNode(child);
    if (node) children.push(node);
  }
  if (children.length === 0) return null;
  return { type: 'link', url: value.url, children };
}

function sanitizeInlineHighlightNode(value: unknown): InlineHighlightNode | null {
  if (!isPlainObject(value) || value.type !== 'inline-highlight') return null;
  if (typeof value.id !== 'string' || !UUID_RE.test(value.id)) return null;
  if (!isCalloutVariant(value.variant)) return null;
  if (!Array.isArray(value.children)) return null;
  const children: InlineNode[] = [];
  for (const child of value.children.slice(0, 64)) {
    const node = sanitizeInlineNode(child);
    if (node) children.push(node);
  }
  return { type: 'inline-highlight', id: value.id, variant: value.variant, children };
}

function sanitizeInlineIconNode(value: unknown): InlineIconNode | null {
  if (!isPlainObject(value) || value.type !== 'inline-icon') return null;
  if (typeof value.id !== 'string' || !UUID_RE.test(value.id)) return null;
  if (typeof value.iconId !== 'string' || !isInlineIconId(value.iconId)) return null;
  return { type: 'inline-icon', id: value.id, iconId: value.iconId };
}

function sanitizeInlineAnswerNode(value: unknown): import('./types').InlineAnswerNode | null {
  if (!isPlainObject(value) || value.type !== 'inline-answer') return null;
  if (typeof value.id !== 'string' || value.id.length === 0 || value.id.length > 64) return null;
  const answerType = typeof value.answerType === 'string' && ['TEXT', 'NUMBER', 'DECIMAL'].includes(value.answerType) ? value.answerType : 'TEXT';
  return { type: 'inline-answer', id: value.id, answerType: answerType as import('./types').InlineAnswerNode['answerType'] };
}

function sanitizeInlineNode(value: unknown): InlineNode | null {
  if (!isPlainObject(value)) return null;
  if (value.type === 'text') return sanitizeTextNode(value);
  if (value.type === 'link') return sanitizeLinkNode(value);
  if (value.type === 'inline-highlight') return sanitizeInlineHighlightNode(value);
  if (value.type === 'inline-icon') return sanitizeInlineIconNode(value);
  if (value.type === 'inline-answer') return sanitizeInlineAnswerNode(value);
  return null;
}

function sanitizeParagraphNode(value: unknown): ParagraphNode | null {
  if (!isPlainObject(value) || value.type !== 'paragraph') return null;
  if (!Array.isArray(value.children)) return null;
  const children: InlineNode[] = [];
  for (const child of value.children.slice(0, 256)) {
    const node = sanitizeInlineNode(child);
    if (node) children.push(node);
  }
  return { type: 'paragraph', children };
}

function sanitizeListItemNode(value: unknown): ListItemNode | null {
  if (!isPlainObject(value) || value.type !== 'list-item') return null;
  if (!Array.isArray(value.children)) return null;
  const children: BlockChildNode[] = [];
  for (const child of value.children.slice(0, 256)) {
    if (!isPlainObject(child)) continue;
    if (child.type === 'paragraph') {
      const paragraph = sanitizeParagraphNode(child);
      if (paragraph) children.push(paragraph);
    } else {
      const inline = sanitizeInlineNode(child);
      if (inline) children.push(inline);
    }
  }
  return { type: 'list-item', children };
}

function sanitizeListNode(value: unknown): ListNode | null {
  if (!isPlainObject(value) || value.type !== 'list') return null;
  if (typeof value.ordered !== 'boolean') return null;
  if (!Array.isArray(value.items)) return null;
  const items: ListItemNode[] = [];
  for (const item of value.items.slice(0, 64)) {
    const listItem = sanitizeListItemNode(item);
    if (listItem) items.push(listItem);
  }
  return { type: 'list', ordered: value.ordered, items };
}

/** Full sanitization for TEXT/QUOTE/CALLOUT children. */
function sanitizeBlockChildren(value: unknown): BlockChildNode[] {
  if (!Array.isArray(value)) return [];
  const out: BlockChildNode[] = [];
  for (const child of value.slice(0, 256)) {
    if (!isPlainObject(child)) continue;
    if (child.type === 'paragraph') {
      const paragraph = sanitizeParagraphNode(child);
      if (paragraph) out.push(paragraph);
    } else if (child.type === 'list') {
      const list = sanitizeListNode(child);
      if (list) out.push(list);
    } else {
      const inline = sanitizeInlineNode(child);
      if (inline) out.push(inline);
    }
  }
  return out;
}

/** Inline-only sanitization for HEADING children. */
function sanitizeInlineChildren(value: unknown): InlineNode[] {
  if (!Array.isArray(value)) return [];
  const out: InlineNode[] = [];
  for (const child of value.slice(0, 64)) {
    const node = sanitizeInlineNode(child);
    if (node) out.push(node);
  }
  return out;
}

function headingLevel(value: unknown): 1 | 2 | 3 | 4 | 5 | 6 {
  const level = clampInt(value, 1, 6);
  if (level == null) return 2;
  return level as 1 | 2 | 3 | 4 | 5 | 6;
}

/**
 * Untrusted-input boundary for block spatial position. Accepts a JSON object
 * with finite numeric `x`/`y` (flow coordinates); anything else (missing,
 * malformed, legacy document saved without position) falls back to the
 * default placement. Returns a fresh object, never a shared reference.
 */
function sanitizePosition(value: unknown): BlockPosition {
  if (isPlainObject(value) && typeof value.x === 'number' && typeof value.y === 'number') {
    if (Number.isFinite(value.x) && Number.isFinite(value.y)) {
      return { x: value.x, y: value.y };
    }
  }
  return { x: DEFAULT_BLOCK_POSITION.x, y: DEFAULT_BLOCK_POSITION.y };
}

/* ── PDF block sanitization ─────────────────────────────────────────────── */

/**
 * Canonical PDF geometry guard (PDF page coordinates, points, bottom-left
 * origin — the same `PdfRect` contract as pdf-form). Non-finite or
 * non-positive geometry is rejected (the entry is dropped, never invented).
 */
function sanitizePdfRect(value: unknown): PdfRect | null {
  if (!isPlainObject(value)) return null;
  const { x, y, width, height } = value as Record<string, unknown>;
  if (
    typeof x !== 'number' || !Number.isFinite(x)
    || typeof y !== 'number' || !Number.isFinite(y)
    || typeof width !== 'number' || !Number.isFinite(width) || width <= 0
    || typeof height !== 'number' || !Number.isFinite(height) || height <= 0
  ) {
    return null;
  }
  return { x, y, width, height };
}

/**
 * Page association guard. A `pageIndex` must be a non-negative integer; when
 * the document page count is known the index must also address an existing
 * page — otherwise the entry is dropped (stale annotations pointing at
 * removed pages never resurrect). Unknown page count keeps the entry.
 */
function sanitizePdfPageIndex(value: unknown, pageCount: number | undefined): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) return null;
  if (pageCount !== undefined && value >= pageCount) return null;
  return value;
}

function sanitizePdfBlockField(value: unknown, pageCount: number | undefined): PdfBlockField | null {
  if (!isPlainObject(value)) return null;
  if (typeof value.id !== 'string' || !UUID_RE.test(value.id)) return null;
  const pageIndex = sanitizePdfPageIndex(value.pageIndex, pageCount);
  if (pageIndex == null) return null;
  const rect = sanitizePdfRect(value.rect);
  if (rect == null) return null;
  if (value.fieldType !== 'TEXT' && value.fieldType !== 'CHECKBOX') return null;
  const fieldType: PdfBlockFieldType = value.fieldType;
  if (typeof value.name !== 'string' || value.name.trim().length === 0) return null;
  const name = value.name.slice(0, MAX_PDF_FIELD_NAME_LENGTH);
  const field: PdfBlockField = { id: value.id, pageIndex, rect, fieldType, name };
  if (typeof value.required === 'boolean' && value.required) field.required = true;
  if (typeof value.readOnly === 'boolean' && value.readOnly) field.readOnly = true;
  if (typeof value.value === 'string') {
    if (value.value.length > 0) field.value = value.value.slice(0, MAX_PDF_FIELD_VALUE_LENGTH);
  } else if (typeof value.value === 'boolean') {
    field.value = value.value;
  }
  return field;
}

/**
 * Annotation guard: page association first (drop stale pages), then the
 * shared `normalizeAnnotation` validator (geometry, TEXT_BOX content,
 * sortOrder). Invalid entries are dropped — never repaired with invented
 * coordinates or text.
 */
function sanitizePdfAnnotation(value: unknown, pageCount: number | undefined): PdfAnnotation | null {
  if (!isPlainObject(value)) return null;
  if (sanitizePdfPageIndex(value.pageIndex, pageCount) == null) return null;
  return normalizeAnnotation(value as unknown as PdfAnnotation);
}

function sanitizePdfSourcePageIndices(value: unknown): number[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set<number>();
  for (const entry of value) {
    if (typeof entry !== 'number' || !Number.isInteger(entry) || entry < 0) continue;
    seen.add(entry);
    if (seen.size >= MAX_PDF_SOURCE_PAGES) break;
  }
  if (seen.size === 0) return undefined;
  return [...seen].sort((a, b) => a - b);
}

/**
 * Full sanitization for a persisted PDF block. Returns `null` (drop the
 * whole block, IMAGE precedent) when the asset reference is missing/invalid:
 * a PDF block without bytes can never render or validate backend-side.
 * Unknown/runtime-only properties (proxies, blob URLs, zoom, selection,
 * history) are stripped by construction — the result is built field by
 * field from the canonical contract only.
 */
function sanitizePdfBlockData(value: unknown): PdfBlockData | null {
  if (!isPlainObject(value)) return null;
  if (typeof value.assetId !== 'string' || !isUuid(value.assetId)) return null;
  const pageCount = clampInt(value.pageCount, 1, 2000);
  const data: PdfBlockData = {
    assetId: value.assetId,
    fields: [],
    annotations: [],
  };
  const title = asString(value.title, MAX_PDF_TITLE_LENGTH);
  if (title != null) data.title = title;
  if (pageCount != null) data.pageCount = pageCount;
  const sourcePageIndices = sanitizePdfSourcePageIndices(value.sourcePageIndices);
  if (sourcePageIndices != null) data.sourcePageIndices = sourcePageIndices;
  if (typeof value.initialPageIndex === 'number' && Number.isInteger(value.initialPageIndex) && value.initialPageIndex >= 0) {
    // Out-of-range initial page against a known page count is normalized to
    // absent (first page wins) — never persisted as a dangling pointer.
    if (pageCount === undefined || value.initialPageIndex < pageCount) {
      data.initialPageIndex = value.initialPageIndex;
    }
  }
  if (Array.isArray(value.fields)) {
    for (const raw of value.fields.slice(0, MAX_PDF_FIELDS_PER_BLOCK)) {
      const field = sanitizePdfBlockField(raw, pageCount);
      if (field) data.fields.push(field);
    }
  }
  if (Array.isArray(value.annotations)) {
    for (const raw of value.annotations.slice(0, MAX_PDF_ANNOTATIONS_PER_BLOCK)) {
      const annotation = sanitizePdfAnnotation(raw, pageCount);
      if (annotation) data.annotations.push(annotation);
    }
  }
  return data;
}

/**
 * Full sanitization for EPUB block data (mirrors backend `block-epub.json` +
 * `EpubBlockValidator`): required UUID `assetId`, optional `title` (≤255)
 * and author `initialEpubLocation` (≤2048, empty = absent). Anything else —
 * PDF fields, personal progress (`epubLocation`), runtime junk — is stripped
 * by construction. Personal progress NEVER enters the document (ADR-011):
 * even if a payload carries it, it is dropped here.
 */
function sanitizeEpubBlockData(value: unknown): EpubBlockData | null {
  if (!isPlainObject(value)) return null;
  if (typeof value.assetId !== 'string' || !isUuid(value.assetId)) return null;
  const data: EpubBlockData = {
    assetId: value.assetId,
  };
  const title = asString(value.title, MAX_PDF_TITLE_LENGTH);
  if (title != null) data.title = title;
  const initialEpubLocation = asString(value.initialEpubLocation, MAX_EPUB_LOCATION_LENGTH);
  if (initialEpubLocation != null) data.initialEpubLocation = initialEpubLocation;
  return data;
}

/**
 * Root-level pin/collapse flags (`isPinned`, `collapsed`, restore fields) — optional on the
 * wire, explicit values only. Unpinned/missing stays byte-identical to
 * pre-pin documents.
 */
function applyPinFlags(block: LessonBlock, raw: unknown): LessonBlock {
  if (!isPlainObject(raw)) return block;
  const r = raw as {
    isPinned?: unknown;
    collapsed?: unknown;
    pinnedFromIndex?: unknown;
    pinnedFromPosition?: unknown;
  };
  if (r.isPinned === true) block.isPinned = true;
  if (r.collapsed === true) block.collapsed = true;
  if (typeof r.pinnedFromIndex === 'number' && Number.isFinite(r.pinnedFromIndex) && r.pinnedFromIndex >= 0) {
    block.pinnedFromIndex = Math.trunc(r.pinnedFromIndex);
  }
  if (isPlainObject(r.pinnedFromPosition)) {
    const pos = r.pinnedFromPosition as { x?: unknown; y?: unknown; width?: unknown; height?: unknown };
    if (typeof pos.x === 'number' && Number.isFinite(pos.x) && typeof pos.y === 'number' && Number.isFinite(pos.y)) {
      const snap: { x: number; y: number; width?: number; height?: number } = { x: pos.x, y: pos.y };
      if (typeof pos.width === 'number' && Number.isFinite(pos.width) && pos.width > 0) snap.width = pos.width;
      if (typeof pos.height === 'number' && Number.isFinite(pos.height) && pos.height > 0) snap.height = pos.height;
      block.pinnedFromPosition = snap;
    }
  }
  return block;
}

function sanitizeBlock(value: unknown): LessonBlock | null {
  if (!isPlainObject(value)) return null;
  if (typeof value.id !== 'string' || !UUID_RE.test(value.id)) return null;
  const rawType = value.type;
  if (typeof rawType !== 'string' || !isLessonBlockType(rawType)) {
    return null;
  }
  if (typeof value.version !== 'number' || value.version !== BLOCK_VERSION) return null;
  const type: LessonBlockType = rawType;
  const data = isPlainObject(value.data) ? value.data : {};
  const id = value.id;
  const position =
    type === 'STICKY_NOTE' && value.position == null
      ? { ...STICKY_NOTE_INITIAL_POSITION }
      : sanitizePosition(value.position);

  switch (type) {
    case 'TEXT': {
      const blanks = sanitizeInlineBlanks(data.blanks);
      const hideMode = isTextHideMode(data.hideMode) ? data.hideMode : undefined;
      const hiddenByDefault = typeof data.hiddenByDefault === 'boolean' ? data.hiddenByDefault : undefined;
      const block: TextBlock = {
        id,
        type,
        version: BLOCK_VERSION,
        position,
        data: {
          children: sanitizeBlockChildren(data.children),
          ...(blanks ? { blanks } : {}),
          ...(hideMode !== undefined ? { hideMode } : {}),
          ...(hiddenByDefault !== undefined ? { hiddenByDefault } : {}),
        },
      };
      return block;
    }
    case 'HEADING': {
      const children = sanitizeInlineChildren(data.children);
      const block: HeadingBlock = {
        id,
        type,
        version: BLOCK_VERSION,
        position,
        data: { level: headingLevel(data.level), children: inlineNodesHaveContent(children) ? children : [] },
      };
      return block;
    }
    case 'QUOTE': {
      const block: QuoteBlock = { id, type, version: BLOCK_VERSION, position, data: { children: sanitizeBlockChildren(data.children) } };
      return block;
    }
    case 'CALLOUT': {
      const variant = isCalloutVariant(data.variant) ? data.variant : DEFAULT_CALLOUT_VARIANT;
      const block: CalloutBlock = { id, type, version: BLOCK_VERSION, position, data: { variant, children: sanitizeBlockChildren(data.children) } };
      return block;
    }
    case 'DIVIDER': {
      const block: DividerBlock = { id, type, version: BLOCK_VERSION, position, data: {} };
      return block;
    }
    case 'STICKY_NOTE': {
      const block: StickyNoteBlock = {
        id,
        type,
        version: BLOCK_VERSION,
        position,
        data: {
          text: typeof data.text === 'string' ? data.text.slice(0, STICKY_NOTE_MAX_TEXT_LENGTH) : '',
          color: isStickyNoteColor(data.color) ? data.color : 'SUNSHINE',
          fontSize: clampInt(data.fontSize, STICKY_NOTE_MIN_FONT_SIZE, STICKY_NOTE_MAX_FONT_SIZE) ?? 18,
          fontWeight: data.fontWeight === 'BOLD' ? 'BOLD' : 'NORMAL',
          textAlign: data.textAlign === 'CENTER' || data.textAlign === 'RIGHT' ? data.textAlign : 'LEFT',
          width: clampInt(data.width, STICKY_NOTE_MIN_SIZE, STICKY_NOTE_MAX_SIZE) ?? STICKY_NOTE_INITIAL_WIDTH,
          height: clampInt(data.height, STICKY_NOTE_MIN_SIZE, STICKY_NOTE_MAX_SIZE) ?? STICKY_NOTE_INITIAL_HEIGHT,
        },
      };
      return block;
    }
    case 'MATH': {
      const latex = typeof data.latex === 'string' ? data.latex.slice(0, 4000) : '';
      const block: MathBlock = { id, type, version: BLOCK_VERSION, position, data: { latex: latex.trim().length > 0 ? latex : '' } };
      return block;
    }
    case 'YOUTUBE': {
      const url = asString(data.url, 2048);
      if (!url) return null;
      const parsed = parseYoutubeUrl(url);
      const videoId = asString(data.videoId, 20) ?? parsed?.videoId;
      if (!videoId) return null;
      const aspectRatio =
        youtubeAspectRatio(data.aspectRatio) ??
        parsed?.aspectRatio ??
        detectYoutubeAspectRatio(url);
      const dimensions = youtubeDimensions(aspectRatio);
      // startTime is canonical and wins over the legacy startAt alias. Only
      // when both are absent do we take the timecode from the original URL.
      const hasStartTime = data.startTime != null;
      const hasLegacyStartAt = data.startAt != null;
      const startTime = clampNumber(
        hasStartTime
          ? data.startTime
          : hasLegacyStartAt
            ? data.startAt
            : parsed?.startTime,
        0,
      );
      const preserveStartTime =
        hasStartTime ||
        hasLegacyStartAt ||
        (parsed?.startTime ?? 0) > 0;
      const controls = typeof data.controls === 'boolean' ? data.controls : true;
      const allowFullscreen =
        typeof data.allowFullscreen === 'boolean' ? data.allowFullscreen : true;
      const embeddable =
        typeof data.embeddable === 'boolean' ? data.embeddable : undefined;
      const block: YoutubeBlock = {
        id,
        type,
        version: BLOCK_VERSION,
        position,
        data: {
          url,
          videoId,
          title: asString(data.title, MAX_YOUTUBE_TITLE_LENGTH) ?? videoId,
          ...(preserveStartTime && startTime != null ? { startTime } : {}),
          aspectRatio,
          width:
            clampInt(data.width, 1, MAX_YOUTUBE_DIMENSION) ?? dimensions.width,
          height:
            clampInt(data.height, 1, MAX_YOUTUBE_DIMENSION) ?? dimensions.height,
          controls,
          allowFullscreen,
          ...(embeddable != null ? { embeddable } : {}),
        },
      };
      return block;
    }
    case 'IMAGE': {
      if (!isUuid(data.assetId)) return null;
      const width = clampInt(data.width, 1, 4000);
      const block: ImageBlock = {
        id,
        type,
        version: BLOCK_VERSION,
        position,
        data: {
          assetId: data.assetId,
          alt: asString(data.alt, 500),
          caption: asString(data.caption, 1000),
          ...(width != null ? { width } : {}),
        },
      };
      return block;
    }
    case 'FILE': {
      if (!isUuid(data.assetId)) return null;
      const block: FileBlock = {
        id,
        type,
        version: BLOCK_VERSION,
        position,
        data: { assetId: data.assetId, title: asString(data.title, 255) },
      };
      return block;
    }
    case 'AUDIO': {
      if (!isUuid(data.assetId)) return null;
      const block: AudioBlock = {
        id,
        type,
        version: BLOCK_VERSION,
        position,
        data: { assetId: data.assetId, title: asString(data.title, 255) },
      };
      // Pinned placement flag: explicit `true` only (missing/false/any other
      // value = canvas). Unknown values never pin an old block implicitly.
      if (data.pinned === true) block.data.pinned = true;
      return block;
    }
    case 'PDF': {
      const pdfData = sanitizePdfBlockData(data);
      if (pdfData == null) return null;
      const block: PdfBlock = { id, type, version: BLOCK_VERSION, position, data: pdfData };
      return block;
    }
    case 'EPUB': {
      const epubData = sanitizeEpubBlockData(data);
      if (epubData == null) return null;
      const block: EpubBlock = { id, type, version: BLOCK_VERSION, position, data: epubData };
      return block;
    }
    case 'DRAWING': {
      const block: DrawingBlock = {
        id,
        type,
        version: BLOCK_VERSION,
        position,
        data: { strokes: sanitizeDrawingStrokes(data.strokes) },
      };
      return block;
    }
    case 'ACTIVITY_REFERENCE': {
      // Validate before clamping: 0 and negative values are invalid
      if (typeof data.activityId !== 'number' || !Number.isFinite(data.activityId) || data.activityId < 1) return null;
      const activityId = Math.trunc(data.activityId);
      const block: ActivityReferenceBlock = {
        id,
        type,
        version: BLOCK_VERSION,
        position,
        data: { activityId },
      };
      return block;
    }
    case 'QUESTION_REFERENCE': {
      if (typeof data.activityId !== 'number' || !Number.isFinite(data.activityId) || data.activityId < 1) return null;
      if (typeof data.questionId !== 'string' || data.questionId.trim().length === 0) return null;
      const questionData: QuestionReferenceBlock['data'] = {
        activityId: Math.trunc(data.activityId),
        questionId: data.questionId,
      };
      if (typeof data.audioAssetId === 'string' && isUuid(data.audioAssetId)) {
        questionData.audioAssetId = data.audioAssetId;
      }
      const audioTitle = asString(data.audioTitle, 255);
      if (audioTitle != null) questionData.audioTitle = audioTitle;
      const block: QuestionReferenceBlock = {
        id,
        type,
        version: BLOCK_VERSION,
        position,
        data: questionData,
      };
      return block;
    }
    // EXCALIDRAW / CALCULATOR are disabled in V1 (no backend JSON schema /
    // validator yet), so backend payloads cannot contain them — drop on load.
    case 'EXCALIDRAW':
    case 'CALCULATOR':
      return null;
  }
}

/**
 * Convert a backend `content` JSON (unknown-shaped) into an editor document.
 * Unknown/unsupported blocks are dropped (logged separately by caller if needed).
 * Returns `null` only when the payload shape is completely unusable.
 */
export function payloadToDocument(payload: unknown): EditorDocument | null {
  if (!isPlainObject(payload) || !Array.isArray(payload.blocks)) return null;
  const blocks: LessonBlock[] = [];
  for (const raw of payload.blocks.slice(0, 128)) {
    const block = sanitizeBlock(raw);
    if (block) blocks.push(applyPinFlags(block, raw));
  }
  return { schemaVersion: DOCUMENT_SCHEMA_VERSION, blocks };
}

/* ── Serialization (editor → payload) ───────────────────────────────────── */

/**
 * Structural blank marker: heading children must have ≥1 node (schema minItems 1)
 * and latex must be ≥1 char. Empty heading/math serialize with `' '` so the
 * document stays saveable; the editor strips the marker back on load.
 */
const BLANK_MARKER = ' ';

function headingChildrenForPayload(children: readonly InlineNode[]): InlineNode[] {
  if (inlineNodesHaveContent(children)) return [...children];
  return [{ type: 'text', text: BLANK_MARKER }];
}

function latexForPayload(latex: string): string {
  const trimmed = latex.trim();
  return trimmed.length > 0 ? latex.slice(0, 4000) : BLANK_MARKER;
}

function blockForPayload(block: LessonBlock): LessonBlock | null {
  // Pin/collapse flags are written ONLY when active. Unpin/un-collapse must
  // strip them completely so the wire never keeps a stale isPinned after
  // unpin — that would make the second pin click look like an unbreakable
  // pin (willPin stays false / payload re-persists true).
  const pinFlags: Record<string, unknown> = {};
  if (block.isPinned === true) {
    pinFlags.isPinned = true;
    if (typeof block.pinnedFromIndex === 'number' && block.pinnedFromIndex >= 0) {
      pinFlags.pinnedFromIndex = block.pinnedFromIndex;
    }
    if (block.pinnedFromPosition != null) {
      pinFlags.pinnedFromPosition = block.pinnedFromPosition;
    }
  }
  if (block.collapsed === true) {
    pinFlags.collapsed = true;
  }
  switch (block.type) {
    case 'TEXT': {
      const data: TextBlock['data'] = { children: block.data.children };
      if (block.data.blanks && Object.keys(block.data.blanks).length > 0) data.blanks = block.data.blanks;
      // Persist only non-default hide settings: absent hideMode means 'none'
      // and absent hiddenByDefault means false. This keeps legacy payloads
      // clean (no redundant hideMode:'none' / hiddenByDefault:false keys).
      if (isTextHideMode(block.data.hideMode) && block.data.hideMode !== 'none') {
        data.hideMode = block.data.hideMode;
      }
      if (block.data.hiddenByDefault === true) data.hiddenByDefault = true;
      const result: TextBlock = {
        id: block.id,
        type: 'TEXT',
        version: block.version,
        position: block.position,
        data,
      };
      return { ...result, ...pinFlags };
    }
    case 'HEADING': {
      const result: HeadingBlock = {
        id: block.id,
        type: 'HEADING',
        version: block.version,
        position: block.position,
        data: { level: block.data.level, children: headingChildrenForPayload(block.data.children) },
      };
      return { ...result, ...pinFlags };
    }
    case 'QUOTE': {
      const result: QuoteBlock = { id: block.id, type: 'QUOTE', version: block.version, position: block.position, data: { children: block.data.children } };
      return { ...result, ...pinFlags };
    }
    case 'CALLOUT': {
      const result: CalloutBlock = { id: block.id, type: 'CALLOUT', version: block.version, position: block.position, data: { variant: block.data.variant, children: block.data.children } };
      return { ...result, ...pinFlags };
    }
    case 'DIVIDER': {
      const result: DividerBlock = { id: block.id, type: 'DIVIDER', version: block.version, position: block.position, data: {} };
      return { ...result, ...pinFlags };
    }
    case 'STICKY_NOTE': {
      const result: StickyNoteBlock = {
        id: block.id,
        type: 'STICKY_NOTE',
        version: block.version,
        position: block.position,
        data: { ...block.data },
      };
      return { ...result, ...pinFlags };
    }
    case 'MATH': {
      const result: MathBlock = { id: block.id, type: 'MATH', version: block.version, position: block.position, data: { latex: latexForPayload(block.data.latex) } };
      return { ...result, ...pinFlags };
    }
    case 'YOUTUBE': {
      if (block.data.url.trim().length === 0 || block.data.videoId.trim().length === 0) {
        return null;
      }
      const title =
        (block.data.title.trim().length > 0 ? block.data.title : block.data.videoId)
          .slice(0, MAX_YOUTUBE_TITLE_LENGTH);
      const data: YoutubeBlock['data'] = {
        url: block.data.url,
        videoId: block.data.videoId,
        title,
        aspectRatio: block.data.aspectRatio,
        width: clampInt(block.data.width, 1, MAX_YOUTUBE_DIMENSION) ?? 640,
        height: clampInt(block.data.height, 1, MAX_YOUTUBE_DIMENSION) ?? 360,
        controls: block.data.controls ?? true,
        allowFullscreen: block.data.allowFullscreen ?? true,
      };
      const startTime = clampNumber(block.data.startTime, 0);
      if (startTime != null) data.startTime = startTime;
      if (typeof block.data.embeddable === 'boolean') {
        data.embeddable = block.data.embeddable;
      }
      const result: YoutubeBlock = { id: block.id, type: 'YOUTUBE', version: block.version, position: block.position, data };
      return { ...result, ...pinFlags };
    }
    case 'IMAGE': {
      // An IMAGE without an asset (fresh block while the picker/upload is
      // still pending, or a cancelled pick) can never validate backend-side:
      // block-image.json requires assetId (UUID pattern) and
      // AssetRefValidator rejects blank/non-UUID values with 400 — which
      // poisons the WHOLE document save, not just this block. The load path
      // already drops such blocks (sanitizeBlock: !isUuid → null), so the
      // save path must be symmetric: omit the shell here, keep it in the
      // editor. Once the upload commits a real assetId the block is sent
      // normally (assetId + canonical data.width + position).
      if (!isUuid(block.data.assetId)) return null;
      const data: ImageBlock['data'] = { assetId: block.data.assetId };
      if (block.data.alt != null) data.alt = block.data.alt;
      if (block.data.caption != null) data.caption = block.data.caption;
      const width = clampInt(block.data.width, 1, 4000);
      if (width != null) data.width = width;
      const result: ImageBlock = { id: block.id, type: 'IMAGE', version: block.version, position: block.position, data };
      return { ...result, ...pinFlags };
    }
    case 'FILE': {
      // Same shell-omission rule as IMAGE/AUDIO/PDF/EPUB: a fresh FILE block
      // without a committed assetId (fresh block, pending upload, failed
      // upload, cancelled picker) can never validate backend-side —
      // block-file.json requires a UUID assetId and AssetRefValidator("FILE")
      // rejects blank/non-UUID values with 400, which poisons the WHOLE
      // document save, not just this block. The load path already drops such
      // blocks (sanitizeBlock: !isUuid → null), so the save path must be
      // symmetric: the shell stays in the editor, the wire never sees it.
      if (!isUuid(block.data.assetId)) return null;
      const result: FileBlock = { id: block.id, type: 'FILE', version: block.version, position: block.position, data: { assetId: block.data.assetId, title: block.data.title } };
      return { ...result, ...pinFlags };
    }
    case 'AUDIO': {
      // Same reasoning as IMAGE: an AUDIO shell without an asset (fresh block,
      // pending upload, cancelled picker) can never validate backend-side
      // (block-audio.json requires a UUID assetId) and would 400 the WHOLE
      // document save. Keep the shell in the editor, omit it from the wire.
      if (!isUuid(block.data.assetId)) return null;
      const data: AudioBlock['data'] = { assetId: block.data.assetId };
      if (block.data.title != null) data.title = block.data.title;
      // `pinned: true` is written only when set: unpinned/missing stays
      // byte-identical to pre-pinning documents (and to old backends).
      if (block.data.pinned === true) data.pinned = true;
      const result: AudioBlock = { id: block.id, type: 'AUDIO', version: block.version, position: block.position, data };
      return { ...result, ...pinFlags };
    }
    case 'PDF': {
      // Same shell-omission rule as IMAGE/AUDIO: a fresh PDF block without a
      // committed assetId can never validate backend-side (block-pdf.json
      // requires a UUID assetId). The shell stays in the editor; the wire
      // never sees it. Re-sanitization also strips any runtime-only junk
      // that may have been attached in memory (proxies, blob URLs, zoom).
      if (!isUuid(block.data.assetId)) return null;
      const sanitized = sanitizePdfBlockData(block.data);
      if (sanitized == null) return null;
      const result: PdfBlock = { id: block.id, type: 'PDF', version: block.version, position: block.position, data: sanitized };
      return { ...result, ...pinFlags };
    }
    case 'EPUB': {
      // Same shell-omission rule as PDF: a fresh EPUB block without a
      // committed assetId can never validate backend-side (block-epub.json
      // requires a UUID assetId). Personal progress is document-external by
      // construction (sanitizeEpubBlockData drops it), so no per-user state
      // can leak into the shared payload here.
      if (!isUuid(block.data.assetId)) return null;
      const sanitized = sanitizeEpubBlockData(block.data);
      if (sanitized == null) return null;
      const result: EpubBlock = { id: block.id, type: 'EPUB', version: block.version, position: block.position, data: sanitized };
      return { ...result, ...pinFlags };
    }
    case 'DRAWING': {
      const result: DrawingBlock = { id: block.id, type: 'DRAWING', version: block.version, position: block.position, data: { strokes: block.data.strokes.map((stroke) => ({ ...stroke, points: [...stroke.points] })) } };
      return { ...result, ...pinFlags };
    }
    case 'ACTIVITY_REFERENCE': {
      const result: ActivityReferenceBlock = { id: block.id, type: 'ACTIVITY_REFERENCE', version: block.version, position: block.position, data: { activityId: block.data.activityId } };
      return { ...result, ...pinFlags };
    }
    case 'QUESTION_REFERENCE': {
      const data: QuestionReferenceBlock['data'] = { activityId: block.data.activityId, questionId: block.data.questionId };
      if (typeof block.data.audioAssetId === 'string' && isUuid(block.data.audioAssetId)) {
        data.audioAssetId = block.data.audioAssetId;
      }
      const audioTitle = asString(block.data.audioTitle, 255);
      if (audioTitle != null) data.audioTitle = audioTitle;
      const result: QuestionReferenceBlock = { id: block.id, type: 'QUESTION_REFERENCE', version: block.version, position: block.position, data };
      return { ...result, ...pinFlags };
    }
    case 'EXCALIDRAW':
    case 'CALCULATOR': {
      // Unreachable in practice (createBlock refuses these types); kept for
      // switch exhaustiveness over the closed LessonBlock union.
      const result: ExcalidrawBlock | CalculatorBlock = { id: block.id, type: block.type, version: block.version, position: block.position, data: {} };
      return { ...result, ...pinFlags };
    }
  }
}

/** Convert editor state to a backend-safe payload. Blocks that can never
 * validate (currently: asset-less IMAGE/FILE/AUDIO/PDF/EPUB shells) are
 * omitted — see blockForPayload. The editor keeps them locally; the wire
 * never sees them. */
export function documentToPayload(document: EditorDocument): LessonDocumentPayload {
  const blocks: LessonBlock[] = [];
  for (const block of document.blocks) {
    const out = blockForPayload(block);
    if (out != null) blocks.push(out);
  }
  return {
    schemaVersion: DOCUMENT_SCHEMA_VERSION,
    blocks,
  };
}

export function createStickyNoteBlock(
  partial?: Partial<StickyNoteBlockData>,
  position?: BlockPosition,
): StickyNoteBlock {
  const defaultPos = { x: STICKY_NOTE_INITIAL_POSITION.x, y: STICKY_NOTE_INITIAL_POSITION.y };
  return {
    id: createBlockId(),
    type: 'STICKY_NOTE',
    version: BLOCK_VERSION,
    position: position ? { ...position } : defaultPos,
    isPinned: false,
    collapsed: false,
    data: {
      text: '',
      color: 'SUNSHINE',
      fontSize: 18,
      fontWeight: 'NORMAL',
      textAlign: 'LEFT',
      width: STICKY_NOTE_INITIAL_WIDTH,
      height: STICKY_NOTE_INITIAL_HEIGHT,
      ...partial,
    },
  };
}

/**
 * Local-only shell check (persistence boundary).
 *
 * An IMAGE/FILE/AUDIO/PDF/EPUB block without a committed UUID `assetId` is
 * editor-transient: `blockForPayload` omits it from the wire (it can never
 * validate backend-side) and `sanitizeBlock` drops it on load, so a server
 * snapshot can never contain it. Such blocks must survive passive
 * server-snapshot applies (see `editorStore.setDocument`) until their upload
 * commits an assetId or the user explicitly deletes them / loads the server
 * version. The predicate mirrors the omission rule — a single source of truth
 * for "the backend cannot know this block yet".
 */
export function isLocalOnlyBlock(block: LessonBlock): boolean {
  switch (block.type) {
    case 'IMAGE':
    case 'FILE':
    case 'AUDIO':
    case 'PDF':
    case 'EPUB':
      return !isUuid(block.data.assetId);
    case 'YOUTUBE':
      return (
        block.data.url.trim().length === 0 ||
        block.data.videoId.trim().length === 0
      );
    default:
      return false;
  }
}

/** Convert editor state back to editor state, round-tripped through payload rules. */
export function documentRoundTrip(document: EditorDocument): EditorDocument {
  const payload = documentToPayload(document);
  return payloadToDocument(payload) ?? { schemaVersion: DOCUMENT_SCHEMA_VERSION, blocks: [] };
}

/* ── Block factories ────────────────────────────────────────────────────── */

/** Server-side-compatible stable UUID v4 generator (crypto.randomUUID fallback). */
export function createBlockId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const hex = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
  return `${hex()}${hex()}-${hex()}-4${hex().slice(1)}-${((Math.floor(Math.random() * 0x4000) | 0x4000).toString(16))}-${hex()}${hex()}${hex()}`;
}

/** Fresh default-position copy (never the shared DEFAULT reference). */
export function defaultBlockPosition(): BlockPosition {
  return { x: DEFAULT_BLOCK_POSITION.x, y: DEFAULT_BLOCK_POSITION.y };
}

export function createTextBlock(children: BlockChildNode[] = []): TextBlock {
  return { id: createBlockId(), type: 'TEXT', version: BLOCK_VERSION, position: defaultBlockPosition(), data: { children } };
}

export function createHeadingBlock(level: 1 | 2 | 3 | 4 | 5 | 6 = 2): HeadingBlock {
  return { id: createBlockId(), type: 'HEADING', version: BLOCK_VERSION, position: defaultBlockPosition(), data: { level, children: [] } };
}

export function createQuoteBlock(): QuoteBlock {
  return { id: createBlockId(), type: 'QUOTE', version: BLOCK_VERSION, position: defaultBlockPosition(), data: { children: [] } };
}

export function createCalloutBlock(variant?: CalloutVariant): CalloutBlock {
  return { id: createBlockId(), type: 'CALLOUT', version: BLOCK_VERSION, position: defaultBlockPosition(), data: { variant: variant ?? DEFAULT_CALLOUT_VARIANT, children: [] } };
}

export function createDividerBlock(): DividerBlock {
  return { id: createBlockId(), type: 'DIVIDER', version: BLOCK_VERSION, position: defaultBlockPosition(), data: {} };
}

export function createMathBlock(): MathBlock {
  return { id: createBlockId(), type: 'MATH', version: BLOCK_VERSION, position: defaultBlockPosition(), data: { latex: '' } };
}

export function createYoutubeBlock(): YoutubeBlock {
  return {
    id: createBlockId(),
    type: 'YOUTUBE',
    version: BLOCK_VERSION,
    position: defaultBlockPosition(),
    data: {
      url: '',
      videoId: '',
      title: '',
      aspectRatio: '16:9',
      width: 640,
      height: 360,
      controls: true,
      allowFullscreen: true,
    },
  };
}

export function createImageBlock(): ImageBlock {
  return { id: createBlockId(), type: 'IMAGE', version: BLOCK_VERSION, position: defaultBlockPosition(), data: { assetId: '' } };
}

export function createFileBlock(): FileBlock {
  return { id: createBlockId(), type: 'FILE', version: BLOCK_VERSION, position: defaultBlockPosition(), data: { assetId: '' } };
}

export function createAudioBlock(): AudioBlock {
  // Canvas default: a fresh AUDIO is born as an ordinary canvas block (no
  // `pinned` key) strictly below the selected block (see `placeBelowRect` in
  // the palette/canvas Add flows). Pinning stays an explicit user action
  // (the card menu "Закрепить"), which moves the block into the editor-level
  // `PinnedAudioArea`. `sanitizeBlock` and `blockForPayload` round-trip an
  // explicit `true` only, so legacy documents without the key keep hydrating
  // as canvas blocks (never implicitly re-pinned).
  return { id: createBlockId(), type: 'AUDIO', version: BLOCK_VERSION, position: defaultBlockPosition(), data: { assetId: '' } };
}

export function createPdfBlock(): PdfBlock {
  // Fresh shell without an asset (mirrors createImageBlock): the shell stays
  // in the editor while the asset picker/upload is pending and is omitted
  // from the save payload until a real assetId is committed.
  return {
    id: createBlockId(),
    type: 'PDF',
    version: BLOCK_VERSION,
    position: defaultBlockPosition(),
    data: { assetId: '', fields: [], annotations: [] },
  };
}

export function createEpubBlock(): EpubBlock {
  // Fresh shell without an asset (PDF precedent): the shell stays in the
  // editor while the picker/upload is pending and is omitted from the save
  // payload until a real assetId is committed. No personal progress here —
  // it lives in lesson_editor_state, never in the block.
  return {
    id: createBlockId(),
    type: 'EPUB',
    version: BLOCK_VERSION,
    position: defaultBlockPosition(),
    data: { assetId: '' },
  };
}

export function createActivityReferenceBlock(activityId: number): ActivityReferenceBlock {
  return {
    id: createBlockId(),
    type: 'ACTIVITY_REFERENCE',
    version: BLOCK_VERSION,
    position: defaultBlockPosition(),
    data: { activityId },
  };
}

export function createQuestionReferenceBlock(activityId: number, questionId: string): QuestionReferenceBlock {
  return {
    id: createBlockId(),
    type: 'QUESTION_REFERENCE',
    version: BLOCK_VERSION,
    position: defaultBlockPosition(),
    data: { activityId, questionId },
  };
}

/* ── Typed deep-clone utilities ─────────────────────────────────────────── */

function cloneInlineNode(node: InlineNode): InlineNode {
  if (node.type === 'link') {
    return {
      ...node,
      children: node.children.map((child) => ({ ...child, marks: child.marks ? [...child.marks] : undefined })),
    };
  }
  if (node.type === 'inline-answer') {
    return { ...node };
  }
  if (node.type === 'inline-highlight') {
    return {
      ...node,
      children: node.children.map(cloneInlineNode),
    };
  }
  if (node.type === 'inline-icon') {
    return { ...node };
  }
  return { ...node, marks: node.marks ? [...node.marks] : undefined };
}

function cloneListItemNode(item: ListItemNode): ListItemNode {
  return { type: 'list-item', children: cloneBlockChildren(item.children) };
}

function cloneListNode(list: ListNode): ListNode {
  return { type: 'list', ordered: list.ordered, items: list.items.map(cloneListItemNode) };
}

/** Deep-clone the TEXT/QUOTE/CALLOUT children (paragraph + inline + list), nesting included. */
export function cloneBlockChildren(children: readonly BlockChildNode[]): BlockChildNode[] {
  return children.map((child) => {
    if (child.type === 'paragraph') {
      return { type: 'paragraph', children: child.children.map(cloneInlineNode) };
    }
    if (child.type === 'list') {
      return cloneListNode(child);
    }
    return cloneInlineNode(child);
  });
}

/** Deep-clone de inline nodes HEADING (link children included). */
export function cloneInlineNodes(children: readonly InlineNode[]): InlineNode[] {
  return children.map(cloneInlineNode);
}

/**
 * Deep-clone of a block's `data` payload mapped per block type — nested
 * arrays/objects are recreated, so the copy shares NO references with the
 * source. Type-safe: the return type follows the block's own data type.
 */
export function cloneBlockData<TBlock extends LessonBlock>(block: TBlock): TBlock['data'] {
  switch (block.type) {
    case 'TEXT': {
      const source = block.data as TextBlock['data'];
      const data: TextBlock['data'] = { children: cloneBlockChildren(source.children) };
      if (source.blanks) data.blanks = { ...source.blanks };
      // Deep clone blanks answers arrays
      if (data.blanks) {
        for (const k of Object.keys(data.blanks)) {
          data.blanks[k] = { ...data.blanks[k], answers: [...data.blanks[k].answers] };
        }
      }
      if (source.hideMode !== undefined) data.hideMode = source.hideMode;
      if (source.hiddenByDefault !== undefined) data.hiddenByDefault = source.hiddenByDefault;
      return data;
    }
    case 'QUOTE':
      return { children: cloneBlockChildren(block.data.children) };
    case 'CALLOUT':
      return { variant: block.data.variant, children: cloneBlockChildren(block.data.children) };
    case 'HEADING':
      return { level: block.data.level, children: cloneInlineNodes(block.data.children) };
    case 'DIVIDER':
      return {};
    case 'MATH':
      return { latex: block.data.latex };
    case 'YOUTUBE':
      return { ...block.data };
    case 'IMAGE':
      return { ...block.data };
    case 'FILE':
      return { ...block.data };
    case 'AUDIO':
      return { ...block.data };
    case 'PDF':
      // Deep-clone every level: duplication (duplicateBlock → cloneBlock)
      // must never share field/annotation/point/rect references with the
      // original. Asset bytes are NOT duplicated — only the reference.
      return {
        assetId: block.data.assetId,
        ...(block.data.title != null ? { title: block.data.title } : {}),
        ...(block.data.pageCount != null ? { pageCount: block.data.pageCount } : {}),
        ...(block.data.sourcePageIndices != null ? { sourcePageIndices: [...block.data.sourcePageIndices] } : {}),
        ...(block.data.initialPageIndex != null ? { initialPageIndex: block.data.initialPageIndex } : {}),
        fields: block.data.fields.map((field) => ({ ...field, rect: { ...field.rect } })),
        annotations: block.data.annotations.map((annotation) => ({
          ...annotation,
          points: annotation.points ? annotation.points.map((point) => ({ ...point })) : undefined,
          rects: annotation.rects ? annotation.rects.map((rect) => ({ ...rect })) : undefined,
        })),
      };
    case 'EPUB':
      // Flat scalar payload (assetId + title + author location): a shallow
      // copy owns everything. Personal progress is never on the block, so
      // duplication can never leak another reader's position.
      return { ...block.data };
    case 'DRAWING':
      return { strokes: block.data.strokes.map((stroke) => ({ ...stroke, points: stroke.points.map((point) => ({ ...point })) })) };
    case 'ACTIVITY_REFERENCE':
      return { activityId: block.data.activityId };
    case 'QUESTION_REFERENCE':
      return {
        activityId: block.data.activityId,
        questionId: block.data.questionId,
        ...(block.data.audioAssetId != null ? { audioAssetId: block.data.audioAssetId } : {}),
        ...(block.data.audioTitle != null ? { audioTitle: block.data.audioTitle } : {}),
      };
    case 'STICKY_NOTE':
      return { ...block.data };
    case 'EXCALIDRAW':
    case 'CALCULATOR':
      // Disabled types carry no data (see types.ts); unreachable via createBlock.
      return {};
  }
}

/** Deep-clone of an entire block (fresh data tree, source untouched). */
export function cloneBlock<TBlock extends LessonBlock>(block: TBlock): TBlock {
  return { ...block, position: { ...block.position }, data: cloneBlockData(block) };
}

/* ── Meaningful-block check (mirror of backend publish rule) ────────────── */

export function blockHasMeaningfulContent(block: LessonBlock): boolean {
  switch (block.type) {
    case 'DIVIDER':
      return false;
    case 'TEXT':
    case 'QUOTE':
    case 'CALLOUT':
      return hasMeaningfulChildren(block.data.children);
    case 'HEADING':
      return inlineNodesHaveContent(block.data.children);
    case 'MATH':
      return block.data.latex.trim().length > 0;
    case 'YOUTUBE':
      return block.data.url.trim().length > 0;
    case 'IMAGE':
    case 'FILE':
    case 'AUDIO':
      return block.data.assetId.length > 0;
    case 'PDF':
      return block.data.assetId.length > 0;
    case 'EPUB':
      return block.data.assetId.length > 0;
    case 'DRAWING':
      return drawingHasMeaningfulContent(block.data.strokes);
    case 'ACTIVITY_REFERENCE':
      return block.data.activityId > 0;
    case 'QUESTION_REFERENCE':
      return block.data.activityId > 0 && block.data.questionId.trim().length > 0;
    case 'STICKY_NOTE':
      return block.data.text.trim().length > 0;
    case 'EXCALIDRAW':
    case 'CALCULATOR':
      // Disabled V1 types never contribute meaningful content (enabled=false).
      return false;
  }
}

function hasMeaningfulChildren(children: readonly BlockChildNode[]): boolean {
  for (const child of children) {
    if (child.type === 'paragraph') {
      if (inlineNodesHaveContent(child.children)) return true;
    } else if (child.type === 'list') {
      for (const item of child.items) {
        if (hasMeaningfulChildren(item.children)) return true;
      }
    } else if (child.type === 'text' || child.type === 'link' || child.type === 'inline-answer' || child.type === 'inline-highlight' || child.type === 'inline-icon') {
      if (inlineNodesHaveContent([child])) return true;
    }
  }
  return false;
}

export function countMeaningfulBlocks(document: EditorDocument): number {
  return document.blocks.reduce((acc, block) => acc + (blockHasMeaningfulContent(block) ? 1 : 0), 0);
}
