import { describe, it, expect } from 'vitest';
import { taskNodesToCanvasNodes } from '../model/canvasAdapter';

import type { TaskNode } from '../model/types';

function mathNode(id: string, x: number, y: number, value = '10+x=15'): TaskNode {
  return { id, type: 'MATH', position: { x, y }, data: { value } };
}

function textNode(id: string, x: number, y: number, text = 'Hello', parentQuestionId?: string): TaskNode {
  return {
    id,
    type: 'TEXT',
    position: { x, y },
    data: {
      children: [{ type: 'paragraph', children: [{ type: 'text', text }] }],
      parentQuestionId,
    },
  };
}

describe('canvasAdapter – grouping', () => {
  it('groups MATH + TEXT with parentQuestionId into a single question node', () => {
    const mathId = 'math_1';
    const nodes: TaskNode[] = [
      mathNode(mathId, 500, 300),
      textNode('text_1', 500, 380, 'Solve this', mathId),
    ];
    const result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result).toHaveLength(1);
    expect(result[0].type).toBe('question');
    expect(result[0].data.kind).toBe('question');
    expect(result[0].data.contentNodes ?? []).toHaveLength(2);
    expect((result[0].data.contentNodes ?? []).find((n) => n.id === mathId)).toBeDefined();
    expect((result[0].data.contentNodes ?? []).find((n) => n.id === 'text_1')).toBeDefined();
  });

  it('does not group MATH + TEXT when TEXT lacks parentQuestionId', () => {
    const nodes: TaskNode[] = [
      mathNode('math_1', 500, 300),
      textNode('text_1', 500, 380, 'Nearby text'),
    ];
    const result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result).toHaveLength(2);
    expect(result[0].type).toBe('question');
    expect(result[1].type).toBe('text');
  });

  it('renders standalone TEXT as a text node', () => {
    const nodes: TaskNode[] = [textNode('text_1', 100, 100)];
    const result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result).toHaveLength(1);
    expect(result[0].type).toBe('text');
    expect(result[0].data.kind).toBe('text');
  });

  it('renders standalone MATH (no TEXT children) as a question node', () => {
    const nodes: TaskNode[] = [mathNode('math_1', 500, 300)];
    const result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result).toHaveLength(1);
    expect(result[0].type).toBe('question');
    expect(result[0].data.contentNodes).toHaveLength(1);
  });

  it('TEXT with parentQuestionId + another TEXT without parentQuestionId creates two groups', () => {
    const mathId = 'math_1';
    const nodes: TaskNode[] = [
      mathNode(mathId, 500, 300),
      textNode('text_child', 500, 340, 'Part of question', mathId),
      textNode('text_standalone', 500, 500, 'Independent'),
    ];
    const result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result).toHaveLength(2);
    const questionNode = result.find((n) => n.type === 'question');
    expect(questionNode).toBeDefined();
    expect(questionNode!.data.contentNodes ?? []).toHaveLength(2);
    const textNodeResult = result.find((n) => n.type === 'text');
    expect(textNodeResult).toBeDefined();
    expect(textNodeResult!.id).toBe('text_standalone');
  });

  it('preserves relative positions: group position matches MATH node', () => {
    const mathId = 'math_1';
    const nodes: TaskNode[] = [
      mathNode(mathId, 500, 300),
      textNode('text_1', 500, 380, 'Solve', mathId),
    ];
    const result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result[0].position).toEqual({ x: 500, y: 300 });
  });
});

describe('canvasAdapter – selection', () => {
  it('marks group as selected when any child is selected', () => {
    const mathId = 'math_1';
    const nodes: TaskNode[] = [
      mathNode(mathId, 500, 300),
      textNode('text_1', 500, 380, 'Solve', mathId),
    ];
    const result = taskNodesToCanvasNodes(nodes, ['text_1'], null);
    expect(result[0].selected).toBe(true);
  });

  it('marks group as not selected when no child is selected', () => {
    const mathId = 'math_1';
    const nodes: TaskNode[] = [
      mathNode(mathId, 500, 300),
      textNode('text_1', 500, 380, 'Solve', mathId),
    ];
    const result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result[0].selected).toBe(false);
  });
});

describe('canvasAdapter – draggable', () => {
  it('group is draggable when no content is focused', () => {
    const mathId = 'math_1';
    const nodes: TaskNode[] = [
      mathNode(mathId, 500, 300),
      textNode('text_1', 500, 380, 'Solve', mathId),
    ];
    const result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result[0].draggable).toBe(true);
  });

  it('group is not draggable when content is focused', () => {
    const mathId = 'math_1';
    const nodes: TaskNode[] = [
      mathNode(mathId, 500, 300),
      textNode('text_1', 500, 380, 'Solve', mathId),
    ];
    const result = taskNodesToCanvasNodes(nodes, [], 'math_1');
    expect(result[0].draggable).toBe(false);
  });
});

describe('canvasAdapter – immutability', () => {
  it('TEXT node: position is a new object, not the TaskNode reference', () => {
    const nodes: TaskNode[] = [textNode('text_1', 100, 200)];
    const result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result[0].position).toEqual({ x: 100, y: 200 });
    expect(result[0].position).not.toBe(nodes[0].position);
  });

  it('MATH+TEXT group: position is a new object', () => {
    const mathId = 'math_1';
    const nodes: TaskNode[] = [
      mathNode(mathId, 500, 300),
      textNode('text_1', 500, 380, 'Solve', mathId),
    ];
    const result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result[0].position).toEqual({ x: 500, y: 300 });
    expect(result[0].position).not.toBe(nodes[0].position);
  });

  it('mutating result does not change TaskNode', () => {
    const nodes: TaskNode[] = [textNode('text_1', 100, 200)];
    const result = taskNodesToCanvasNodes(nodes, [], null);
    (result[0].position as { x: number; y: number }).x = 999;
    expect(nodes[0].position).toEqual({ x: 100, y: 200 });
  });

  it('mutating TaskNode does not change result', () => {
    const nodes: TaskNode[] = [textNode('text_1', 100, 200)];
    const result = taskNodesToCanvasNodes(nodes, [], null);
    nodes[0].position.x = 999;
    expect(result[0].position).toEqual({ x: 100, y: 200 });
  });

  it('reuse path (TEXT): position change creates new node, prev not mutated', () => {
    const nodes: TaskNode[] = [textNode('text_1', 100, 200)];
    const first = taskNodesToCanvasNodes(nodes, [], null);
    const nodes2: TaskNode[] = [textNode('text_1', 150, 250)];
    const second = taskNodesToCanvasNodes(nodes2, [], null, first);
    expect(second[0]).not.toBe(first[0]);
    expect(second[0].position).toEqual({ x: 150, y: 250 });
    expect(first[0].position).toEqual({ x: 100, y: 200 });
  });

  it('reuse path (TEXT): same position reuses prev node', () => {
    const nodes: TaskNode[] = [textNode('text_1', 100, 200)];
    const first = taskNodesToCanvasNodes(nodes, [], null);
    const second = taskNodesToCanvasNodes(nodes, [], null, first);
    expect(second[0]).toBe(first[0]);
  });

  it('reuse path (question group): data change creates new node, prev not mutated', () => {
    const mathId = 'math_1';
    const nodes: TaskNode[] = [
      mathNode(mathId, 500, 300),
      textNode('text_1', 500, 380, 'Solve', mathId),
    ];
    const first = taskNodesToCanvasNodes(nodes, [], null);
    const prevData = first[0].data;
    const nodes2: TaskNode[] = [
      mathNode(mathId, 500, 300),
      textNode('text_1', 500, 480, 'Updated', mathId),
    ];
    const second = taskNodesToCanvasNodes(nodes2, [], null, first);
    expect(second[0]).not.toBe(first[0]);
    expect(second[0].data).not.toBe(prevData);
    expect(prevData.contentNodes).toHaveLength(2);
  });

  it('reuse path (question group): position change creates new node', () => {
    const mathId = 'math_1';
    const nodes: TaskNode[] = [
      mathNode(mathId, 500, 300),
      textNode('text_1', 500, 380, 'Solve', mathId),
    ];
    const first = taskNodesToCanvasNodes(nodes, [], null);
    const nodes2: TaskNode[] = [
      mathNode(mathId, 500, 500),
      textNode('text_1', 500, 580, 'Solve', mathId),
    ];
    const second = taskNodesToCanvasNodes(nodes2, [], null, first);
    expect(second[0]).not.toBe(first[0]);
    expect(second[0].position).toEqual({ x: 500, y: 500 });
    expect(first[0].position).toEqual({ x: 500, y: 300 });
  });

  it('reuse path (question group): no change reuses prev node', () => {
    const mathId = 'math_1';
    const nodes: TaskNode[] = [
      mathNode(mathId, 500, 300),
      textNode('text_1', 500, 380, 'Solve', mathId),
    ];
    const first = taskNodesToCanvasNodes(nodes, [], null);
    const second = taskNodesToCanvasNodes(nodes, [], null, first);
    expect(second[0]).toBe(first[0]);
  });

  it('mutating result data does not affect TaskNode', () => {
    const mathId = 'math_1';
    const nodes: TaskNode[] = [
      mathNode(mathId, 500, 300),
      textNode('text_1', 500, 380, 'Solve', mathId),
    ];
    const result = taskNodesToCanvasNodes(nodes, [], null);
    const data = result[0].data as import('../model/canvasAdapter').TaskCanvasNodeData;
    data.contentNodes = [];
    expect(nodes.length).toBe(2);
  });
});

describe('canvasAdapter – question-group drag regression', () => {
  it('group preserves relative positions after drag (same delta to all children)', () => {
    const mathId = 'math_1';
    const dragged: TaskNode[] = [
      mathNode(mathId, 550, 330),
      textNode('text_1', 550, 410, 'Solve', mathId),
    ];
    const result = taskNodesToCanvasNodes(dragged, [], null);
    expect(result).toHaveLength(1);
    expect(result[0].type).toBe('question');
    expect(result[0].position).toEqual({ x: 550, y: 330 });
    const data = result[0].data;
    const textChild = (data.contentNodes ?? []).find((n) => n.id === 'text_1');
    expect(textChild?.position).toEqual({ x: 550, y: 410 });
    const mathChild = (data.contentNodes ?? []).find((n) => n.id === mathId);
    expect(mathChild?.position).toEqual({ x: 550, y: 330 });
    expect(textChild!.position.y - mathChild!.position.y).toBe(80);
  });

  it('repeated drags do not accumulate error', () => {
    const mathId = 'math_1';
    let nodes: TaskNode[] = [
      mathNode(mathId, 500, 300),
      textNode('text_1', 500, 380, 'Solve', mathId),
    ];
    nodes = nodes.map((n) => ({
      ...n,
      position: { x: n.position.x + 50, y: n.position.y + 30 },
    }));
    let result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result[0].position).toEqual({ x: 550, y: 330 });
    const mathChild1 = (result[0].data.contentNodes ?? []).find((n) => n.id === mathId);
    const textChild1 = (result[0].data.contentNodes ?? []).find((n) => n.id === 'text_1');
    expect(textChild1!.position.y - mathChild1!.position.y).toBe(80);

    nodes = nodes.map((n) => ({
      ...n,
      position: { x: n.position.x + 40, y: n.position.y - 10 },
    }));
    result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result[0].position).toEqual({ x: 590, y: 320 });
    const mathChild2 = (result[0].data.contentNodes ?? []).find((n) => n.id === mathId);
    const textChild2 = (result[0].data.contentNodes ?? []).find((n) => n.id === 'text_1');
    expect(textChild2!.position.y - mathChild2!.position.y).toBe(80);
  });

  it('dragged group remains a single question node (does not split)', () => {
    const mathId = 'math_1';
    let nodes: TaskNode[] = [
      mathNode(mathId, 500, 300),
      textNode('text_1', 500, 380, 'Solve', mathId),
    ];
    for (let i = 0; i < 5; i++) {
      nodes = nodes.map((n) => ({
        ...n,
        position: { x: n.position.x + 10, y: n.position.y + 5 },
      }));
    }
    const result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result).toHaveLength(1);
    expect(result[0].type).toBe('question');
    expect(result[0].data.contentNodes).toHaveLength(2);
  });

  it('TEXT + MATH group preserves all children positions after drag', () => {
    const mathId = 'math_1';
    let nodes: TaskNode[] = [
      textNode('text_1', 500, 280, 'Solve this', mathId),
      mathNode(mathId, 500, 300),
    ];
    nodes = nodes.map((n) => ({
      ...n,
      position: { x: n.position.x + 100, y: n.position.y + 50 },
    }));
    const result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result).toHaveLength(1);
    expect(result[0].type).toBe('question');
    expect(result[0].data.contentNodes).toHaveLength(2);
    expect(result[0].position).toEqual({ x: 600, y: 350 });
    const data = result[0].data;
    const textChild = (data.contentNodes ?? []).find((n) => n.id === 'text_1');
    expect(textChild?.position).toEqual({ x: 600, y: 330 });
    const mathChild = (data.contentNodes ?? []).find((n) => n.id === mathId);
    expect(mathChild?.position).toEqual({ x: 600, y: 350 });
  });

  it('two separate groups remain separate after independent drags', () => {
    const mathId1 = 'math_1';
    const mathId2 = 'math_2';
    let nodes: TaskNode[] = [
      mathNode(mathId1, 500, 300),
      textNode('text_1', 500, 380, 'Q1', mathId1),
      mathNode(mathId2, 500, 600),
      textNode('text_2', 500, 680, 'Q2', mathId2),
    ];
    nodes = nodes.map((n) => {
      if (n.id === mathId1 || n.id === 'text_1') {
        return { ...n, position: { x: n.position.x + 50, y: n.position.y + 30 } };
      }
      return n;
    });
    const result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result).toHaveLength(2);
    const g1 = result.find((n) => (n.data.contentNodes ?? []).some((c) => c.id === mathId1));
    const g2 = result.find((n) => (n.data.contentNodes ?? []).some((c) => c.id === mathId2));
    expect(g1!.position).toEqual({ x: 550, y: 330 });
    expect(g2!.position).toEqual({ x: 500, y: 600 });
  });
});

describe('canvasAdapter – reuse path (regression)', () => {
  it('standalone TEXT preserves position on rerender via previousNodes reuse', () => {
    const nodes: TaskNode[] = [textNode('text_1', 100, 100)];

    const first = taskNodesToCanvasNodes(nodes, [], null);
    expect(first).toHaveLength(1);
    expect(first[0].position).toEqual({ x: 100, y: 100 });

    const second = taskNodesToCanvasNodes(nodes, ['text_1'], null, first);
    expect(second).toHaveLength(1);
    expect(second[0].position).toEqual({ x: 100, y: 100 });
  });

  it('standalone TEXT uses textNode.position', () => {
    const nodes: TaskNode[] = [textNode('text_1', 100, 200)];

    const first = taskNodesToCanvasNodes(nodes, [], null);
    expect(first[0].position).toEqual({ x: 100, y: 200 });

    const second = taskNodesToCanvasNodes(nodes, ['text_1'], null, first);
    expect(second[0].position).toEqual({ x: 100, y: 200 });
  });

  it('standalone TEXT survives focus change triggering reuse', () => {
    const nodes: TaskNode[] = [textNode('text_1', 100, 100)];

    const first = taskNodesToCanvasNodes(nodes, [], null);
    expect(first[0].position).toEqual({ x: 100, y: 100 });

    const second = taskNodesToCanvasNodes(nodes, [], 'text_1', first);
    expect(second[0].position).toEqual({ x: 100, y: 100 });
    expect(second[0].draggable).toBe(false);
  });

  it('standalone TEXT survives React Query refetch (no state change)', () => {
    const nodes: TaskNode[] = [textNode('text_1', 100, 100)];

    const first = taskNodesToCanvasNodes(nodes, [], null);
    expect(first[0].position).toEqual({ x: 100, y: 100 });

    const second = taskNodesToCanvasNodes(nodes, [], null, first);
    expect(second[0]).toBe(first[0]);
    expect(second[0].position).toEqual({ x: 100, y: 100 });
  });
});

describe('canvasAdapter – question group drag regression (parentQuestionId)', () => {
  it('TEXT stays in same group after drag (position update simulates real drag)', () => {
    const mathId = 'math_1';
    let nodes: TaskNode[] = [
      mathNode(mathId, 500, 300),
      textNode('text_1', 500, 380, 'Solve', mathId),
    ];

    const first = taskNodesToCanvasNodes(nodes, [], null);
    expect(first).toHaveLength(1);
    expect(first[0].type).toBe('question');
    expect((first[0].data.contentNodes ?? []).find((n) => n.id === 'text_1')).toBeDefined();

    nodes = nodes.map((n) => ({
      ...n,
      position: { x: n.position.x, y: n.position.y + 200 },
    }));

    const second = taskNodesToCanvasNodes(nodes, [], null, first);
    expect(second).toHaveLength(1);
    expect(second[0].type).toBe('question');
    expect(second[0].data.contentNodes).toHaveLength(2);
    expect((second[0].data.contentNodes ?? []).find((n) => n.id === mathId)).toBeDefined();
    expect((second[0].data.contentNodes ?? []).find((n) => n.id === 'text_1')).toBeDefined();
  });

  it('multiple drags do not cause TEXT to split from group', () => {
    const mathId = 'math_1';
    let nodes: TaskNode[] = [
      mathNode(mathId, 500, 300),
      textNode('text_1', 500, 380, 'Solve', mathId),
    ];

    let prev = taskNodesToCanvasNodes(nodes, [], null);

    for (let frame = 0; frame < 20; frame++) {
      nodes = nodes.map((n) => ({
        ...n,
        position: { x: n.position.x, y: n.position.y + 10 },
      }));
      prev = taskNodesToCanvasNodes(nodes, [], null, prev);
    }

    expect(prev).toHaveLength(1);
    expect(prev[0].type).toBe('question');
    expect(prev[0].data.contentNodes).toHaveLength(2);
  });

  it('question group children keep same relative offset after drag', () => {
    const mathId = 'math_1';
    let nodes: TaskNode[] = [
      mathNode(mathId, 500, 300),
      textNode('text_1', 500, 380, 'Solve', mathId),
    ];

    const first = taskNodesToCanvasNodes(nodes, [], null);
    const groupPos = first[0].position;
    const textChild = (first[0].data.contentNodes ?? []).find((n) => n.id === 'text_1')!;
    const textOffset = {
      x: textChild.position.x - groupPos.x,
      y: textChild.position.y - groupPos.y,
    };

    nodes = nodes.map((n) => ({
      ...n,
      position: { x: n.position.x, y: n.position.y + 100 },
    }));

    const second = taskNodesToCanvasNodes(nodes, [], null, first);
    const newGroupPos = second[0].position;
    const newText = (second[0].data.contentNodes ?? []).find((n) => n.id === 'text_1')!;

    expect(newText.position.x - newGroupPos.x).toBe(textOffset.x);
    expect(newText.position.y - newGroupPos.y).toBe(textOffset.y);
  });
});

describe('canvasAdapter – dual question grouping', () => {
  it('two MATH nodes with各自的 TEXT children create two separate groups', () => {
    const mathId1 = 'math_1';
    const mathId2 = 'math_2';
    const nodes: TaskNode[] = [
      mathNode(mathId1, 500, 300),
      textNode('text_1', 500, 380, 'Q1', mathId1),
      mathNode(mathId2, 500, 600),
      textNode('text_2', 500, 680, 'Q2', mathId2),
    ];
    const result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result).toHaveLength(2);
    expect(result[0].type).toBe('question');
    expect(result[1].type).toBe('question');
    expect(result[0].data.contentNodes).toHaveLength(2);
    expect(result[1].data.contentNodes).toHaveLength(2);
  });

  it('two MATH+TEXT at same Y keep each TEXT with its referenced MATH', () => {
    const mathId1 = 'math_1';
    const mathId2 = 'math_2';
    const nodes: TaskNode[] = [
      mathNode(mathId1, 400, 300),
      textNode('text_1', 400, 380, 'Q1', mathId1),
      mathNode(mathId2, 600, 300),
      textNode('text_2', 600, 380, 'Q2', mathId2),
    ];
    const result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result).toHaveLength(2);
    const g1 = result.find((n) => (n.data.contentNodes ?? []).some((c) => c.id === mathId1));
    const g2 = result.find((n) => (n.data.contentNodes ?? []).some((c) => c.id === mathId2));
    expect(g1).toBeDefined();
    expect(g2).toBeDefined();
    expect(g1!.type).toBe('question');
    expect(g2!.type).toBe('question');
  });

  it('questions can be close together without merging', () => {
    const mathId1 = 'math_1';
    const mathId2 = 'math_2';
    const nodes: TaskNode[] = [
      mathNode(mathId1, 500, 300),
      textNode('text_1', 500, 340, 'Q1', mathId1),
      mathNode(mathId2, 500, 400),
      textNode('text_2', 500, 440, 'Q2', mathId2),
    ];
    const result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result).toHaveLength(2);
  });

  it('drag of one question does not affect other question group', () => {
    const mathId1 = 'math_1';
    const mathId2 = 'math_2';
    let nodes: TaskNode[] = [
      mathNode(mathId1, 500, 300),
      textNode('text_1', 500, 380, 'Q1', mathId1),
      mathNode(mathId2, 500, 600),
      textNode('text_2', 500, 680, 'Q2', mathId2),
    ];
    nodes = nodes.map((n) => {
      if (n.id === mathId1 || n.id === 'text_1') {
        return { ...n, position: { x: n.position.x, y: n.position.y + 500 } };
      }
      return n;
    });
    const result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result).toHaveLength(2);
  });

  it('multi-drag of two questions preserves two separate groups', () => {
    const mathId1 = 'math_1';
    const mathId2 = 'math_2';
    let nodes: TaskNode[] = [
      mathNode(mathId1, 500, 300),
      textNode('text_1', 500, 380, 'Q1', mathId1),
      mathNode(mathId2, 500, 600),
      textNode('text_2', 500, 680, 'Q2', mathId2),
    ];
    nodes = nodes.map((n) => ({
      ...n,
      position: { x: n.position.x, y: n.position.y + 100 },
    }));
    const result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result).toHaveLength(2);
    const g1 = result.find((n) => (n.data.contentNodes ?? []).some((c) => c.id === mathId1));
    const g2 = result.find((n) => (n.data.contentNodes ?? []).some((c) => c.id === mathId2));
    expect(g1!.position).toEqual({ x: 500, y: 400 });
    expect(g2!.position).toEqual({ x: 500, y: 700 });
  });
});

describe('canvasAdapter – new question creation regression', () => {
  it('new MATH+TEXT pair has correct relative offset', () => {
    const mathId = 'math_1';
    const nodes: TaskNode[] = [
      mathNode(mathId, 400, 300),
      textNode('text_1', 400, 380, 'Solve', mathId),
    ];
    const result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result).toHaveLength(1);
    const group = result[0];
    const mathPos = group.position;
    const textChild = (group.data.contentNodes ?? []).find((n) => n.id === 'text_1')!;
    expect(textChild.position.x).toBe(mathPos.x);
    expect(textChild.position.y - mathPos.y).toBe(80);
  });

  it('second question at different position does not merge with first', () => {
    const mathId1 = 'math_1';
    const mathId2 = 'math_2';
    const nodes: TaskNode[] = [
      mathNode(mathId1, 400, 300),
      textNode('text_1', 400, 380, 'Q1', mathId1),
      mathNode(mathId2, 400, 700),
      textNode('text_2', 400, 780, 'Q2', mathId2),
    ];
    const result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result).toHaveLength(2);
    const g1 = result.find((n) => (n.data.contentNodes ?? []).some((c) => c.id === mathId1));
    const g2 = result.find((n) => (n.data.contentNodes ?? []).some((c) => c.id === mathId2));
    expect(g1).toBeDefined();
    expect(g2).toBeDefined();
  });

  it('new question at viewport center does not collide when canvas is empty', () => {
    const nodes: TaskNode[] = [];
    const result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result).toHaveLength(0);
  });

  it('drag of first question does not affect second question grouping', () => {
    const mathId1 = 'math_1';
    const mathId2 = 'math_2';
    let nodes: TaskNode[] = [
      mathNode(mathId1, 400, 300),
      textNode('text_1', 400, 380, 'Q1', mathId1),
      mathNode(mathId2, 400, 700),
      textNode('text_2', 400, 780, 'Q2', mathId2),
    ];
    nodes = nodes.map((n) => {
      if (n.id === mathId1 || n.id === 'text_1') {
        return { ...n, position: { x: n.position.x, y: n.position.y + 400 } };
      }
      return n;
    });
    const result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result).toHaveLength(2);
  });
});

// --- Inline-answer grouping tests (new format must NOT merge with legacy format) ---

function textNodeWithInlineAnswer(
  id: string,
  x: number,
  y: number,
  inlineId: string,
  text = 'Ответ:',
  parentQuestionId?: string,
): TaskNode {
  return {
    id,
    type: 'TEXT',
    position: { x, y },
    data: {
      children: [
        {
          type: 'paragraph',
          children: [
            { type: 'text', text },
            {
              type: 'inline-answer',
              id: inlineId,
              answerType: 'TEXT',
              correctAnswers: [],
              caseSensitive: false,
            },
            { type: 'text', text: ' не меняется' },
          ],
        },
      ],
      parentQuestionId,
    },
  };
}

describe('canvasAdapter – inline-answer vs legacy grouping', () => {
  it('Test 3: MATH+TEXT (via parentQuestionId) and nearby TEXT+InlineAnswerNode remain separate', () => {
    const mathId = 'math_1';
    const nodes: TaskNode[] = [
      mathNode(mathId, 500, 300),
      textNode('text_child', 500, 380, 'Solve', mathId),
      textNodeWithInlineAnswer('text_inline', 510, 310, 'inline_1'),
    ];
    const result = taskNodesToCanvasNodes(nodes, [], null);

    expect(result).toHaveLength(2);

    const questionGroups = result.filter((n) => n.type === 'question');
    expect(questionGroups).toHaveLength(1);

    const textNodes = result.filter((n) => n.type === 'text');
    expect(textNodes).toHaveLength(1);

    const legacyGroup = questionGroups[0];
    expect((legacyGroup.data.contentNodes as TaskNode[]).some((n) => n.type === 'MATH')).toBe(true);
    expect((legacyGroup.data.contentNodes as TaskNode[]).some((n) => n.id === 'text_child')).toBe(true);

    const inlineTextNode = textNodes[0];
    expect(inlineTextNode.id).toBe('text_inline');
  });

  it('Test 4: moving TEXT near MATH does not create semantic relationship', () => {
    const mathId = 'math_1';
    let nodes: TaskNode[] = [
      mathNode(mathId, 500, 300),
      textNode('text_child', 500, 380, 'Solve', mathId),
      textNodeWithInlineAnswer('text_inline', 1000, 1000, 'inline_1'),
    ];

    let result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result.filter((n) => n.type === 'question')).toHaveLength(1);

    nodes = nodes.map((n) =>
      n.id === 'text_inline'
        ? { ...n, position: { x: 510, y: 310 } }
        : n,
    );
    result = taskNodesToCanvasNodes(nodes, [], null);

    const questionGroups = result.filter((n) => n.type === 'question');
    expect(questionGroups).toHaveLength(1);

    const textNodes = result.filter((n) => n.type === 'text');
    expect(textNodes).toHaveLength(1);
    expect(textNodes[0].id).toBe('text_inline');

    const legacyGroup = questionGroups[0];
    expect(
      (legacyGroup.data.contentNodes as TaskNode[]).some((n) => n.id === 'text_inline'),
    ).toBe(false);
  });

  it('Test 5: moving TEXT away from MATH does not remove semantic relationship (none existed)', () => {
    const mathId = 'math_1';
    let nodes: TaskNode[] = [
      mathNode(mathId, 500, 300),
      textNode('text_child', 500, 380, 'Solve', mathId),
      textNodeWithInlineAnswer('text_inline', 510, 310, 'inline_1'),
    ];

    let result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result).toHaveLength(2);

    nodes = nodes.map((n) =>
      n.id === 'text_inline'
        ? { ...n, position: { x: 2000, y: 2000 } }
        : n,
    );
    result = taskNodesToCanvasNodes(nodes, [], null);
    expect(result).toHaveLength(2);
    expect(result.filter((n) => n.type === 'question')).toHaveLength(1);
    expect(result.filter((n) => n.type === 'text')).toHaveLength(1);
  });

  it('Test 6: multiple inline answers in one TEXT all remain intact', () => {
    const textMultiInline: TaskNode = {
      id: 'text_multi',
      type: 'TEXT',
      position: { x: 500, y: 300 },
      data: {
        children: [
          {
            type: 'paragraph',
            children: [
              { type: 'text', text: 'Sum of ' },
              {
                type: 'inline-answer',
                id: 'inline_a',
                answerType: 'NUMBER',
                correctAnswers: [],
                caseSensitive: false,
              },
              { type: 'text', text: ' and ' },
              {
                type: 'inline-answer',
                id: 'inline_b',
                answerType: 'NUMBER',
                correctAnswers: [],
                caseSensitive: false,
              },
              { type: 'text', text: ' equals' },
            ],
          },
        ],
      },
    };
    const nodes: TaskNode[] = [textMultiInline];
    const result = taskNodesToCanvasNodes(nodes, [], null);

    expect(result).toHaveLength(1);
    expect(result[0].type).toBe('text');
  });

  it('Test 10 (regression): two independent groups with inline-answer TEXT', () => {
    const mathId = 'math_1';
    const nodes: TaskNode[] = [
      mathNode(mathId, 500, 300, '10 + x = 15'),
      textNode('text_child', 500, 380, 'Solve', mathId),
      textNodeWithInlineAnswer(
        'text_1',
        510,
        310,
        'input_2',
        'От перемены мест слагаемыми',
      ),
    ];
    const result = taskNodesToCanvasNodes(nodes, [], null);

    const questionGroups = result.filter((n) => n.type === 'question');
    expect(questionGroups).toHaveLength(1);

    const textNodes = result.filter((n) => n.type === 'text');
    expect(textNodes).toHaveLength(1);

    const legacyGroup = questionGroups[0];
    expect(
      (legacyGroup.data.contentNodes as TaskNode[]).some((n) => n.id === 'text_1'),
    ).toBe(false);

    expect(textNodes[0].id).toBe('text_1');
  });
});
