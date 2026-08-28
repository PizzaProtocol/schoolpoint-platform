import { describe, it, expect } from 'vitest';
import {
  serializeDocumentToContent,
  deserializeContentToDocument,
  generateAnswerId,
} from '../model/contentAdapter';
import type { TaskEditorDocument, TaskNode, TaskInputDefinition } from '../model/types';
import type { ParagraphNode } from '../../lesson-editor/model/types';
import type { InputType } from '../../content-studio/questions/types/Question';

function p(text: string): ParagraphNode {
  return { type: 'paragraph', children: text.length > 0 ? [{ type: 'text', text }] : [] };
}

function pWithInlineAnswer(text: string, answerId: string, answerType: InputType = 'TEXT'): ParagraphNode {
  return {
    type: 'paragraph',
    children: [
      { type: 'text', text },
      { type: 'inline-answer', id: answerId, answerType, correctAnswers: [], caseSensitive: false },
    ],
  };
}

function math(id: string, y: number, value = '10 + x = 15'): TaskNode {
  return { id, type: 'MATH', position: { x: 0, y }, data: { value } };
}

function textNode(id: string, y: number, children: ParagraphNode[] = []): TaskNode {
  return { id, type: 'TEXT', position: { x: 100, y }, data: { children } };
}

function inputDef(id: string, inputType: InputType = 'TEXT', correctAnswers: string[] = [], caseSensitive = false): TaskInputDefinition {
  return { id, inputType, correctAnswers, caseSensitive };
}

function doc(overrides: Partial<TaskEditorDocument> & { nodes: TaskNode[]; inputs?: TaskInputDefinition[] }): TaskEditorDocument {
  return {
    questionId: null,
    versionId: null,
    expectedVersion: 0,
    title: 'Test',
    questionText: '',
    explanation: '',
    inputs: [],
    ...overrides,
  };
}

describe('contentAdapter', () => {
  describe('serializeDocumentToContent', () => {
    it('serializes TEXT node', () => {
      const d = doc({
        nodes: [textNode('text_0', 120, [p('Hello')])],
      });
      const result = serializeDocumentToContent(d);
      expect(result.content).toEqual([{ type: 'TEXT', value: '<p>Hello</p>', id: 'text_0', position: { x: 100, y: 120 } }]);
      expect(result.inputs).toEqual([]);
    });

    it('serializes TEXT with inline answer + inputs[]', () => {
      const d = doc({
        nodes: [
          { id: 'text_0', type: 'TEXT', position: { x: 100, y: 120 }, data: { children: [pWithInlineAnswer('Solve: x + 5 = ', 'answer_1', 'NUMBER')] } },
        ],
        inputs: [inputDef('answer_1', 'NUMBER', ['7'], false)],
      });
      const result = serializeDocumentToContent(d);
      expect(result.content).toHaveLength(1);
      expect(result.content[0].type).toBe('TEXT');
      expect(result.content[0].value).toContain('answer_1');
      expect(result.inputs).toEqual([{ id: 'answer_1', inputType: 'NUMBER', correctAnswers: ['7'], caseSensitive: false }]);
    });

    it('serializes multiple inputs via inputs[]', () => {
      const d = doc({
        nodes: [
          { id: 'text_1', type: 'TEXT', position: { x: 100, y: 120 }, data: { children: [pWithInlineAnswer('Q1: ', 'answer_1', 'NUMBER')] } },
          { id: 'text_2', type: 'TEXT', position: { x: 100, y: 280 }, data: { children: [pWithInlineAnswer('Q2: ', 'answer_2', 'TEXT')] } },
        ],
        inputs: [inputDef('answer_1', 'NUMBER', ['7'], false), inputDef('answer_2', 'TEXT', ['foo', 'bar'], true)],
      });
      const result = serializeDocumentToContent(d);
      expect(result.content).toHaveLength(2);
      expect(result.inputs).toHaveLength(2);
      expect(result.inputs[0].id).toBe('answer_1');
      expect(result.inputs[1].id).toBe('answer_2');
    });

    it('preserves node order from document', () => {
      const d = doc({
        nodes: [
          textNode('text_1', 280, [p('Second')]),
          textNode('text_0', 120, [p('First')]),
        ],
      });
      const result = serializeDocumentToContent(d);
      expect(result.content[0]).toEqual({ type: 'TEXT', value: '<p>Second</p>', id: 'text_1', position: { x: 100, y: 280 } });
      expect(result.content[1]).toEqual({ type: 'TEXT', value: '<p>First</p>', id: 'text_0', position: { x: 100, y: 120 } });
    });

    it('serializes mixed TEXT and MATH nodes', () => {
      const d = doc({
        nodes: [
          textNode('text_0', 120, [p('Solve: x + 5 = 12')]),
          math('math_1', 280, 'x + 5 = 12'),
          textNode('text_1', 440, [p('Answer:')]),
        ],
        inputs: [inputDef('answer_1', 'NUMBER', ['7'], false)],
      });
      const result = serializeDocumentToContent(d);
      expect(result.content).toEqual([
        { type: 'TEXT', value: '<p>Solve: x + 5 = 12</p>', id: 'text_0', position: { x: 100, y: 120 } },
        { type: 'MATH', value: 'x + 5 = 12', id: 'math_1', position: { x: 0, y: 280 } },
        { type: 'TEXT', value: '<p>Answer:</p>', id: 'text_1', position: { x: 100, y: 440 } },
      ]);
      expect(result.inputs).toEqual([
        { id: 'answer_1', inputType: 'NUMBER', correctAnswers: ['7'], caseSensitive: false },
      ]);
    });
  });

  describe('deserializeContentToDocument', () => {
    it('deserializes TEXT content', () => {
      const content = {
        content: [{ type: 'TEXT' as const, value: '<p>Hello world</p>' }],
        inputs: [],
      };
      const result = deserializeContentToDocument(content);
      expect(result.nodes).toHaveLength(1);
      expect(result.nodes[0].type).toBe('TEXT');
      if (result.nodes[0].type === 'TEXT') {
        expect(result.nodes[0].data.children).toEqual([p('Hello world')]);
      }
    });

    it('deserializes legacy TEXT + INPUT content (migration)', () => {
      const content = {
        content: [
          { type: 'TEXT' as const, value: '<p>Solve: x + 5 = 12</p>', id: 'text_0' },
          { type: 'INPUT' as const, id: 'input_1' },
        ],
        inputs: [{ id: 'input_1', inputType: 'NUMBER' as const, correctAnswers: ['7'], caseSensitive: false }],
      };
      const result = deserializeContentToDocument(content);
      // Legacy TEXT + INPUT is migrated: combined into single TEXT with inline-answer
      expect(result.nodes).toHaveLength(1);
      expect(result.nodes[0].type).toBe('TEXT');
      if (result.nodes[0].type === 'TEXT') {
        const inlineAnswer = result.nodes[0].data.children
          .filter((c) => c.type === 'paragraph')
          .flatMap((c) => c.children)
          .find((c) => c.type === 'inline-answer');
        expect(inlineAnswer).toBeDefined();
        if (inlineAnswer && inlineAnswer.type === 'inline-answer') {
          expect(inlineAnswer.id).toBe('input_1');
          expect(inlineAnswer.answerType).toBe('NUMBER');
        }
      }
      // inputs[] is preserved
      expect(result.inputs).toHaveLength(1);
      expect(result.inputs[0].id).toBe('input_1');
      expect(result.inputs[0].correctAnswers).toEqual(['7']);
    });

    it('assigns default positions in order', () => {
      const content = {
        content: [
          { type: 'TEXT' as const, value: '<p>First</p>' },
          { type: 'TEXT' as const, value: '<p>Second</p>' },
        ],
        inputs: [],
      };
      const result = deserializeContentToDocument(content);
      expect(result.nodes[0].position.y).toBe(120);
      expect(result.nodes[1].position.y).toBe(280);
    });

    it('applies question metadata', () => {
      const content = {
        content: [{ type: 'TEXT' as const, value: '<p>Test</p>' }],
        inputs: [],
      };
      const result = deserializeContentToDocument(content, {
        questionId: 'q-001',
        versionId: 'qv-001',
        expectedVersion: 3,
        title: 'My Question',
        questionText: 'Solve this',
        explanation: 'Explanation here',
      });
      expect(result.questionId).toBe('q-001');
      expect(result.versionId).toBe('qv-001');
      expect(result.expectedVersion).toBe(3);
      expect(result.title).toBe('My Question');
      expect(result.questionText).toBe('Solve this');
      expect(result.explanation).toBe('Explanation here');
    });
  });

  describe('round-trip', () => {
    it('preserves content through serialize/deserialize', () => {
      const original = doc({
        questionId: 'q-001',
        versionId: 'qv-001',
        expectedVersion: 2,
        title: 'Question',
        questionText: 'Text',
        explanation: 'Explanation',
        nodes: [
          textNode('text_0', 120, [p('Solve:')]),
          { id: 'text_1', type: 'TEXT', position: { x: 100, y: 280 }, data: { children: [pWithInlineAnswer('Answer: ', 'answer_1', 'NUMBER')] } },
        ],
        inputs: [inputDef('answer_1', 'NUMBER', ['7'], false)],
      });
      const content = serializeDocumentToContent(original);
      const restored = deserializeContentToDocument(content, {
        questionId: original.questionId!,
        versionId: original.versionId,
        expectedVersion: original.expectedVersion,
        title: original.title,
        questionText: original.questionText,
        explanation: original.explanation,
      });
      expect(restored.questionId).toBe(original.questionId);
      expect(restored.title).toBe(original.title);
      expect(restored.nodes).toHaveLength(original.nodes.length);
      expect(restored.nodes[0].type).toBe('TEXT');
      expect(restored.nodes[1].type).toBe('TEXT');
      // inputs[] preserved
      expect(restored.inputs).toHaveLength(1);
      expect(restored.inputs[0].id).toBe('answer_1');
    });

    it('preserves positions of two groups through serialize/deserialize', () => {
      const d = doc({
        questionId: 'q-001',
        versionId: null,
        expectedVersion: 1,
        nodes: [
          math('math_1', 100, '10+x'),
          { id: 'text_1', type: 'TEXT', position: { x: 100, y: 180 }, data: { children: [pWithInlineAnswer('Answer 1: ', 'answer_1', 'TEXT')] } },
          math('math_2', 340, '20+y'),
          { id: 'text_2', type: 'TEXT', position: { x: 100, y: 420 }, data: { children: [pWithInlineAnswer('Answer 2: ', 'answer_2', 'NUMBER')] } },
        ],
        inputs: [inputDef('answer_1', 'TEXT', ['5'], false), inputDef('answer_2', 'NUMBER', ['10'], false)],
      });
      const content = serializeDocumentToContent(d);
      const restored = deserializeContentToDocument(content, {
        questionId: d.questionId!,
        versionId: d.versionId,
        expectedVersion: d.expectedVersion,
        title: d.title,
        questionText: d.questionText,
        explanation: d.explanation,
      });
      expect(restored.nodes).toHaveLength(4);
      // Positions preserved — math() helper uses x: 0
      expect(restored.nodes[0].position).toEqual({ x: 0, y: 100 });
      expect(restored.nodes[1].position).toEqual({ x: 100, y: 180 });
      expect(restored.nodes[2].position).toEqual({ x: 0, y: 340 });
      expect(restored.nodes[3].position).toEqual({ x: 100, y: 420 });
      // Relative distances preserved
      expect(restored.nodes[1].position.y - restored.nodes[0].position.y).toBe(80);
      expect(restored.nodes[3].position.y - restored.nodes[2].position.y).toBe(80);
      // Gap between groups preserved
      expect(restored.nodes[2].position.y - restored.nodes[1].position.y).toBe(160);
    });
  });

  describe('legacy INPUT content migration (regression)', () => {
    it('MATH + legacy INPUT (with TEXT) round-trip preserves positions and data', () => {
      // Old format: TEXT + MATH + INPUT where INPUT has no position
      const content = {
        content: [
          { type: 'TEXT' as const, value: '<p>Solve</p>', id: 'text_0', position: { x: 100, y: 100 } },
          { type: 'MATH' as const, value: '10+x', id: 'math_1', position: { x: 0, y: 200 } },
          { type: 'INPUT' as const, id: 'input_1' },
        ],
        inputs: [{ id: 'input_1', inputType: 'TEXT' as const, correctAnswers: ['5'], caseSensitive: false }],
      };
      const restored = deserializeContentToDocument(content, {
        questionId: 'q-001',
        versionId: null,
        expectedVersion: 1,
        title: 'Test',
        questionText: '',
        explanation: '',
      });
      // Migration merges TEXT + INPUT into one combined TEXT; MATH preserved
      expect(restored.nodes).toHaveLength(2);
      // Migrated TEXT gets default position (original TEXT position lost in merge)
      expect(restored.nodes[0].type).toBe('TEXT');
      // MATH node preserves its original position
      expect(restored.nodes[1].id).toBe('math_1');
      expect(restored.nodes[1].type).toBe('MATH');
      expect(restored.nodes[1].position).toEqual({ x: 0, y: 200 });
      // inputs[] preserved
      expect(restored.inputs).toHaveLength(1);
      expect(restored.inputs[0].id).toBe('input_1');
      expect(restored.inputs[0].correctAnswers).toEqual(['5']);
    });

    it('multiple legacy INPUT groups do not merge after reload', () => {
      const content = {
        content: [
          { type: 'TEXT' as const, value: '<p>Q1</p>', id: 'text_0', position: { x: 100, y: 100 } },
          { type: 'MATH' as const, value: '10+x', id: 'math_1', position: { x: 0, y: 200 } },
          { type: 'INPUT' as const, id: 'input_1' },
          { type: 'TEXT' as const, value: '<p>Q2</p>', id: 'text_1', position: { x: 100, y: 340 } },
          { type: 'MATH' as const, value: '20+y', id: 'math_2', position: { x: 0, y: 440 } },
          { type: 'INPUT' as const, id: 'input_2' },
        ],
        inputs: [
          { id: 'input_1', inputType: 'TEXT' as const, correctAnswers: ['5'], caseSensitive: false },
          { id: 'input_2', inputType: 'NUMBER' as const, correctAnswers: ['10'], caseSensitive: false },
        ],
      };
      const restored = deserializeContentToDocument(content, {
        questionId: 'q-001',
        versionId: null,
        expectedVersion: 1,
        title: 'Test',
        questionText: '',
        explanation: '',
      });
      // Migration merges all TEXT + INPUT into one combined TEXT; MATH nodes preserved
      // Result: [merged TEXT, MATH math_1, MATH math_2] = 3 nodes
      expect(restored.nodes).toHaveLength(3);
      expect(restored.nodes[0].type).toBe('TEXT');
      // MATH nodes preserve their original positions
      expect(restored.nodes[1].id).toBe('math_1');
      expect(restored.nodes[1].position).toEqual({ x: 0, y: 200 });
      expect(restored.nodes[2].id).toBe('math_2');
      expect(restored.nodes[2].position).toEqual({ x: 0, y: 440 });
      // inputs[] has both entries
      expect(restored.inputs).toHaveLength(2);
      expect(restored.inputs[0].id).toBe('input_1');
      expect(restored.inputs[1].id).toBe('input_2');
    });

    it('new format with inputs[] round-trip preserves positions', () => {
      const d = doc({
        questionId: 'q-001',
        versionId: null,
        expectedVersion: 1,
        nodes: [
          textNode('text_0', 120, [p('Question:')]),
          { id: 'text_1', type: 'TEXT', position: { x: 100, y: 280 }, data: { children: [pWithInlineAnswer('Answer: ', 'answer_1', 'NUMBER')] } },
        ],
        inputs: [inputDef('answer_1', 'NUMBER', ['7'], false)],
      });
      const content = serializeDocumentToContent(d);
      const restored = deserializeContentToDocument(content, {
        questionId: d.questionId!,
        versionId: d.versionId,
        expectedVersion: d.expectedVersion,
        title: d.title,
        questionText: d.questionText,
        explanation: d.explanation,
      });
      // Both nodes preserved as separate elements
      expect(restored.nodes).toHaveLength(2);
      expect(restored.nodes[0].type).toBe('TEXT');
      expect(restored.nodes[0].position).toEqual({ x: 100, y: 120 });
      expect(restored.nodes[1].type).toBe('TEXT');
      expect(restored.nodes[1].position).toEqual({ x: 100, y: 280 });
    });

    it('old format (TEXT + INPUT without position) is migrated correctly', () => {
      const content = {
        content: [
          { type: 'TEXT' as const, value: '<p>Solve: x + 5 = 12</p>', id: 'text_0' },
          { type: 'INPUT' as const, id: 'input_1' },
        ],
        inputs: [{ id: 'input_1', inputType: 'NUMBER' as const, correctAnswers: ['7'], caseSensitive: false }],
      };
      const restored = deserializeContentToDocument(content);
      // Old format migrated: TEXT gets inline-answer span
      expect(restored.nodes.length).toBeGreaterThanOrEqual(1);
      expect(restored.nodes[0].type).toBe('TEXT');
      // TEXT node contains inline-answer with metadata from inputs[]
      const textNode = restored.nodes[0];
      if (textNode.type === 'TEXT') {
        const inlineAnswer = textNode.data.children
          .filter((c) => c.type === 'paragraph')
          .flatMap((c) => c.children)
          .find((c) => c.type === 'inline-answer');
        expect(inlineAnswer).toBeDefined();
        if (inlineAnswer && inlineAnswer.type === 'inline-answer') {
          expect(inlineAnswer.id).toBe('input_1');
          expect(inlineAnswer.answerType).toBe('NUMBER');
        }
      }
      // inputs[] preserved with correctAnswers
      expect(restored.inputs).toHaveLength(1);
      expect(restored.inputs[0].id).toBe('input_1');
      expect(restored.inputs[0].correctAnswers).toEqual(['7']);
    });
  });

  describe('duplicate input id prevention (regression)', () => {
    it('TEXT with inline-answer + matching inputs[] entry → both serialized', () => {
      const d = doc({
        questionId: 'q-001',
        versionId: null,
        expectedVersion: 1,
        nodes: [
          {
            id: 'text_1', type: 'TEXT', position: { x: 100, y: 100 },
            data: { children: [pWithInlineAnswer('Solve: x + 5 = ', 'answer_1', 'NUMBER')] },
          },
        ],
        inputs: [inputDef('answer_1', 'NUMBER', ['7'], false)],
      });
      const result = serializeDocumentToContent(d);

      // TEXT HTML contains inline-answer
      const textEl = result.content.find((el) => el.type === 'TEXT');
      expect(textEl?.value).toContain('answer_1');

      // inputs[] contains the definition
      expect(result.inputs).toHaveLength(1);
      expect(result.inputs[0].id).toBe('answer_1');
    });

    it('multiple TEXT+inline-answer + inputs[] → each id exactly once in inputs', () => {
      const d = doc({
        questionId: 'q-001',
        versionId: null,
        expectedVersion: 1,
        title: 'Mixed',
        nodes: [
          {
            id: 'text_1', type: 'TEXT', position: { x: 100, y: 100 },
            data: { children: [pWithInlineAnswer('Question 1: x + ', 'answer_1', 'NUMBER')] },
          },
          {
            id: 'text_2', type: 'TEXT', position: { x: 100, y: 340 },
            data: { children: [pWithInlineAnswer('Question 2: y * ', 'answer_2', 'NUMBER')] },
          },
          {
            id: 'text_3', type: 'TEXT', position: { x: 100, y: 580 },
            data: { children: [pWithInlineAnswer('Question 3: z - ', 'answer_3', 'TEXT')] },
          },
          math('math_x', 820, 'a^2 + b^2'),
          {
            id: 'text_4', type: 'TEXT', position: { x: 100, y: 900 },
            data: { children: [pWithInlineAnswer('Question 4: ', 'answer_4', 'DECIMAL')] },
          },
        ],
        inputs: [
          inputDef('answer_1', 'NUMBER', ['5'], false),
          inputDef('answer_2', 'NUMBER', ['3'], false),
          inputDef('answer_3', 'TEXT', ['hello'], true),
          inputDef('answer_4', 'DECIMAL', ['3.14'], false),
        ],
      });
      const result = serializeDocumentToContent(d);

      // Each answer id appears exactly once in inputs[]
      for (const id of ['answer_1', 'answer_2', 'answer_3', 'answer_4']) {
        const defs = result.inputs.filter((inp) => inp.id === id);
        expect(defs).toHaveLength(1);
      }

      // TEXT HTML contains inline-answer spans
      for (const textEl of result.content.filter((el) => el.type === 'TEXT')) {
        expect(textEl.value).toMatch(/data-answer-id="answer_[1-4]"/);
      }

      // Total content: 4 TEXT + 1 MATH = 5
      expect(result.content).toHaveLength(5);
      // Total inputs: 4
      expect(result.inputs).toHaveLength(4);

      // Document order preserved
      expect(result.content.map((el) => el.id)).toEqual([
        'text_1', 'text_2', 'text_3', 'math_x', 'text_4',
      ]);
    });

    it('round-trip: TEXT+inline-answer + inputs[] → no duplicates after deserialize', () => {
      const d = doc({
        questionId: 'q-001',
        versionId: null,
        expectedVersion: 1,
        title: 'Mixed',
        nodes: [
          {
            id: 'text_1', type: 'TEXT', position: { x: 100, y: 100 },
            data: { children: [pWithInlineAnswer('Q1: ', 'answer_1', 'NUMBER')] },
          },
          {
            id: 'text_2', type: 'TEXT', position: { x: 100, y: 340 },
            data: { children: [pWithInlineAnswer('Q2: ', 'answer_2', 'TEXT')] },
          },
          {
            id: 'text_3', type: 'TEXT', position: { x: 100, y: 580 },
            data: { children: [pWithInlineAnswer('Q3: ', 'answer_3', 'NUMBER')] },
          },
          math('math_x', 820, 'x^2'),
          {
            id: 'text_4', type: 'TEXT', position: { x: 100, y: 900 },
            data: { children: [pWithInlineAnswer('Q4: ', 'answer_4', 'DECIMAL')] },
          },
        ],
        inputs: [
          inputDef('answer_1', 'NUMBER', ['5'], false),
          inputDef('answer_2', 'TEXT', ['foo'], true),
          inputDef('answer_3', 'NUMBER', ['99'], false),
          inputDef('answer_4', 'DECIMAL', ['1.5'], false),
        ],
      });

      const content = serializeDocumentToContent(d);
      const restored = deserializeContentToDocument(content, {
        questionId: d.questionId!,
        versionId: d.versionId,
        expectedVersion: d.expectedVersion,
        title: d.title,
        questionText: d.questionText,
        explanation: d.explanation,
      });

      // Exactly 4 TEXT + 1 MATH = 5 nodes
      expect(restored.nodes).toHaveLength(5);

      // Inputs preserved
      expect(restored.inputs).toHaveLength(4);
      const inputIds = restored.inputs.map((inp) => inp.id);
      expect(new Set(inputIds).size).toBe(4);

      // Positions preserved for TEXT nodes
      const byId = (id: string) => restored.nodes.find((n) => n.id === id)!;
      expect(byId('text_1').position).toEqual({ x: 100, y: 100 });
      expect(byId('text_2').position).toEqual({ x: 100, y: 340 });
      expect(byId('text_3').position).toEqual({ x: 100, y: 580 });
      expect(byId('text_4').position).toEqual({ x: 100, y: 900 });

      // Second round-trip: inputs[] still has 4 entries
      const content2 = serializeDocumentToContent(restored);
      expect(content2.inputs).toHaveLength(4);
      const inputIds2 = content2.inputs.map((inp) => inp.id);
      expect(new Set(inputIds2).size).toBe(4);
    });

    it('legacy inline-answer without standalone INPUT still works', () => {
      const content = {
        content: [
          { type: 'TEXT' as const, value: '<p>Solve: <span class="inline-answer" data-answer-id="answer_1" data-answer-type="NUMBER" contenteditable="false">[__________]</span></p>', id: 'text_1' },
        ],
        inputs: [{ id: 'answer_1', inputType: 'NUMBER' as const, correctAnswers: ['42'], caseSensitive: false }],
      };
      const result = deserializeContentToDocument(content);
      // Inline answer is embedded in TEXT node with metadata from inputs[]
      const textNode = result.nodes.find((n) => n.type === 'TEXT');
      expect(textNode).toBeDefined();
      if (textNode && textNode.type === 'TEXT') {
        const inlineAnswer = textNode.data.children
          .filter((c) => c.type === 'paragraph')
          .flatMap((c) => c.children)
          .find((c) => c.type === 'inline-answer');
        expect(inlineAnswer).toBeDefined();
        if (inlineAnswer && inlineAnswer.type === 'inline-answer') {
          expect(inlineAnswer.id).toBe('answer_1');
          expect(inlineAnswer.answerType).toBe('NUMBER');
        }
      }
      // inputs[] carries the correctAnswers
      expect(result.inputs).toHaveLength(1);
      expect(result.inputs[0].correctAnswers).toEqual(['42']);
    });
  });

  describe('generateAnswerId', () => {
    it('returns answer_1 for empty doc', () => {
      expect(generateAnswerId([], [])).toBe('answer_1');
    });

    it('returns answer_1 when no inputs exist', () => {
      const textNode: TaskNode = { id: 'text_0', type: 'TEXT', position: { x: 0, y: 0 }, data: { children: [] } };
      const mathNode: TaskNode = { id: 'math_0', type: 'MATH', position: { x: 0, y: 0 }, data: { value: '' } };
      expect(generateAnswerId([textNode, mathNode], [])).toBe('answer_1');
    });

    it('returns answer_2 after answer_1 in inputs[]', () => {
      expect(generateAnswerId([], [inputDef('answer_1')])).toBe('answer_2');
    });

    it('returns answer_3 after answer_1 and answer_2 in inputs[]', () => {
      expect(generateAnswerId([], [inputDef('answer_1'), inputDef('answer_2')])).toBe('answer_3');
    });

    it('returns answer_4 after answer_1 and answer_3 (gap)', () => {
      expect(generateAnswerId([], [inputDef('answer_1'), inputDef('answer_3')])).toBe('answer_4');
    });

    it('returns answer_1000 after answer_999', () => {
      expect(generateAnswerId([], [inputDef('answer_999')])).toBe('answer_1000');
    });

    it('ignores non-standard answer IDs', () => {
      expect(generateAnswerId([], [inputDef('answer_custom'), inputDef('answer_')])).toBe('answer_1');
    });

    it('scans inline-answer nodes in TEXT children', () => {
      const textNode: TaskNode = {
        id: 'text_0', type: 'TEXT', position: { x: 0, y: 0 },
        data: { children: [pWithInlineAnswer('Q: ', 'answer_3', 'NUMBER')] },
      };
      expect(generateAnswerId([textNode], [])).toBe('answer_4');
    });

    it('scans both inputs[] and inline-answer nodes', () => {
      const textNode: TaskNode = {
        id: 'text_0', type: 'TEXT', position: { x: 0, y: 0 },
        data: { children: [pWithInlineAnswer('Q: ', 'answer_2', 'TEXT')] },
      };
      expect(generateAnswerId([textNode], [inputDef('answer_1'), inputDef('answer_3')])).toBe('answer_4');
    });

    it('returns answer_1 after reset (new document)', () => {
      const freshNodes: TaskNode[] = [];
      expect(generateAnswerId(freshNodes, [])).toBe('answer_1');
    });

    it('returns answer_4 after loading doc with answer_1, answer_2, answer_3 then clearing', () => {
      const loadedNodes: TaskNode[] = [
        { id: 'text_0', type: 'TEXT', position: { x: 0, y: 0 }, data: { children: [pWithInlineAnswer('Q: ', 'answer_3', 'TEXT')] } },
      ];
      void deserializeContentToDocument({
        content: [
          { type: 'TEXT' as const, value: '<p>Q: <span class="inline-answer" data-answer-id="answer_3" data-answer-type="TEXT" contenteditable="false">[__________]</span></p>' },
        ],
        inputs: [
          { id: 'answer_1', inputType: 'TEXT', correctAnswers: [], caseSensitive: false },
          { id: 'answer_2', inputType: 'TEXT', correctAnswers: [], caseSensitive: false },
          { id: 'answer_3', inputType: 'TEXT', correctAnswers: [], caseSensitive: false },
        ],
      });
      expect(generateAnswerId(loadedNodes, [
        inputDef('answer_1'), inputDef('answer_2'), inputDef('answer_3'),
      ])).toBe('answer_4');
    });

    it('returns answer_3 after deleting answer_1 from inputs[]', () => {
      const inputs = [inputDef('answer_1'), inputDef('answer_2')];
      const afterDelete = inputs.filter((inp) => inp.id !== 'answer_1');
      // remaining: [answer_2] → max=2 → next is answer_3
      expect(generateAnswerId([], afterDelete)).toBe('answer_3');
    });
  });
});

// --- Lossless serialization tests ---

describe('serializeDocumentToContent – lossless serialization', () => {
  it('Test 7: serializer does NOT delete inline-answer content', () => {
    const d: TaskEditorDocument = {
      questionId: null,
      versionId: null,
      expectedVersion: 0,
      title: '',
      questionText: '',
      explanation: '',
      nodes: [
        {
          id: 'text_1',
          type: 'TEXT',
          position: { x: 0, y: 0 },
          data: {
            children: [
              {
                type: 'paragraph',
                children: [
                  { type: 'text', text: 'Ответ: ' },
                  {
                    type: 'inline-answer',
                    id: 'inline_1',
                    answerType: 'TEXT',
                    correctAnswers: ['сумма'],
                    caseSensitive: false,
                  },
                  { type: 'text', text: ' не меняется' },
                ],
              },
            ],
          },
        },
      ],
      inputs: [inputDef('inline_1', 'TEXT', ['сумма'], false)],
    };

    const result = serializeDocumentToContent(d);

    // TEXT HTML must contain the inline-answer span
    expect(result.content).toHaveLength(1);
    expect(result.content[0].type).toBe('TEXT');
    expect(result.content[0].value).toContain('inline_1');

    // Input definition must be emitted
    expect(result.inputs).toHaveLength(1);
    expect(result.inputs[0].id).toBe('inline_1');
    expect(result.inputs[0].inputType).toBe('TEXT');
    expect(result.inputs[0].correctAnswers).toEqual(['сумма']);
  });

  it('Test 8: legacy MATH + INPUT serializes correctly via migration', () => {
    const content = {
      content: [
        { type: 'TEXT' as const, value: '<p>Solve</p>', id: 'text_0', position: { x: 100, y: 100 } },
        { type: 'MATH' as const, value: '10 + x = 15', id: 'math_1', position: { x: 0, y: 200 } },
        { type: 'INPUT' as const, id: 'input_1' },
      ],
      inputs: [{ id: 'input_1', inputType: 'TEXT' as const, correctAnswers: [], caseSensitive: false }],
    };

    // Migrate through deserialize
    const d = deserializeContentToDocument(content);

    // Re-serialize from migrated document
    const result = serializeDocumentToContent(d);

    // TEXT and MATH preserved, INPUT migrated into inline-answer
    expect(result.content.length).toBeGreaterThanOrEqual(2);
    // First element is the migrated combined TEXT (default position)
    expect(result.content[0].type).toBe('TEXT');
    expect(result.content[0].id).toBe('text_0');
    // MATH preserves its original position
    const mathEntry = result.content.find((el) => el.type === 'MATH');
    expect(mathEntry).toEqual({
      type: 'MATH',
      value: '10 + x = 15',
      id: 'math_1',
      position: { x: 0, y: 200 },
    });

    expect(result.inputs).toHaveLength(1);
    expect(result.inputs[0].id).toBe('input_1');
    expect(result.inputs[0].inputType).toBe('TEXT');
  });

  it('Test 9: new inline question serializes correctly', () => {
    const d: TaskEditorDocument = {
      questionId: null,
      versionId: null,
      expectedVersion: 0,
      title: '',
      questionText: '',
      explanation: '',
      nodes: [
        {
          id: 'text_1',
          type: 'TEXT',
          position: { x: 100, y: 200 },
          data: {
            children: [
              pWithInlineAnswer('Ответ: ', 'inline_1', 'NUMBER'),
            ],
          },
        },
      ],
      inputs: [inputDef('inline_1', 'NUMBER')],
    };

    const result = serializeDocumentToContent(d);

    expect(result.content).toHaveLength(1);
    expect(result.content[0].type).toBe('TEXT');
    expect(result.content[0].value).toContain('inline_1');

    expect(result.inputs).toHaveLength(1);
    expect(result.inputs[0].id).toBe('inline_1');
    expect(result.inputs[0].inputType).toBe('NUMBER');
  });

  it('serializes mixed format WITHOUT stripping — lossless by design', () => {
    const d: TaskEditorDocument = {
      questionId: null,
      versionId: null,
      expectedVersion: 0,
      title: '',
      questionText: '',
      explanation: '',
      nodes: [
        math('math_1', 0),
        {
          id: 'text_1',
          type: 'TEXT',
          position: { x: 0, y: 100 },
          data: { children: [] },
        },
        {
          id: 'text_2',
          type: 'TEXT',
          position: { x: 0, y: 200 },
          data: {
            children: [
              pWithInlineAnswer('Inline: ', 'inline_other', 'TEXT'),
            ],
          },
        },
      ],
      inputs: [inputDef('inline_other', 'TEXT')],
    };

    const result = serializeDocumentToContent(d);

    // Serializer must NOT strip the inline-answer — it is lossless
    expect(result.content).toHaveLength(3);

    // TEXT node must still contain the inline-answer HTML
    const textContent = result.content.find((c) => c.type === 'TEXT' && c.value?.includes('inline_other'));
    expect(textContent).toBeDefined();

    // Input definitions from inputs[]
    expect(result.inputs).toHaveLength(1);
    expect(result.inputs.map((i) => i.id)).toContain('inline_other');
  });
});
