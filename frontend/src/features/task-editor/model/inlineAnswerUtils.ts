import type { InputType } from '../../content-studio/questions/types/Question';
import type { BlockChildNode, InlineNode } from '../../lesson-editor/model/types';
import { generateInlineAnswerId } from '../../lesson-editor/model/textAst';
import { extractInlineAnswers } from '../../lesson-editor/model/textAstHtml';

/**
 * Find the inline-answer span ancestor (or self) of a DOM node.
 * Returns the span Element if found, null otherwise.
 */
export function findInlineAnswerSpan(target: Node | null): Element | null {
  let el: Element | null =
    target != null && target.nodeType === Node.ELEMENT_NODE ? (target as Element) : null;
  if (el != null && el.tagName.toLowerCase() === 'span' && el.getAttribute('class')?.includes('inline-answer')) {
    return el;
  }
  el = el?.parentElement ?? null;
  while (el != null) {
    if (el.tagName.toLowerCase() === 'span' && el.getAttribute('class')?.includes('inline-answer')) {
      return el;
    }
    el = el.parentElement;
  }
  return null;
}

/**
 * Extract the data-answer-id from an inline-answer span.
 */
export function getInlineAnswerId(span: Element): string | null {
  return span.getAttribute('data-answer-id');
}

/**
 * Build the HTML for an inline answer placeholder span.
 */
export function buildInlineAnswerHtml(id: string, answerType: InputType = 'TEXT'): string {
  return `<span class="inline-answer" data-answer-id="${id}" data-answer-type="${answerType}" contenteditable="false">&nbsp;</span>`;
}

/**
 * Collect all inline answer IDs from the current AST children of a TEXT node.
 */
export function collectInlineAnswerIds(children: BlockChildNode[]): string[] {
  return extractInlineAnswers(children).map((a) => a.id);
}

/**
 * Generate the next inline answer ID by scanning all TEXT nodes in the document.
 */
export function nextInlineAnswerId(nodes: readonly { type: string; data?: { children?: BlockChildNode[] } }[]): string {
  const allInlines: InlineNode[] = [];
  for (const node of nodes) {
    if (node.type === 'TEXT' && node.data?.children) {
      for (const child of node.data.children) {
        if (child.type === 'paragraph') {
          allInlines.push(...child.children);
        } else {
          allInlines.push(child as InlineNode);
        }
      }
    }
  }
  return generateInlineAnswerId(allInlines);
}
