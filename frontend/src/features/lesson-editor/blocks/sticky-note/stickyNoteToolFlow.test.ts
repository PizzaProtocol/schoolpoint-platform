import { describe, expect, it } from 'vitest';
import { BLOCK_TOOL_REGISTRY, getBlocksForContext } from '../../../../shared/editor/toolbar/blockToolRegistry';
import { addBlockToolToLessonType } from '../../components/addBlockToolAdapter';
import { createBlock, getBlockDefinition } from '../../registry/blockRegistry';
import '../../registry/index';
import { documentBlocksToCanvasNodes } from '../../model/canvasAdapter';
import type { EditorDocument } from '../../model/types';

describe('STICKY_NOTE add-block tool', () => {
  it('is registered as a CONTENT tool with its icon and fallback labels', () => {
    const entry = BLOCK_TOOL_REGISTRY.find((definition) => definition.key === 'STICKY_NOTE');

    expect(entry).toMatchObject({
      labelKey: 'editor.block.stickyNote.title',
      fallbackLabel: 'Стикер',
      descriptionKey: 'editor.block.stickyNote.description',
      fallbackDescription: 'Заметка с текстом и выбором цвета',
      category: 'CONTENT',
    });
    expect(entry?.icon).toBeDefined();
  });

  it('is available in the lesson editor only', () => {
    expect(getBlocksForContext('LESSON').map((definition) => definition.key)).toContain('STICKY_NOTE');
    for (const context of ['TASK', 'EXERCISE', 'QUESTION'] as const) {
      expect(getBlocksForContext(context).map((definition) => definition.key)).not.toContain('STICKY_NOTE');
    }
  });

  it('maps to the registered sticky note block and projects it onto the canvas', () => {
    expect(addBlockToolToLessonType('STICKY_NOTE')).toBe('STICKY_NOTE');
    expect(getBlockDefinition('STICKY_NOTE')).toBeDefined();

    const block = createBlock('STICKY_NOTE');
    const document: EditorDocument = { schemaVersion: 1, blocks: [block] };
    const nodes = documentBlocksToCanvasNodes(document.blocks, new Map());

    expect(nodes).toHaveLength(1);
    expect(nodes[0]?.type).toBe('sticky_note');
    expect((nodes[0]?.data as { block?: { id?: string } }).block?.id).toBe(block.id);
  });
});
