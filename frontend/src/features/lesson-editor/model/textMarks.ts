import type { InlineMark, TextColorMark, FontSizeMark, TextMark } from './types';

/**
 * Single canonical mark layer (SchoolPoint Text AST ↔ backend contract).
 *
 * `normalizeMarks` lives HERE and only here — everything else (adapters,
 * HTML surface, renderers) imports it. It mirrors the backend JSON Schema
 * oneOf for `marks` (maxItems 8, uniqueItems, additionalProperties false):
 *  - legacy string marks: `bold` | `italic` | `underline` | `strikethrough` | `inlineCode`;
 *  - object marks: `{"type":"textColor","color":"#RRGGBB"}` (verbatim, `^#[0-9A-Fa-f]{6}$`);
 *  - object marks: `{"type":"fontSize","value":8..96}` (integer only).
 * Anything that does not match is dropped — never clamped, never coerced.
 */

/** Canonical legacy mark order (stable output for serialization/tests). */
export const INLINE_MARKS_ORDER: readonly InlineMark[] = [
  'bold',
  'italic',
  'underline',
  'strikethrough',
  'inlineCode',
];

const MARK_SET = new Set<string>(INLINE_MARKS_ORDER);

const TEXT_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

/** Backend maxItems 8 per text node. */
export const MAX_MARKS = 8;

export type LegacyTextMark = InlineMark;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseLegacyMark(value: unknown): InlineMark | null {
  if (typeof value === 'string' && MARK_SET.has(value)) return value as InlineMark;
  return null;
}

/** Strict: only `{type, color}`, color must be canonical #RRGGBB (kept verbatim). */
function parseTextColorMark(value: unknown): TextColorMark | null {
  if (!isPlainObject(value)) return null;
  const keys = Object.keys(value);
  if (keys.length !== 2 || value.type !== 'textColor') return null;
  if (typeof value.color !== 'string' || !TEXT_COLOR_RE.test(value.color)) return null;
  return { type: 'textColor', color: value.color };
}

/** Strict: only `{type, value}`, value must be an integer in 8..96. */
function parseFontSizeMark(value: unknown): FontSizeMark | null {
  if (!isPlainObject(value)) return null;
  const keys = Object.keys(value);
  if (keys.length !== 2 || value.type !== 'fontSize') return null;
  const size = value.value;
  if (typeof size !== 'number' || !Number.isInteger(size) || size < 8 || size > 96) return null;
  return { type: 'fontSize', value: size };
}

function sortMarks(marks: readonly TextMark[]): TextMark[] {
  const legacy: InlineMark[] = [];
  const textColor: TextColorMark[] = [];
  const fontSize: FontSizeMark[] = [];
  for (const mark of marks) {
    if (typeof mark === 'string') legacy.push(mark);
    else if (mark.type === 'textColor') textColor.push(mark);
    else fontSize.push(mark);
  }
  legacy.sort((a, b) => INLINE_MARKS_ORDER.indexOf(a) - INLINE_MARKS_ORDER.indexOf(b));
  return [...legacy, ...textColor, ...fontSize];
}

/**
 * Deduplicate + validate + canonically order an unknown `marks` value.
 * Returns `undefined` when the result is empty (model keeps `marks` optional).
 * Cap: MAX_MARKS (backend maxItems 8); at most one textColor and one fontSize.
 */
export function normalizeMarks(marks: unknown): TextMark[] | undefined {
  if (!Array.isArray(marks)) return undefined;
  const seenLegacy = new Set<InlineMark>();
  let textColor: TextColorMark | undefined;
  let fontSize: FontSizeMark | undefined;
  for (const value of marks) {
    const legacy = parseLegacyMark(value);
    if (legacy != null) {
      seenLegacy.add(legacy);
      continue;
    }
    const color = parseTextColorMark(value);
    if (color != null) {
      textColor ??= color;
      continue;
    }
    const size = parseFontSizeMark(value);
    if (size != null && fontSize == null) fontSize = size;
  }
  const out = sortMarks([...seenLegacy, ...(textColor ? [textColor] : []), ...(fontSize ? [fontSize] : [])]);
  return out.length > 0 ? out.slice(0, MAX_MARKS) : undefined;
}

export function hasMark(marks: readonly TextMark[] | undefined, mark: LegacyTextMark): boolean {
  return marks?.includes(mark) ?? false;
}

export function getTextColor(marks: readonly TextMark[] | undefined): string | undefined {
  if (!marks) return undefined;
  for (const mark of marks) {
    if (typeof mark !== 'string' && mark.type === 'textColor') return mark.color;
  }
  return undefined;
}

export function getFontSize(marks: readonly TextMark[] | undefined): number | undefined {
  if (!marks) return undefined;
  for (const mark of marks) {
    if (typeof mark !== 'string' && mark.type === 'fontSize') return mark.value;
  }
  return undefined;
}

/** Toggle a legacy string mark (core-only; value marks handled by dedicated setters). */
export function toggleLegacyMark(marks: readonly TextMark[] | undefined, mark: LegacyTextMark): TextMark[] | undefined {
  const current = normalizeMarks(marks) ?? [];
  const next = hasMark(current, mark)
    ? current.filter((m) => m !== mark)
    : [...current, mark];
  return normalizeMarks(next);
}

/**
 * Set the textColor mark (canonical #RRGGBB, verbatim). An invalid color is
 * treated as clear — the model can never hold a non-canonical color.
 */
export function setTextColor(marks: readonly TextMark[] | undefined, color: string): TextMark[] | undefined {
  const current = normalizeMarks(marks) ?? [];
  const without = current.filter((m) => typeof m === 'string' || m.type !== 'textColor');
  if (!TEXT_COLOR_RE.test(color)) return normalizeMarks(without);
  return normalizeMarks([...without, { type: 'textColor', color }]);
}

export function clearTextColor(marks: readonly TextMark[] | undefined): TextMark[] | undefined {
  const current = normalizeMarks(marks) ?? [];
  return normalizeMarks(current.filter((m) => typeof m === 'string' || m.type !== 'textColor'));
}

/**
 * Set the fontSize mark (integer 8..96). An invalid value (non-integer, out of
 * range, `'24px'`) is treated as clear — the model never holds `24.5`/`24px`.
 */
export function setFontSize(marks: readonly TextMark[] | undefined, value: number): TextMark[] | undefined {
  const current = normalizeMarks(marks) ?? [];
  const without = current.filter((m) => typeof m === 'string' || m.type !== 'fontSize');
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 8 || value > 96) {
    return normalizeMarks(without);
  }
  return normalizeMarks([...without, { type: 'fontSize', value }]);
}

export function clearFontSize(marks: readonly TextMark[] | undefined): TextMark[] | undefined {
  const current = normalizeMarks(marks) ?? [];
  return normalizeMarks(current.filter((m) => typeof m === 'string' || m.type !== 'fontSize'));
}

/* ── DOM surface primitives (shared: HTML adapter + DOM selection engine) ── */

const MARK_TAG_PAIRS: ReadonlyArray<readonly [InlineMark, string]> = [
  ['bold', 'strong'],
  ['italic', 'em'],
  ['underline', 'u'],
  ['strikethrough', 's'],
  ['inlineCode', 'code'],
] as const;

/** Canonical creation tags (legacy mark → element). The only tags the DOM selection engine may create. */
export const LEGACY_MARK_TO_TAG: ReadonlyMap<InlineMark, string> = new Map(MARK_TAG_PAIRS);

const LEGACY_TAG_TO_MARK_MAP = new Map<string, InlineMark>([
  ['strong', 'bold'],
  ['b', 'bold'],
  ['em', 'italic'],
  ['i', 'italic'],
  ['u', 'underline'],
  ['s', 'strikethrough'],
  ['strike', 'strikethrough'],
  ['del', 'strikethrough'],
  ['code', 'inlineCode'],
]);

/** Tag → legacy mark (parser + selection engine read effective marks from this). */
export const LEGACY_TAG_TO_MARK: ReadonlyMap<string, InlineMark> = LEGACY_TAG_TO_MARK_MAP;

/** `rgb(r, g, b)` / `rgba(r, g, b, 1)` (integer channels, opaque) → `#rrggbb`. */
const RGB_RE = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*([\d.]+)\s*)?\)$/i;

export function parseColorToHex(value: string): string | undefined {
  // Canonical #RRGGBB is taken verbatim (case preserved).
  if (/^#[0-9A-Fa-f]{6}$/.test(value)) return value;
  // Browser-normalized inline style (e.g. contentEditable rewrite) — only an
  // opaque integer rgb()/rgba() is convertible deterministically.
  const match = RGB_RE.exec(value);
  if (match == null) return undefined;
  const r = Number(match[1]);
  const g = Number(match[2]);
  const b = Number(match[3]);
  if (match[4] != null && Number(match[4]) !== 1) return undefined;
  if (r > 255 || g > 255 || b > 255) return undefined;
  const hex = (channel: number): string => channel.toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

const FONT_SIZE_PX_RE = /^(\d+)px$/i;

export function parseFontSizePx(value: string): number | undefined {
  const match = FONT_SIZE_PX_RE.exec(value);
  if (match == null) return undefined;
  const size = Number(match[1]);
  return size >= 8 && size <= 96 ? size : undefined;
}