import { describe, expect, it } from 'vitest';

import {
  blockHasMeaningfulContent,
  cloneBlock,
  createEpubBlock,
  documentToPayload,
  isLessonBlockType,
  isLocalOnlyBlock,
  payloadToDocument,
} from './adapters';
import { createBlock, getBlockDefinition, getPaletteDefinitions } from '../registry/blockRegistry';
import '../registry/index';
import type { EditorDocument, EpubBlock } from './types';

/**
 * PREPARED, NOT RUN (verification scope forbids test execution):
 * `npx vitest run src/features/lesson-editor/model/epubBlock.test.ts`.
 *
 * EPUB adapter round-trip (PDF `pdfBlock` precedent, minimal model):
 * create → sanitize → payload → reload, with the three-level state
 * separation pinned by tests (no personal progress in the document,
 * no geometry in block data).
 */

const ASSET_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

function committed(): EpubBlock {
  return {
    ...createEpubBlock(),
    data: { assetId: ASSET_ID, title: 'book.epub', initialEpubLocation: 'epubcfi(/6/2)' },
  };
}

describe('epubBlock — model and adapter round-trip', () => {
  it('is a known block type with a registered definition and factory', () => {
    expect(isLessonBlockType('EPUB')).toBe(true);
    expect(getBlockDefinition('EPUB')).toBeDefined();
    expect(getBlockDefinition('EPUB')?.type).toBe('EPUB');
    expect(getPaletteDefinitions().some((def) => def.type === 'EPUB')).toBe(true);
    expect(createBlock('EPUB').type).toBe('EPUB');
  });

  it('a fresh shell carries an empty assetId and is local-only', () => {
    const shell = createEpubBlock();
    expect(shell.type).toBe('EPUB');
    expect(shell.data.assetId).toBe('');
    expect(isLocalOnlyBlock(shell)).toBe(true);
    expect(isLocalOnlyBlock(committed())).toBe(false);
  });

  it('sanitize keeps the minimal model and drops foreign keys', () => {
    const document = payloadToDocument({
      schemaVersion: 1,
      blocks: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          type: 'EPUB',
          version: 1,
          position: { x: 5, y: 6 },
          data: {
            assetId: ASSET_ID,
            title: 'book.epub',
            initialEpubLocation: 'epubcfi(/6/2)',
            // Personal progress, PDF fields and runtime junk never survive.
            epubLocation: 'epubcfi(/6/8)',
            fields: [],
            annotations: [],
            pageCount: 3,
          },
        },
      ],
    });
    expect(document?.blocks).toHaveLength(1);
    const block = document?.blocks[0];
    expect(block?.type).toBe('EPUB');
    if (block?.type !== 'EPUB') throw new Error('expected EPUB block');
    expect(block.data).toEqual({ assetId: ASSET_ID, title: 'book.epub', initialEpubLocation: 'epubcfi(/6/2)' });
  });

  it('blocks without a UUID assetId are dropped on load', () => {
    const document = payloadToDocument({
      schemaVersion: 1,
      blocks: [{ id: '11111111-1111-4111-8111-111111111111', type: 'EPUB', version: 1, data: {} }],
    });
    expect(document?.blocks).toHaveLength(0);
  });

  it('payload omits asset-less shells but keeps committed blocks byte-identical', () => {
    const shellDoc: EditorDocument = { schemaVersion: 1, blocks: [createEpubBlock()] };
    expect(documentToPayload(shellDoc).blocks).toHaveLength(0);

    const full = committed();
    const payload = documentToPayload({ schemaVersion: 1, blocks: [full] });
    expect(payload.blocks).toHaveLength(1);
    const roundTripped = payloadToDocument(payload);
    expect(roundTripped?.blocks[0]).toEqual(full);
  });

  it('duplication clones the flat payload (no shared references)', () => {
    const source = committed();
    const copy = cloneBlock(source);
    expect(copy).toEqual(source);
    expect(copy.data).not.toBe(source.data);
    expect(copy.id).toBe(source.id);
  });

  it('meaningful content mirrors the backend policy (assetId only)', () => {
    expect(blockHasMeaningfulContent(committed())).toBe(true);
    expect(blockHasMeaningfulContent(createEpubBlock())).toBe(false);
  });
});
