import type { InlineAnswerNode, InlineHighlightNode, InlineIconNode, InlineNode, InlineTextNode, InputType, TextMark } from './types';
import { normalizeMarks } from './textMarks';
import type { CalloutVariant } from './calloutRegistry';
import type { InlineIconDefinition } from './inlineIconRegistry';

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

/** Create an inline answer node. */
export function makeInlineAnswer(
  id: string,
  answerType: InputType = 'TEXT',
): InlineAnswerNode {
  return {
    type: 'inline-answer',
    id,
    answerType,
  };
}

/** Create an inline highlight node. */
export function makeInlineHighlight(
  id: string,
  variant: CalloutVariant,
  children: InlineNode[] = [],
): InlineHighlightNode {
  return {
    type: 'inline-highlight',
    id,
    variant,
    children,
  };
}

/** Create an inline icon node. */
export function makeInlineIcon(
  id: string,
  iconId: InlineIconDefinition['id'],
): InlineIconNode {
  return {
    type: 'inline-icon',
    id,
    iconId,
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
    else if (node.type === 'link') out += node.children.map((c) => c.text).join('');
    else if (node.type === 'inline-answer') out += '________';
    else if (node.type === 'inline-highlight') out += node.children.map((c) => (c.type === 'text' ? c.text : '')).join('');
    else if (node.type === 'inline-icon') out += '⬜';
  }
  return out;
}

/**
 * Generate the next sequential inline answer ID.
 * Scans existing nodes for 'inline-answer' type and finds the max N.
 */
export function generateInlineAnswerId(nodes: readonly InlineNode[]): string {
  let max = 0;
  const walk = (items: readonly InlineNode[]) => {
    for (const n of items) {
      if (n.type === 'inline-answer') {
        const match = n.id.match(/^answer_(\d+)$/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (num > max) max = num;
        }
      }
    }
  };
  walk(nodes);
  return `answer_${max + 1}`;
}

/**
 * Generate the next sequential inline highlight ID.
 * Scans existing nodes for 'inline-highlight' type and finds the max N.
 */
export function generateInlineHighlightId(nodes: readonly InlineNode[]): string {
  let max = 0;
  const walk = (items: readonly InlineNode[]) => {
    for (const n of items) {
      if (n.type === 'inline-highlight') {
        const match = n.id.match(/^highlight_(\d+)$/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (num > max) max = num;
        }
      }
    }
  };
  walk(nodes);
  return `highlight_${max + 1}`;
}

export function inlineNodesHaveContent(nodes: readonly InlineNode[]): boolean {
  return inlineNodesToPlainText(nodes).trim().length > 0;
}