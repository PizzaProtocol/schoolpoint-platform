import type { InlineAnswerNode, InlineNode, InlineTextNode, BlockChildNode, ParagraphNode, TextMark, ListNode, ListItemNode } from './types';
import {
  getFontSize,
  getTextColor,
  normalizeMarks,
  LEGACY_TAG_TO_MARK,
  LEGACY_MARK_TO_TAG,
  parseColorToHex,
  parseFontSizePx,
  INLINE_MARKS_ORDER,
} from './textMarks';
import { CALLOUT_DEFINITIONS, isCalloutVariant } from './calloutRegistry';
import { getInlineIcon, isInlineIconId } from './inlineIconRegistry';

/**
 * SchoolPoint Text AST ↔ DOM/HTML conversion.
 *
 * HTML is used ONLY as an editing-surface implementation detail — the
 * persisted format is the AST (editor-independent). All `<` characters are
 * escaped at render time (RFC R3), never stored.
 *
 * Marks in the HTML surface:
 *  - legacy marks (bold/italic/underline/strikethrough/inlineCode) → semantic
 *    tags (strong/em/u/s/code) with their canonical { open, close } tags;
 *  - textColor → `<span style="color: {color}">` (canonical #RRGGBB, verbatim);
 *  - fontSize → `<span style="font-size: {value}px">` (integer 8..96).
 * One combined span carries both object marks (no nesting), placed outermost.
 * Parsing accepts ONLY `color` / `font-size` from the style attribute, with a
 * deterministic browser-normalized `rgb()/rgba()` → `#rrggbb` fallback.
 */

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const MARK_TAGS: ReadonlyArray<[string, string, string]> = INLINE_MARKS_ORDER.map(
  (mark) => [mark, LEGACY_MARK_TO_TAG.get(mark) ?? mark, LEGACY_MARK_TO_TAG.get(mark) ?? mark],
);

/** Marks sorted by the canonical order for stable output. */
function sortedMarks(node: InlineTextNode): TextMark[] {
  return normalizeMarks(node.marks) ?? [];
}

function inlineNodeToHtml(node: InlineNode): string {
  if (node.type === 'text') {
    let html = escapeHtml(node.text);
    const marks = sortedMarks(node);
    const color = getTextColor(marks);
    const fontSize = getFontSize(marks);
    for (const mark of marks) {
      if (typeof mark !== 'string') continue;
      const tag = MARK_TAGS.find(([name]) => name === mark)?.[1];
      if (tag) html = `<${tag}>${html}</${tag}>`;
    }
    // Single combined span (outermost) carries the object marks.
    if (color != null || fontSize != null) {
      const styles: string[] = [];
      if (color != null) styles.push(`color: ${color}`);
      if (fontSize != null) styles.push(`font-size: ${fontSize}px`);
      html = `<span style="${styles.join('; ')}">${html}</span>`;
    }
    return html;
  }
  if (node.type === 'inline-answer') {
    return `<span class="inline-blank-pill" data-inline-blank-id="${escapeHtml(node.id)}" data-answer-id="${escapeHtml(node.id)}" data-answer-type="${escapeHtml(node.answerType)}" contenteditable="false">Введите ответ...</span>`;
  }
  if (node.type === 'inline-highlight') {
    const def = CALLOUT_DEFINITIONS[node.variant];
    const inner = node.children.map(inlineNodeToHtml).join('');
    return `<span class="inline-highlight" data-highlight-id="${escapeHtml(node.id)}" data-variant="${escapeHtml(node.variant)}" contenteditable="false"><img src="${escapeHtml(def.asset)}" alt="" aria-hidden="true" style="width:20px;height:20px;vertical-align:middle;margin-right:4px;">${inner}</span>`;
  }
  if (node.type === 'inline-icon') {
    const def = getInlineIcon(node.iconId);
    if (def) {
      return `<span class="inline-icon" data-icon-id="${escapeHtml(node.iconId)}" data-instance-id="${escapeHtml(node.id)}" contenteditable="false"><img src="${escapeHtml(def.asset)}" alt="" aria-hidden="true" style="width:20px;height:20px;vertical-align:middle;"></span>`;
    }
    return '';
  }
  const inner = node.children.map(inlineNodeToHtml).join('');
  return `<a href="${escapeHtml(node.url)}">${inner}</a>`;
}

function listItemToHtml(item: ListItemNode, parentQuestionId?: string): string {
  const parts: string[] = [];
  let inlineBuffer: InlineNode[] = [];
  const parentAttr = parentQuestionId ? ` data-parent-question-id="${escapeHtml(parentQuestionId)}"` : '';

  const flushInlines = (): void => {
    if (inlineBuffer.length > 0) {
      parts.push(`<p${parentAttr}>${inlineBuffer.map(inlineNodeToHtml).join('')}</p>`);
      inlineBuffer = [];
    }
  };

  for (const child of item.children) {
    if (child.type === 'paragraph') {
      flushInlines();
      parts.push(`<p${parentAttr}>${child.children.length === 0 ? '<br>' : child.children.map(inlineNodeToHtml).join('')}</p>`);
    } else if (child.type === 'link' || child.type === 'text' || child.type === 'inline-answer' || child.type === 'inline-highlight' || child.type === 'inline-icon') {
      inlineBuffer.push(child);
    }
  }
  flushInlines();
  return parts.join('');
}

function listNodeToHtml(list: ListNode, parentQuestionId?: string): string {
  const tag = list.ordered ? 'ol' : 'ul';
  const itemsHtml = list.items.map(item => `<li>${listItemToHtml(item, parentQuestionId)}</li>`).join('');
  return `<${tag}>${itemsHtml}</${tag}>`;
}

/** Blocks-level HTML for contentEditable surface. */
export function blockChildrenToHtml(children: readonly BlockChildNode[], parentQuestionId?: string): string {
  const parts: string[] = [];
  let inlineBuffer: InlineNode[] = [];
  const parentAttr = parentQuestionId ? ` data-parent-question-id="${escapeHtml(parentQuestionId)}"` : '';

  const flushInlines = (): void => {
    if (inlineBuffer.length > 0) {
      parts.push(`<p${parentAttr}>${inlineBuffer.map(inlineNodeToHtml).join('')}</p>`);
      inlineBuffer = [];
    }
  };

  for (const child of children) {
    if (child.type === 'paragraph') {
      flushInlines();
      parts.push(`<p${parentAttr}>${child.children.length === 0 ? '<br>' : child.children.map(inlineNodeToHtml).join('')}</p>`);
    } else if (child.type === 'list') {
      flushInlines();
      parts.push(listNodeToHtml(child, parentQuestionId));
    } else if (child.type === 'link' || child.type === 'text' || child.type === 'inline-answer' || child.type === 'inline-highlight' || child.type === 'inline-icon') {
      inlineBuffer.push(child);
    }
  }
  flushInlines();
  return parts.join('');
}

/** Inline-only HTML (HEADING). */
export function inlineNodesToHtml(nodes: readonly InlineNode[]): string {
  return nodes.map(inlineNodeToHtml).join('');
}

/* ── DOM → AST ──────────────────────────────────────────────────────────── */

/**
 * Marks accumulator during the DOM walk. Legacy marks are keyed by the mark
 * string; object marks by their type, so re-adding the same type REPLACES the
 * value — the innermost (closest to the text run) declaration wins.
 */
type MarkAccumulator = Map<string, TextMark>;

function addMark(marks: MarkAccumulator, mark: TextMark): void {
  marks.set(typeof mark === 'string' ? mark : mark.type, mark);
}

/** Canonical semantic key of a marks list (stable after normalizeMarks). */
function marksKey(marks: readonly TextMark[] | undefined): string {
  return JSON.stringify(normalizeMarks(marks) ?? []);
}

/** Push a text node, merging it into the previous one when marks are canonically equal. */
function mergeTextNode(list: InlineNode[], textNode: InlineTextNode): void {
  const last = list[list.length - 1];
  if (last && last.type === 'text' && marksKey(last.marks) === marksKey(textNode.marks)) {
    last.text += textNode.text;
    return;
  }
  list.push(textNode);
}

/** Parse a raw `style` attribute — extract ONLY color and font-size. */
function parseStyleDeclaration(styleAttr: string | null): { color?: string; fontSize?: string } {
  if (!styleAttr) return {};
  let color: string | undefined;
  let fontSize: string | undefined;
  for (const declaration of styleAttr.split(';')) {
    const colon = declaration.indexOf(':');
    if (colon < 0) continue;
    const key = declaration.slice(0, colon).trim().toLowerCase();
    const value = declaration.slice(colon + 1).trim();
    if (key === 'color') color = value;
    else if (key === 'font-size') fontSize = value;
  }
  return { color, fontSize };
}

/** Extract canonical object marks from an element's style attribute (if any). */
function addStyleMarks(marks: MarkAccumulator, el: Element): void {
  const { color, fontSize } = parseStyleDeclaration(el.getAttribute('style'));
  if (color != null) {
    const hex = parseColorToHex(color);
    if (hex != null) addMark(marks, { type: 'textColor', color: hex });
  }
  if (fontSize != null) {
    const size = parseFontSizePx(fontSize);
    if (size != null) addMark(marks, { type: 'fontSize', value: size });
  }
}

/**
 * Single recursive DOM walker (used for both plain text and link content —
 * there is no second parser for links).
 *
 * Marks are inherited by cloning the parent accumulator per element
 * (`childMarks = clone(parentMarks)`), then augmented with the element's own
 * style marks (textColor/fontSize) and legacy tag mark. Object marks of the
 * same type REPLACE the inherited value (innermost wins); legacy marks dedup
 * by key. Link content is redirected into an open-link stack, so marks that
 * live on ancestors AROUND the link (e.g. `<strong><a>…</a></strong>`) are
 * preserved on the text nodes inside `link.children`. The link node itself
 * never carries marks.
 */
function collectInlineFromElement(el: Element): InlineNode[] {
  const nodes: InlineNode[] = [];
  // Open link contexts — text runs land in the innermost link's children.
  const openLinks: Array<{ url: string; children: InlineTextNode[] }> = [];

  const pushTextNode = (raw: string, marks: MarkAccumulator): void => {
    const text = normalizeTextRun(raw);
    if (text.length === 0) return;
    const textNode: InlineTextNode = {
      type: 'text',
      text,
      marks: normalizeMarks([...marks.values()]),
    };
    if (openLinks.length > 0) {
      mergeTextNode(openLinks[openLinks.length - 1].children, textNode);
    } else {
      mergeTextNode(nodes, textNode);
    }
  };

  const walkChildren = (parent: Node, marks: MarkAccumulator): void => {
    for (const child of Array.from(parent.childNodes)) {
      if (child.nodeType === Node.ELEMENT_NODE && (child as Element).tagName.toLowerCase() === 'br') {
        continue;
      }
      walk(child, marks);
    }
  };

  const walk = (node: Node, marks: MarkAccumulator): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      pushTextNode(node.textContent ?? '', marks);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const elNode = node as Element;
    const tag = elNode.tagName.toLowerCase();
    const childMarks = new Map(marks);
    addStyleMarks(childMarks, elNode);

    // Handle inline answer / blank placeholders (lesson cloze + legacy task inline-answer)
    if (tag === 'span' && (elNode.getAttribute('class')?.includes('inline-answer') || elNode.getAttribute('class')?.includes('inline-blank-pill'))) {
      const answerId = elNode.getAttribute('data-answer-id') ?? elNode.getAttribute('data-inline-blank-id') ?? elNode.getAttribute('data-blank-id');
      const answerType = elNode.getAttribute('data-answer-type') ?? 'TEXT';
      if (answerId) {
        const inlineAnswer: InlineAnswerNode = {
          type: 'inline-answer',
          id: answerId,
          answerType: answerType as InlineAnswerNode['answerType'],
        };
        nodes.push(inlineAnswer);
        return;
      }
    }

    // Handle inline highlight placeholders
    if (tag === 'span' && elNode.getAttribute('class')?.includes('inline-highlight')) {
      const highlightId = elNode.getAttribute('data-highlight-id');
      const variant = elNode.getAttribute('data-variant');
      if (highlightId && isCalloutVariant(variant)) {
        const children: InlineNode[] = [];
        for (const child of Array.from(elNode.childNodes)) {
          if (child.nodeType === Node.TEXT_NODE) {
            const raw = normalizeTextRun(child.textContent ?? '');
            if (raw.length > 0) {
              children.push({ type: 'text', text: raw });
            }
          } else if (child.nodeType === Node.ELEMENT_NODE) {
            const childEl = child as Element;
            // Skip the <img> icon element
            if (childEl.tagName.toLowerCase() === 'img') continue;
            children.push(...collectInlineFromElement(childEl));
          }
        }
        nodes.push({ type: 'inline-highlight', id: highlightId, variant, children });
        return;
      }
    }

    // Handle inline icon placeholders
    if (tag === 'span' && elNode.getAttribute('class')?.includes('inline-icon')) {
      const iconId = elNode.getAttribute('data-icon-id');
      const instanceId = elNode.getAttribute('data-instance-id');
      if (iconId && isInlineIconId(iconId) && instanceId) {
        nodes.push({ type: 'inline-icon', id: instanceId, iconId });
        return;
      }
    }

    if (tag === 'a') {
      const href = elNode.getAttribute('href');
      const url = href != null && /^https?:\/\//i.test(href.trim()) ? href.trim() : null;
      if (url == null) {
        // link without a valid url is a pass-through element (no link node)
        walkChildren(elNode, childMarks);
        return;
      }
      openLinks.push({ url, children: [] });
      walkChildren(elNode, childMarks);
      const link = openLinks.pop()!;
      if (link.children.length > 0) nodes.push({ type: 'link', url: link.url, children: link.children });
      return;
    }

    const mark = LEGACY_TAG_TO_MARK.get(tag);
    if (mark) addMark(childMarks, mark);
    // unknown/structural elements (span, div, br handling below)
    walkChildren(elNode, childMarks);
  };

  walk(el, new Map());
  return nodes;
}

/** Shared with the DOM selection engine for reading effective marks (re-exported for contract compat). */
export { LEGACY_MARK_TO_TAG, LEGACY_TAG_TO_MARK, parseColorToHex, parseFontSizePx } from './textMarks';

function normalizeTextRun(raw: string): string {
  return raw.replace(/\u00a0/g, ' ');
}

function isParagraphElement(el: Element): boolean {
  return el.tagName.toLowerCase() === 'p';
}

function isListElement(el: Element): boolean {
  const tag = el.tagName.toLowerCase();
  return tag === 'ol' || tag === 'ul';
}

function isListItemElement(el: Element): boolean {
  return el.tagName.toLowerCase() === 'li';
}

/**
 * Parse a list element (<ol> or <ul>) into a ListNode.
 */
function parseListElement(el: Element): ListNode | null {
  const tag = el.tagName.toLowerCase();
  const ordered = tag === 'ol';
  const items: ListItemNode[] = [];
  
  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType !== Node.ELEMENT_NODE) continue;
    const itemEl = child as Element;
    if (!isListItemElement(itemEl)) continue;
    
    const itemChildren: BlockChildNode[] = [];
    let inlineBuffer: InlineNode[] = [];
    
    const flushInlines = (): void => {
      if (inlineBuffer.length > 0) {
        itemChildren.push({ type: 'paragraph', children: inlineBuffer });
        inlineBuffer = [];
      }
    };
    
    for (const node of Array.from(itemEl.childNodes)) {
      if (node.nodeType === Node.TEXT_NODE) {
        const raw = normalizeTextRun(node.textContent ?? '');
        if (raw.length > 0) {
          inlineBuffer.push(...collectInlineFromElement(wrapText(raw)));
        }
        continue;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      const elNode = node as Element;
      if (isParagraphElement(elNode)) {
        flushInlines();
        const inline = collectInlineFromElement(elNode);
        if (inline.length > 0) {
          itemChildren.push({ type: 'paragraph', children: inline });
        } else {
          itemChildren.push(emptyParagraph());
        }
        continue;
      }
      if (isListElement(elNode)) {
        // Nested list - parse recursively
        flushInlines();
        const nestedList = parseListElement(elNode);
        if (nestedList) itemChildren.push(nestedList);
        continue;
      }
      inlineBuffer.push(...collectInlineFromElement(elNode));
    }
    flushInlines();
    
    items.push({ type: 'list-item', children: itemChildren });
  }
  
  return { type: 'list', ordered, items };
}

/**
 * Parse block-level HTML (produced by blockChildrenToHtml) back into AST.
 * Always returns a well-formed list: paragraphs are preserved; stray inline
 * nodes are wrapped into paragraphs.
 */
export function htmlToBlockChildren(html: string): BlockChildNode[] {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild ?? doc.body;
  const children: BlockChildNode[] = [];

  const pushInline = (nodes: InlineNode[]): void => {
    if (nodes.length === 0) return;
    children.push({ type: 'paragraph', children: nodes });
  };

  const visit = (container: Element): void => {
    let buffer: InlineNode[] = [];
    const flush = (): void => {
      if (buffer.length > 0) {
        pushInline(buffer);
        buffer = [];
      }
    };
    for (const node of Array.from(container.childNodes)) {
      if (node.nodeType === Node.TEXT_NODE) {
        const raw = normalizeTextRun(node.textContent ?? '');
        if (raw.length > 0) {
          buffer.push(...collectInlineFromElement(wrapText(raw)));
        }
        continue;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      const el = node as Element;
      if (isParagraphElement(el)) {
        flush();
        const inline = collectInlineFromElement(el);
        if (inline.length > 0) {
          children.push({ type: 'paragraph', children: inline });
        } else {
          children.push(emptyParagraph());
        }
        continue;
      }
      if (isListElement(el)) {
        flush();
        const list = parseListElement(el);
        if (list) children.push(list);
        continue;
      }
      buffer.push(...collectInlineFromElement(el));
    }
    flush();
  };

  visit(root);
  // Strip leading empty paragraphs — they create unwanted vertical space at the top of the block
  // (the browser can generate them during editing, paste, or conversion)
  let firstNonEmpty = 0;
  while (firstNonEmpty < children.length) {
    const child = children[firstNonEmpty];
    if (child.type === 'paragraph' && child.children.length === 0) {
      firstNonEmpty++;
    } else {
      break;
    }
  }
  if (firstNonEmpty > 0) {
    return children.slice(firstNonEmpty);
  }
  return children;
}

function wrapText(text: string): Element {
  const doc = new DOMParser().parseFromString(`<p>${escapeHtml(text)}</p>`, 'text/html');
  return doc.body.firstElementChild as Element;
}

export function emptyParagraph(): ParagraphNode {
  return { type: 'paragraph', children: [] };
}

/** Parse inline-only content (HEADING surface). */
export function htmlToInlineNodes(html: string): InlineNode[] {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild ?? doc.body;
  const nodes = collectInlineFromElement(root);
  // strip paragraph wrappers produced by the browser
  const flattened: InlineNode[] = [];
  for (const node of nodes) {
    if (node.type === 'text' || node.type === 'link' || node.type === 'inline-answer' || node.type === 'inline-highlight' || node.type === 'inline-icon') {
      flattened.push(node);
    }
  }
  return flattened;
}

/** Serialize an inline node back to HTML (renderer). */
export { inlineNodeToHtml };

/**
 * Extract all InlineAnswerNodes from a list of BlockChildNodes.
 * Used by content adapter to build the inputs[] array from AST.
 */
export function extractInlineAnswers(children: readonly BlockChildNode[]): InlineAnswerNode[] {
  const answers: InlineAnswerNode[] = [];
  const walkNodes = (nodes: readonly InlineNode[]) => {
    for (const node of nodes) {
      if (node.type === 'inline-answer') {
        answers.push(node);
      } else if (node.type === 'link') {
        walkNodes(node.children);
      } else if (node.type === 'inline-highlight') {
        walkNodes(node.children);
      }
      // inline-icon has no children — skip
    }
  };
  const walkBlockChildren = (children: readonly BlockChildNode[]) => {
    for (const child of children) {
      if (child.type === 'paragraph') {
        walkNodes(child.children);
      } else if (child.type === 'list') {
        for (const item of child.items) {
          walkBlockChildren(item.children);
        }
      } else if (child.type === 'link' || child.type === 'text' || child.type === 'inline-answer' || child.type === 'inline-highlight' || child.type === 'inline-icon') {
        walkNodes([child]);
      }
    }
  };
  walkBlockChildren(children);
  return answers;
}