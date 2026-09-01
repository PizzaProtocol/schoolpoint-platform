import type { InputQuestionContent } from '../../content-studio/questions/types/Question';
import { blockChildrenToHtml, htmlToBlockChildren } from '../../lesson-editor/model/textAstHtml';
import type { TaskEditorDocument, TaskNode, TaskInputDefinition } from './types';
import type { BlockChildNode, InlineNode } from '../../lesson-editor/model/types';
import { createAnswerDefinition } from './answerDefinitions';

/**
 * Extracts plain text from the first non-empty TEXT node on the canvas.
 *
 * This is the **single source of truth** for the question prompt.
 * The canvas content replaces the legacy `doc.questionText` field
 * for both validation and API request construction.
 */
export function extractPromptFromCanvas(nodes: readonly TaskNode[]): string {
  for (const node of nodes) {
    if (node.type === 'TEXT') {
      const parts: string[] = [];
      for (const child of node.data.children) {
        if (child.type === 'paragraph') {
          for (const inline of child.children) {
            if (inline.type === 'text') parts.push(inline.text);
          }
        } else if (child.type === 'text') {
          parts.push(child.text);
        }
      }
      const text = parts.join(' ').trim();
      if (text) return text;
    }
  }
  return '';
}

/**
 * Generate the next sequential answer ID for inline answers.
 * Scans both document.inputs[] and inline-answer nodes in TEXT ASTs.
 */
export function generateAnswerId(nodes: readonly TaskNode[] = [], inputs: readonly TaskInputDefinition[] = []): string {
  const used = new Set<string>();

  for (const inp of inputs) {
    used.add(inp.id);
  }

  for (const n of nodes) {
    if (n.type === 'TEXT') {
      const walk = (children: readonly BlockChildNode[]): void => {
        for (const child of children) {
          if (child.type === 'inline-answer') {
            used.add(child.id);
          } else if (child.type === 'paragraph') {
            walk(child.children);
          }
        }
      };
      walk(n.data.children);
    }
  }

  let max = 0;
  for (const id of used) {
    const match = id.match(/^answer_(\d+)$/);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > max) max = num;
    }
  }
  return `answer_${max + 1}`;
}

export function serializeDocumentToContent(doc: TaskEditorDocument): InputQuestionContent {
  const content: InputQuestionContent['content'] = [];

  // 1. Collect all active inline-answer IDs from TEXT nodes in the document.
  const activeAnswerIds = new Set<string>();
  for (const node of doc.nodes) {
    if (node.type === 'TEXT') {
      const walk = (children: readonly BlockChildNode[]): void => {
        for (const child of children) {
          if (child.type === 'inline-answer') {
            activeAnswerIds.add(child.id);
          } else if (child.type === 'paragraph') {
            walk(child.children);
          }
        }
      };
      walk(node.data.children);
    }
  }

  // 2. Synchronize inputs: keep only definitions that match active inline answers.
  const inputMap = new Map(doc.inputs.map((i) => [i.id, i]));
  const synchronizedInputs: TaskInputDefinition[] = Array.from(activeAnswerIds).map((id) => {
    const existing = inputMap.get(id);
    if (existing) {
      return existing;
    }
    // Fallback: if the definition is missing in the store, create a default one.
    return createAnswerDefinition(id, 'TEXT');
  });

  // Serialize inputs (canonical source of truth after synchronization).
  const inputs: InputQuestionContent['inputs'] = synchronizedInputs.map((inp) => ({
    id: inp.id,
    inputType: inp.inputType,
    correctAnswers: [...inp.correctAnswers],
    caseSensitive: inp.caseSensitive,
  }));

  // Process nodes in document order to preserve visual layout.
  for (const node of doc.nodes) {
    const pos = { x: Math.round(node.position.x), y: Math.round(node.position.y) };

    if (node.type === 'TEXT') {
      const html = blockChildrenToHtml(node.data.children, node.data.parentQuestionId);
      content.push({ type: 'TEXT', value: html, id: node.id, position: pos });
    } else if (node.type === 'MATH') {
      content.push({ type: 'MATH', value: node.data.value, id: node.id, position: pos });
    }
  }

  return { content, inputs };
}

/**
 * Merges multiple paragraphs containing inline-answer nodes into a single paragraph.
 * Prevents line breaks when a sentence with an inline answer is split across <p> tags.
 */
function sanitizeParagraphsWithInlineAnswers(children: BlockChildNode[]): BlockChildNode[] {
  if (!children || children.length === 0) return children;

  const hasInlineAnswer = children.some(
    (node) =>
      node.type === 'paragraph' &&
      node.children?.some((child) => child.type === 'inline-answer'),
  );

  if (!hasInlineAnswer) return children;

  const mergedInlineChildren: InlineNode[] = [];
  for (const node of children) {
    if (node.type === 'paragraph') {
      mergedInlineChildren.push(...node.children);
    } else {
      mergedInlineChildren.push(node as InlineNode);
    }
  }

  return [{ type: 'paragraph', children: mergedInlineChildren }];
}

export function deserializeContentToDocument(
  content: InputQuestionContent,
  questionMeta?: {
    questionId: string;
    versionId: string | null;
    expectedVersion: number;
    title: string;
    questionText: string;
    explanation: string;
  },
): TaskEditorDocument {
  if (!content || !content.content || !Array.isArray(content.content)) {
    return {
      questionId: questionMeta?.questionId ?? null,
      versionId: questionMeta?.versionId ?? null,
      expectedVersion: questionMeta?.expectedVersion ?? 0,
      title: questionMeta?.title ?? '',
      questionText: questionMeta?.questionText ?? '',
      explanation: questionMeta?.explanation ?? '',
      nodes: [],
      inputs: content?.inputs ?? [],
    };
  }

  // Strict 1-to-1 mapping: each block restores its unique coordinates
  const nodes: TaskNode[] = content.content.map((el) => {
    if (el.type === 'TEXT') {
      const parsedChildren = htmlToBlockChildren(el.value || '');

      // Extract parentQuestionId from data-parent-question-id attribute in HTML
      const parser = new DOMParser();
      const doc = parser.parseFromString(el.value || '', 'text/html');
      const pEl = doc.querySelector('p[data-parent-question-id]');
      const extractedParentId = pEl ? pEl.getAttribute('data-parent-question-id') : undefined;

      return {
        id: el.id,
        type: 'TEXT',
        position: el.position || { x: 250, y: 200 },
        data: {
          children: sanitizeParagraphsWithInlineAnswers(parsedChildren),
          parentQuestionId: extractedParentId || undefined,
        },
      } as TaskNode;
    }

    if (el.type === 'MATH') {
      return {
        id: el.id,
        type: 'MATH',
        position: el.position || { x: 250, y: 200 },
        data: {
          value: el.value || '',
        },
      } as TaskNode;
    }

    return el as TaskNode;
  });

  return {
    questionId: questionMeta?.questionId ?? null,
    versionId: questionMeta?.versionId ?? null,
    expectedVersion: questionMeta?.expectedVersion ?? 0,
    title: questionMeta?.title ?? '',
    questionText: questionMeta?.questionText ?? '',
    explanation: questionMeta?.explanation ?? '',
    nodes,
    inputs: content.inputs || [],
  };
}
