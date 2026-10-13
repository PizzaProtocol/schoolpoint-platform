import { describe, expect, it } from 'vitest';
import { BLOCK_TOOL_REGISTRY, getBlocksForContext } from '../../../../shared/editor/toolbar/blockToolRegistry';
import { addBlockToolToLessonType } from '../../components/addBlockToolAdapter';
import { createBlock, getBlockDefinition, getEditorAny } from '../../registry/blockRegistry';
import '../../registry/index';
import { documentBlocksToCanvasNodes } from '../../model/canvasAdapter';
import type { EditorDocument } from '../../model/types';
import { createEpubBlock } from '../../model/adapters';

/**
 * PREPARED, NOT RUN (verification scope forbids test execution):
 * `npx vitest run src/features/lesson-editor/blocks/epub/epubToolFlow.test.ts`.
 *
 * EPUB tool registration (PDF `pdfToolFlow` precedent): MEDIA tool,
 * LESSON-only, maps to the EPUB lesson block type, projects onto the canvas
 * as the `epub` node kind. No parallel registry, no parallel serializer.
 */
describe('EPUB tool registration', () => {
  it('is registered as a normal MEDIA block tool', () => {
    const entry = BLOCK_TOOL_REGISTRY.find((def) => def.key === 'EPUB');
    expect(entry).toBeDefined();
    expect(entry?.category).toBe('MEDIA');
    expect(entry?.fallbackLabel).toBeTruthy();
    expect(entry?.fallbackDescription).toBeTruthy();
    expect(entry?.icon).toBeDefined();
  });

  it('appears in the Tool Panel for the LESSON context only', () => {
    const lessonKeys = getBlocksForContext('LESSON').map((def) => def.key);
    expect(lessonKeys).toContain('EPUB');
    for (const context of ['TASK', 'EXERCISE', 'QUESTION'] as const) {
      expect(getBlocksForContext(context).map((def) => def.key)).not.toContain('EPUB');
    }
  });

  it('maps to the EPUB lesson block type (no parallel registry)', () => {
    expect(addBlockToolToLessonType('EPUB')).toBe('EPUB');
  });

  it('has a block definition with factory, renderer and upload editor', () => {
    const definition = getBlockDefinition('EPUB');
    expect(definition).toBeDefined();
    expect(getEditorAny('EPUB')).toBeDefined();
    const fresh = createBlock('EPUB');
    expect(fresh.type).toBe('EPUB');
  });

  it('projects onto the canvas as the epub node kind', () => {
    const committed = {
      ...createEpubBlock(),
      data: {
        ...createEpubBlock().data,
        assetId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
        title: 'book.epub',
      },
    };
    const document: EditorDocument = { schemaVersion: 1, blocks: [committed] };
    const nodes = documentBlocksToCanvasNodes(document.blocks, new Map());
    expect(nodes).toHaveLength(1);
    expect(nodes[0]?.type).toBe('epub');
    expect((nodes[0]?.data as { blockId?: string }).blockId).toBe(committed.id);
  });
});
