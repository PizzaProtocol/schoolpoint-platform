import type { InlineNode, InlineTextNode, TextMark } from './types';
import { normalizeMarks } from './textMarks';

/**
 * Text AST construction + plain-text helpers. Mark normalization lives in
 * `model/textMarks.ts` (single canonical implementation); this module only
 * consumes it.
 */

/** Create a text node; empty text yields a text node with empty string (kept for cursor stability). */
export function makeText(text: string, marks?: readonly TextMark[]): InlineTextNode {
  return {
    type: 'text',
    text,
    marks: marks && marks.length > 0 ? normalizeMarks(marks) : undefined,
  };
}

export function isEmptyInlineText(node: InlineTextNode): boolean {
  return node.text.length === 0;
}

/** Plain text of a list of inline nodes (used for empty-heading markers & meaningful checks). */
export function inlineNodesToPlainText(nodes: readonly InlineNode[]): string {
  let out = '';
  for (const node of nodes) {
    if (node.type === 'text') out += node.text;
    else out += node.children.map((c) => c.text).join('');
  }
  return out;
}

export function inlineNodesHaveContent(nodes: readonly InlineNode[]): boolean {
  return inlineNodesToPlainText(nodes).trim().length > 0;
}