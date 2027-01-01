import { deserializeContentBlocks } from './Question';
import type { ContentBlock, QuestionType, QuestionVersionResponse, YoutubeBlockData } from './Question';

/**
 * Human-readable projection of a question for summary/preview surfaces
 * (Lesson Editor QUESTION_REFERENCE card, delete confirmation, …).
 *
 * `questionText` is NOT always authored text. For the structured content types
 * (`INPUT`, `FILL_GAPS`, `FILL_IN_BLANKS`, `EXPRESSION`) it is a DERIVED
 * projection built by `buildQuestionText()`:
 *
 *   text block              → its value
 *   math block              → `$latex$`
 *   answer_placeholder block → `[<placeholderId>]`
 *
 * Rendering that string directly exposes the internal placeholder ids (UUIDs)
 * to the user. The structured `content` document is the SSOT for the visible
 * question, so display code must rebuild the inline sequence from it:
 *
 *   TEXT    → text
 *   MATH    → math
 *   INPUT   → blank (no id is shown)
 *
 * The projection below is intentionally pure and UI-free; the card decides how
 * to paint text/math/blank. When `content` is absent (legacy rows) the derived
 * `questionText` is parsed back, but placeholder tokens are recognized only for
 * the structured question types and only as UUIDs — the confirmed id format
 * produced by the composer (`crypto.randomUUID()`), never a blind bracket
 * replacement that would eat `[0,1]` or `[idea]` in ordinary text.
 */

export type QuestionDisplayPart =
  | { kind: 'text'; text: string }
  | { kind: 'math'; latex: string }
  | { kind: 'blank'; placeholderId: string }
  | { kind: 'youtube'; data: YoutubeBlockData };

/** Question types whose `questionText` is a derived `[placeholderId]` projection. */
const PLACEHOLDER_QUESTION_TYPES: ReadonlySet<QuestionType> = new Set([
  'INPUT',
  'EXPRESSION',
  'FILL_IN_BLANKS',
  'FILL_GAPS',
]);

/**
 * Placeholder token emitted by `buildQuestionText` (`[id]`). Strict UUID: the
 * composer creates placeholder ids with `crypto.randomUUID()`, and backend
 * INPUT ids are UUIDs. This avoids converting ordinary bracketed text.
 */
const UUID_PLACEHOLDER_RE =
  /\[([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\]/gi;

function contentBlockToPart(block: ContentBlock): QuestionDisplayPart | null {
  switch (block.type) {
    case 'text':
      return block.value.length > 0 ? { kind: 'text', text: block.value } : null;
    case 'math':
      return block.latex.trim().length > 0 ? { kind: 'math', latex: block.latex } : null;
    case 'answer_placeholder':
      // The id is the answer key, never display content.
      return { kind: 'blank', placeholderId: block.id };
    case 'image':
      return block.caption != null && block.caption.length > 0
        ? { kind: 'text', text: block.caption }
        : null;
    case 'YOUTUBE':
      return block.data.videoId
        ? { kind: 'youtube', data: block.data }
        : null;
    default:
      return null;
  }
}

function legacyQuestionTextParts(
  questionText: string,
  questionType: QuestionType | undefined,
): QuestionDisplayPart[] {
  if (questionText.length === 0) return [];
  if (questionType == null || !PLACEHOLDER_QUESTION_TYPES.has(questionType)) {
    return [{ kind: 'text', text: questionText }];
  }

  const parts: QuestionDisplayPart[] = [];
  let lastIndex = 0;
  UUID_PLACEHOLDER_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = UUID_PLACEHOLDER_RE.exec(questionText)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ kind: 'text', text: questionText.slice(lastIndex, match.index) });
    }
    parts.push({ kind: 'blank', placeholderId: match[1] });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < questionText.length) {
    parts.push({ kind: 'text', text: questionText.slice(lastIndex) });
  }
  return parts.length > 0 ? parts : [{ kind: 'text', text: questionText }];
}

/**
 * Inline display sequence for a question version.
 *
 * Structured `content` wins (TEXT/MATH/INPUT order preserved); otherwise the
 * legacy `questionText` is used, with strict UUID placeholder tokens converted
 * to blanks for the structured types.
 */
export function questionDisplayParts(
  version: QuestionVersionResponse | null | undefined,
): QuestionDisplayPart[] {
  if (version == null) return [];

  // `content` is the answer channel of the placeholder types only. A
  // non-placeholder type keeps its authored `questionText` even if a legacy
  // row happens to carry structured content.
  const isPlaceholderType =
    version.questionType != null && PLACEHOLDER_QUESTION_TYPES.has(version.questionType);
  if (isPlaceholderType) {
    const structured = version.content?.content;
    if (structured != null && structured.length > 0) {
      const parts = deserializeContentBlocks(version.content)
        .map(contentBlockToPart)
        .filter((part): part is QuestionDisplayPart => part != null);
      if (parts.length > 0) return parts;
    }
  }

  return legacyQuestionTextParts(version.questionText ?? '', version.questionType);
}

/**
 * One-line plain-text projection (titles, confirmations, list rows). Blanks
 * become `____`; math loses its `$…$` delimiters so the result is readable.
 */
export function questionDisplayText(
  version: QuestionVersionResponse | null | undefined,
): string {
  return questionDisplayParts(version)
    .map((part) => {
      if (part.kind === 'blank') return '____';
      if (part.kind === 'math') return part.latex;
      if (part.kind === 'youtube') return part.data.title || part.data.url;
      return part.text.replace(/(\$\$?)([^$]+)\1/g, '$2');
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}
