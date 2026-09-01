import { useCallback } from 'react';
import { useReactFlow } from '@xyflow/react';
import type { AddBlockTool } from '../../../shared/editor/toolbar/blockToolTypes';
import { useTaskEditorStore } from '../model/editorStore';
import { createTextNode, createMathNode } from '../model/types';
import { generateAnswerId } from '../model/contentAdapter';
import { createAnswerDefinition } from '../model/answerDefinitions';
import { triggerInlineAnswerInsertion } from '../model/inlineAnswerInsertion';
import { addBlockToolToTaskType } from '../components/addBlockToolToTaskAdapter';
import type { TaskNode } from '../model/types';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const MATH_WIDTH = 560;
const MATH_HEIGHT = 120;
const INPUT_HEIGHT = 80;
const INPUT_OFFSET_Y = 80;
const NODE_PADDING = 16;
const STEP_Y = 120;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function boxesOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function findFreePosition(
  viewportCenter: { x: number; y: number },
  nodes: readonly TaskNode[],
): { x: number; y: number } {
  const candidate = {
    x: viewportCenter.x - MATH_WIDTH / 2,
    y: viewportCenter.y,
  };

  const newBox = {
    x: candidate.x - NODE_PADDING,
    y: candidate.y - NODE_PADDING,
    w: MATH_WIDTH + NODE_PADDING * 2,
    h: MATH_HEIGHT + INPUT_OFFSET_Y + INPUT_HEIGHT + NODE_PADDING * 2,
  };

  const existingBoxes = nodes.map((n) => {
    const h = n.type === 'MATH' ? MATH_HEIGHT : 60;
    const w = MATH_WIDTH;
    return {
      x: n.position.x - NODE_PADDING,
      y: n.position.y - NODE_PADDING,
      w: w + NODE_PADDING * 2,
      h: h + NODE_PADDING * 2,
    };
  });

  let pos = { x: candidate.x, y: candidate.y };
  let box = { ...newBox };
  const MAX_STEPS = 10;

  for (let step = 0; step <= MAX_STEPS; step++) {
    const hasCollision = existingBoxes.some((eb) => boxesOverlap(box, eb));
    if (!hasCollision) return pos;
    pos = { x: pos.x, y: pos.y + STEP_Y };
    box = { ...box, y: box.y + STEP_Y };
  }

  return pos;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * Centralized block-creation command for the task editor.
 *
 * Given an `AddBlockTool` from the shared toolbar, creates the appropriate
 * node(s) in the task editor's React Flow canvas.
 */
export function useAddBlockCommand() {
  const reactFlow = useReactFlow();
  const insertNode = useTaskEditorStore((s) => s.insertNode);
  const selectNode = useTaskEditorStore((s) => s.selectNode);
  const selectAnswer = useTaskEditorStore((s) => s.selectAnswer);
  const focusNode = useTaskEditorStore((s) => s.focusNode);
  const addInputDefinition = useTaskEditorStore((s) => s.addInputDefinition);
  const nodes = useTaskEditorStore((s) => s.document.nodes);

  const getViewportCenter = useCallback(() => {
    try {
      const canvasContainer = document.querySelector('.react-flow') as HTMLElement | null;
      if (canvasContainer) {
        const rect = canvasContainer.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const centerX = rect.left + rect.width / 2;
          const centerY = rect.top + rect.height / 2;
          const flowPos = reactFlow.screenToFlowPosition({ x: centerX, y: centerY });
          if (Number.isFinite(flowPos.x) && Number.isFinite(flowPos.y)) {
            return flowPos;
          }
        }
      }
    } catch {
      // fallback below
    }
    return { x: 250, y: 200 };
  }, [reactFlow]);

  const addBlock = useCallback(
    (tool: AddBlockTool): void => {
      const type = addBlockToolToTaskType(tool);
      if (type == null) return;

      const center = getViewportCenter();

      if (type === 'TEXT') {
        const id = `text_${Date.now()}`;
        const textNode = createTextNode(id, center, [
          {
            type: 'paragraph',
            children: [{ type: 'text', text: '' }],
          },
        ]);
        insertNode(textNode);
        setTimeout(() => {
          selectNode(id);
          focusNode(id);
        }, 50);
        return;
      }

      if (type === 'NEW_QUESTION') {
        const pos = findFreePosition(center, nodes);
        const mathId = `math_${Date.now()}`;
        const textId = `text_${Date.now()}`;
        const answerId = generateAnswerId(nodes);

        const paragraph: import('../../lesson-editor/model/types').ParagraphNode = {
          type: 'paragraph',
          children: [
            { type: 'text', text: '' },
            { type: 'inline-answer', id: answerId, answerType: 'NUMBER' },
          ],
        };

        const textNode = createTextNode(textId, { x: pos.x, y: pos.y + INPUT_OFFSET_Y }, [paragraph]);
        textNode.data.parentQuestionId = mathId;

        insertNode(createMathNode(mathId, pos));
        insertNode(textNode);
        addInputDefinition(createAnswerDefinition(answerId, 'NUMBER'));
        selectNode(mathId);
        focusNode(mathId);
        selectAnswer(answerId);
        return;
      }

      // ANSWER_INPUT
      const inserted = triggerInlineAnswerInsertion();
      if (!inserted) {
        const textId = `text_${Date.now()}`;
        const answerId = generateAnswerId(nodes);
        const paragraph: import('../../lesson-editor/model/types').ParagraphNode = {
          type: 'paragraph',
          children: [
            { type: 'text', text: '' },
            { type: 'inline-answer', id: answerId, answerType: 'TEXT' },
          ],
        };
        const textNode = createTextNode(textId, center, [paragraph]);
        insertNode(textNode);
        addInputDefinition(createAnswerDefinition(answerId, 'TEXT'));
        selectNode(textId);
        focusNode(textId);
        selectAnswer(answerId);
      }
    },
    [getViewportCenter, insertNode, selectNode, selectAnswer, focusNode, addInputDefinition, nodes],
  );

  return addBlock;
}
