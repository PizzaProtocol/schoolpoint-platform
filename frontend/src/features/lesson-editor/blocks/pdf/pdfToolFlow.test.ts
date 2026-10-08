import { describe, expect, it } from 'vitest';
import { BLOCK_TOOL_REGISTRY, getBlocksForContext } from '../../../../shared/editor/toolbar/blockToolRegistry';
import { addBlockToolToLessonType } from '../../components/addBlockToolAdapter';
import { createBlock, getBlockDefinition, getEditorAny } from '../../registry/blockRegistry';
import '../../registry/index';
import { documentBlocksToCanvasNodes } from '../../model/canvasAdapter';
import type { EditorDocument } from '../../model/types';
import { createPdfBlock } from '../../model/adapters';

describe('PDF tool registration (Phase 3)', () => {
  it('is registered as a normal MEDIA block tool', () => {
    const entry = BLOCK_TOOL_REGISTRY.find((def) => def.key === 'PDF');
    expect(entry).toBeDefined();
    expect(entry?.category).toBe('MEDIA');
    expect(entry?.fallbackLabel).toBeTruthy();
    expect(entry?.fallbackDescription).toBeTruthy();
    expect(entry?.icon).toBeDefined();
  });

  it('appears in the Tool Panel for the LESSON context only', () => {
    const lessonKeys = getBlocksForContext('LESSON').map((def) => def.key);
    expect(lessonKeys).toContain('PDF');
    for (const context of ['TASK', 'EXERCISE', 'QUESTION'] as const) {
      expect(getBlocksForContext(context).map((def) => def.key)).not.toContain('PDF');
    }
  });

  it('maps to the PDF lesson block type (no parallel registry)', () => {
    expect(addBlockToolToLessonType('PDF')).toBe('PDF');
  });

  it('has a block definition with factory, renderer and upload editor', () => {
    const definition = getBlockDefinition('PDF');
    expect(definition).toBeDefined();
    expect(getEditorAny('PDF')).toBeDefined();
    const fresh = createBlock('PDF');
    expect(fresh.type).toBe('PDF');
  });

  it('projects onto the canvas as the pdf node kind (projection only, no pages)', () => {
    const committed = {
      ...createPdfBlock(),
      data: {
        ...createPdfBlock().data,
        assetId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
        title: 'lecture.pdf',
      },
    };
    const document: EditorDocument = { schemaVersion: 1, blocks: [committed] };
    const nodes = documentBlocksToCanvasNodes(document.blocks, new Map());
    expect(nodes).toHaveLength(1);
    expect(nodes[0]?.type).toBe('pdf');
    expect((nodes[0]?.data as { blockId?: string }).blockId).toBe(committed.id);
  });
});
