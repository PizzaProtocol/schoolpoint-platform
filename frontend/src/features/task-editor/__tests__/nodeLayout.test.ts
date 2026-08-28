import { describe, it, expect, beforeEach } from 'vitest';
import {
  loadNodeLayouts,
  saveNodeLayout,
  saveNodeLayouts,
  removeNodeLayout,
  applyLayoutOverrides,
} from '../model/nodeLayout';

const QUESTION_ID = 'test-question-1';

describe('nodeLayout', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe('loadNodeLayouts', () => {
    it('returns empty map for non-existent key', () => {
      const layouts = loadNodeLayouts('non-existent');
      expect(layouts.size).toBe(0);
    });

    it('returns saved layouts', () => {
      saveNodeLayout(QUESTION_ID, 'node_1', { x: 100, y: 200 });
      const layouts = loadNodeLayouts(QUESTION_ID);
      expect(layouts.size).toBe(1);
      expect(layouts.get('node_1')).toEqual({ x: 100, y: 200 });
    });
  });

  describe('saveNodeLayout', () => {
    it('saves a single node layout', () => {
      saveNodeLayout(QUESTION_ID, 'node_1', { x: 50, y: 100 });
      const layouts = loadNodeLayouts(QUESTION_ID);
      expect(layouts.get('node_1')).toEqual({ x: 50, y: 100 });
    });

    it('overwrites existing layout', () => {
      saveNodeLayout(QUESTION_ID, 'node_1', { x: 50, y: 100 });
      saveNodeLayout(QUESTION_ID, 'node_1', { x: 200, y: 300 });
      const layouts = loadNodeLayouts(QUESTION_ID);
      expect(layouts.get('node_1')).toEqual({ x: 200, y: 300 });
    });
  });

  describe('saveNodeLayouts', () => {
    it('saves multiple layouts at once', () => {
      saveNodeLayouts(QUESTION_ID, [
        { nodeId: 'node_1', entry: { x: 10, y: 20 } },
        { nodeId: 'node_2', entry: { x: 30, y: 40 } },
      ]);
      const layouts = loadNodeLayouts(QUESTION_ID);
      expect(layouts.size).toBe(2);
      expect(layouts.get('node_1')).toEqual({ x: 10, y: 20 });
      expect(layouts.get('node_2')).toEqual({ x: 30, y: 40 });
    });
  });

  describe('removeNodeLayout', () => {
    it('removes a node layout', () => {
      saveNodeLayout(QUESTION_ID, 'node_1', { x: 50, y: 100 });
      removeNodeLayout(QUESTION_ID, 'node_1');
      const layouts = loadNodeLayouts(QUESTION_ID);
      expect(layouts.has('node_1')).toBe(false);
    });
  });

  describe('applyLayoutOverrides', () => {
    it('applies overrides to nodes', () => {
      saveNodeLayout(QUESTION_ID, 'node_1', { x: 999, y: 888 });
      const nodes = [
        { id: 'node_1', position: { x: 100, y: 200 } },
        { id: 'node_2', position: { x: 300, y: 400 } },
      ];
      const result = applyLayoutOverrides(QUESTION_ID, nodes);
      expect(result[0].position).toEqual({ x: 999, y: 888 });
      expect(result[1].position).toEqual({ x: 300, y: 400 });
    });

    it('returns original nodes when no layouts exist', () => {
      const nodes = [
        { id: 'node_1', position: { x: 100, y: 200 } },
      ];
      const result = applyLayoutOverrides(QUESTION_ID, nodes);
      expect(result).toEqual(nodes);
    });

    it('ignores unknown nodes in layout', () => {
      saveNodeLayout(QUESTION_ID, 'unknown_node', { x: 999, y: 888 });
      const nodes = [
        { id: 'node_1', position: { x: 100, y: 200 } },
      ];
      const result = applyLayoutOverrides(QUESTION_ID, nodes);
      expect(result[0].position).toEqual({ x: 100, y: 200 });
    });
  });
});
