import type { TextPage } from '../api/textLayerClient';

/**
 * Build selection text from the TextLayer model (document order),
 * not from `Range.toString()`.
 *
 * Why: the overlay renders every word as an absolutely-positioned
 * `<span>` with no whitespace text nodes between them, so
 * `range.toString()` concatenates words without spaces
 * ("This___myweeklystatusu..."). Joining with a naive `words.join(' ')`
 * is also wrong: it inserts a space before closing punctuation
 * ("Hello , world !").
 *
 * Rules:
 * - document order is defined by TextPage.lines[].words[] order;
 * - selected words keep their original TextLayer `text`;
 * - single space between words, except:
 *   - no space BEFORE closing punctuation (`, . ! ? : ; ) ] } % …`
 *     and closing quotes when detectable;
 *   - no space AFTER an opening bracket/quote (`( [ { “ ‘ «`
 *     and an opening `"` / `'` when detectable);
 * - `"`, `'` alternate opening/closing (first occurrence opens);
 * - `_` / `__` / `___` are normal word tokens (spaces on both sides);
 * - a transition between lines is a single space (same as between words).
 */

const CLOSING_PUNCT_RE = /^[,.!?:;)\]}%…]+$/;
const OPENING_TOKEN_RE = /^[([{\u201C\u2018\u00AB]+$/;
const CLOSING_QUOTE_RE = /^[\u201D\u2019\u00BB]+$/;
const LONE_ASCII_QUOTE_RE = /^["']+$/;

function stripCompositeId(id: string): string {
  // DOM may carry `page:{n}:word:{id}` (data-text-word-id); model ids are plain.
  const m = /word:(.+)$/.exec(id);
  return m ? m[1] : id;
}

function isClosingPunct(token: string): boolean {
  if (CLOSING_PUNCT_RE.test(token)) return true;
  if (CLOSING_QUOTE_RE.test(token)) return true;
  return false;
}

function isOpeningToken(token: string): boolean {
  return OPENING_TOKEN_RE.test(token);
}

/**
 * Order selected word ids by TextLayer document order.
 * Unknown ids are ignored (defensive: detector/DOM drift).
 */
export function orderSelectedWords(
  page: TextPage,
  selectedWordIds: string[],
): { id: string; text: string; lineIndex: number }[] {
  const wanted = new Set<string>();
  for (const raw of selectedWordIds) {
    wanted.add(raw);
    wanted.add(stripCompositeId(raw));
  }
  const ordered: { id: string; text: string; lineIndex: number }[] = [];
  page.lines.forEach((line, lineIndex) => {
    for (const w of line.words) {
      if (wanted.has(w.id) || wanted.has(`page:${page.pageIndex}:word:${w.id}`)) {
        ordered.push({ id: w.id, text: w.text, lineIndex });
      }
    }
  });
  return ordered;
}

export function buildSelectionText(page: TextPage, selectedWordIds: string[]): string {
  const ordered = orderSelectedWords(page, selectedWordIds);
  if (ordered.length === 0) return '';

  let out = '';
  let prevEndsWithOpening = false;
  let asciiQuoteOpen = true; // first lone `"` / `'` in the selection opens

  ordered.forEach((word, index) => {
    const token = word.text;
    if (!token) return;

    if (index === 0) {
      out = token;
    } else if (isClosingPunct(token)) {
      out += token;
    } else if (LONE_ASCII_QUOTE_RE.test(token)) {
      if (asciiQuoteOpen) {
        out += ` ${token}`;
        asciiQuoteOpen = false;
        prevEndsWithOpening = true;
        return;
      }
      out += token; // closing quote: no space before
      asciiQuoteOpen = true;
      prevEndsWithOpening = false;
      return;
    } else if (prevEndsWithOpening) {
      out += token;
    } else {
      out += ` ${token}`;
    }

    // Update opening state for the NEXT token: only a lone opener
    // (`(`, `[`, `{`, `“`, `‘`, `«`, or a lone opening `"`/`'`)
    // suppresses the space after it. Attached forms like `"to` already
    // contain their word, so they reset the flag.
    prevEndsWithOpening = isOpeningToken(token);
  });

  return out;
}
