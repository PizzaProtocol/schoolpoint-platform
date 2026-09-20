import {
  BLOCK_VERSION,
  DOCUMENT_SCHEMA_VERSION,
  LESSON_BLOCK_TYPES,
} from './types';
import type {
  ActivityReferenceBlock,
  BlockChildNode,
  BlockPosition,
  CalloutBlock,
  DividerBlock,
  DrawingBlock,
  EditorDocument,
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
  MathBlock,
  ParagraphNode,
  QuestionReferenceBlock,
  QuoteBlock,
  TextBlock,
  YoutubeBlock,
} from './types';
import { inlineNodesHaveContent } from './textAst';
import { normalizeMarks } from './textMarks';
import { drawingHasMeaningfulContent, sanitizeDrawingStrokes } from './drawing';
import { DEFAULT_BLOCK_POSITION } from './blockLayout';
import { isCalloutVariant, DEFAULT_CALLOUT_VARIANT } from './calloutRegistry';
import type { CalloutVariant } from './calloutRegistry';
import { isInlineIconId } from './inlineIconRegistry';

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

/** Full sanitization for TEXT/QUOTE/CALLOUT children. */
function sanitizeBlockChildren(value: unknown): BlockChildNode[] {
  if (!Array.isArray(value)) return [];
  const out: BlockChildNode[] = [];
  for (const child of value.slice(0, 256)) {
    if (!isPlainObject(child)) continue;
    if (child.type === 'paragraph') {
      const paragraph = sanitizeParagraphNode(child);
      if (paragraph) out.push(paragraph);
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
  const position = sanitizePosition(value.position);

  switch (type) {
    case 'TEXT': {
      const blanks = sanitizeInlineBlanks(data.blanks);
      const block: TextBlock = { id, type, version: BLOCK_VERSION, position, data: { children: sanitizeBlockChildren(data.children), ...(blanks ? { blanks } : {}) } };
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
    case 'MATH': {
      const latex = typeof data.latex === 'string' ? data.latex.slice(0, 4000) : '';
      const block: MathBlock = { id, type, version: BLOCK_VERSION, position, data: { latex: latex.trim().length > 0 ? latex : '' } };
      return block;
    }
    case 'YOUTUBE': {
      const url = asString(data.url, 2048);
      if (!url) return null;
      const startAt = clampInt(data.startAt, 0, 86_400);
      const videoId = asString(data.videoId, 20);
      const block: YoutubeBlock = {
        id,
        type,
        version: BLOCK_VERSION,
        position,
        data: { url, videoId: videoId ?? undefined, startAt: startAt ?? undefined },
      };
      return block;
    }
    case 'IMAGE': {
      if (!isUuid(data.assetId)) return null;
      const block: ImageBlock = {
        id,
        type,
        version: BLOCK_VERSION,
        position,
        data: {
          assetId: data.assetId,
          alt: asString(data.alt, 500),
          caption: asString(data.caption, 1000),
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
      const block: QuestionReferenceBlock = {
        id,
        type,
        version: BLOCK_VERSION,
        position,
        data: {
          activityId: Math.trunc(data.activityId),
          questionId: data.questionId,
        },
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
    if (block) blocks.push(block);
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

function blockForPayload(block: LessonBlock): LessonBlock {
  switch (block.type) {
    case 'TEXT': {
      const data: TextBlock['data'] = { children: block.data.children };
      if (block.data.blanks && Object.keys(block.data.blanks).length > 0) data.blanks = block.data.blanks;
      return { ...block, data };
    }
    case 'HEADING':
      return { ...block, data: { level: block.data.level, children: headingChildrenForPayload(block.data.children) } };
    case 'QUOTE':
      return { ...block, data: { children: block.data.children } };
    case 'CALLOUT':
      return { ...block, data: { variant: block.data.variant, children: block.data.children } };
    case 'DIVIDER':
      return { ...block, data: {} };
    case 'MATH':
      return { ...block, data: { latex: latexForPayload(block.data.latex) } };
    case 'YOUTUBE': {
      const data: YoutubeBlock['data'] = { url: block.data.url };
      if (block.data.videoId) data.videoId = block.data.videoId;
      if (block.data.startAt != null) data.startAt = clampInt(block.data.startAt, 0, 86_400);
      return { ...block, data };
    }
    case 'IMAGE':
      return { ...block, data: { assetId: block.data.assetId, alt: block.data.alt, caption: block.data.caption } };
    case 'FILE':
      return { ...block, data: { assetId: block.data.assetId, title: block.data.title } };
    case 'DRAWING':
      return { ...block, data: { strokes: block.data.strokes.map((stroke) => ({ ...stroke, points: [...stroke.points] })) } };
    case 'ACTIVITY_REFERENCE':
      return { ...block, data: { activityId: block.data.activityId } };
    case 'QUESTION_REFERENCE':
      return { ...block, data: { activityId: block.data.activityId, questionId: block.data.questionId } };
    case 'EXCALIDRAW':
    case 'CALCULATOR':
      // Unreachable in practice (createBlock refuses these types); kept for
      // switch exhaustiveness over the closed LessonBlock union.
      return { ...block, data: {} };
  }
}

/** Convert editor state to a backend-safe payload. */
export function documentToPayload(document: EditorDocument): LessonDocumentPayload {
  return {
    schemaVersion: DOCUMENT_SCHEMA_VERSION,
    blocks: document.blocks.map(blockForPayload),
  };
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
  return { id: createBlockId(), type: 'YOUTUBE', version: BLOCK_VERSION, position: defaultBlockPosition(), data: { url: '' } };
}

export function createImageBlock(): ImageBlock {
  return { id: createBlockId(), type: 'IMAGE', version: BLOCK_VERSION, position: defaultBlockPosition(), data: { assetId: '' } };
}

export function createFileBlock(): FileBlock {
  return { id: createBlockId(), type: 'FILE', version: BLOCK_VERSION, position: defaultBlockPosition(), data: { assetId: '' } };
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

/** Deep-clone the TEXT/QUOTE/CALLOUT children (paragraph + inline), nesting included. */
export function cloneBlockChildren(children: readonly BlockChildNode[]): BlockChildNode[] {
  return children.map((child) => {
    if (child.type === 'paragraph') {
      return { type: 'paragraph', children: child.children.map(cloneInlineNode) };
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
      const data: TextBlock['data'] = { children: cloneBlockChildren(block.data.children) };
      if ((block.data as TextBlock['data']).blanks) data.blanks = { ...((block.data as TextBlock['data']).blanks ?? {}) };
      // Deep clone blanks answers arrays
      if (data.blanks) {
        for (const k of Object.keys(data.blanks)) {
          data.blanks[k] = { ...data.blanks[k], answers: [...data.blanks[k].answers] };
        }
      }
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
    case 'DRAWING':
      return { strokes: block.data.strokes.map((stroke) => ({ ...stroke, points: stroke.points.map((point) => ({ ...point })) })) };
    case 'ACTIVITY_REFERENCE':
      return { activityId: block.data.activityId };
    case 'QUESTION_REFERENCE':
      return { activityId: block.data.activityId, questionId: block.data.questionId };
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
      return block.data.assetId.length > 0;
    case 'DRAWING':
      return drawingHasMeaningfulContent(block.data.strokes);
    case 'ACTIVITY_REFERENCE':
      return block.data.activityId > 0;
    case 'QUESTION_REFERENCE':
      return block.data.activityId > 0 && block.data.questionId.trim().length > 0;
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
    } else if (child.type === 'text' || child.type === 'link' || child.type === 'inline-answer' || child.type === 'inline-highlight' || child.type === 'inline-icon') {
      if (inlineNodesHaveContent([child])) return true;
    }
  }
  return false;
}

export function countMeaningfulBlocks(document: EditorDocument): number {
  return document.blocks.reduce((acc, block) => acc + (blockHasMeaningfulContent(block) ? 1 : 0), 0);
}
