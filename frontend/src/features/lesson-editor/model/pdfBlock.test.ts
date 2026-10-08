import { describe, expect, it } from 'vitest';
import {
  payloadToDocument,
  documentToPayload,
  documentRoundTrip,
  createPdfBlock,
  createTextBlock,
  cloneBlock,
  countMeaningfulBlocks,
  isLessonBlockType,
} from './adapters';
import { createBlock, getBlockDefinition, getPaletteDefinitions, renderBlock } from '../registry/blockRegistry';
import '../registry/index';
import type { EditorDocument, PdfBlock } from './types';

const BLOCK_ID = '3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
const ASSET_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const FIELD_ID = '11111111-2222-4ccc-8ddd-eeeeeeeeeeee';
const ANN_ID = '22222222-3333-4ccc-8ddd-eeeeeeeeeeee';

const validPayload = (blocks: unknown[]): unknown => ({ schemaVersion: 1, blocks });

function pdfData(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    assetId: ASSET_ID,
    title: 'Лекция 1',
    pageCount: 3,
    sourcePageIndices: null,
    initialPageIndex: 1,
    fields: [
      {
        id: FIELD_ID,
        pageIndex: 1,
        rect: { x: 10, y: 20, width: 100, height: 15 },
        fieldType: 'TEXT',
        name: 'Фамилия',
        required: true,
        value: 'Иванов',
      },
    ],
    annotations: [
      {
        id: ANN_ID,
        pageIndex: 0,
        type: 'PENCIL',
        color: '#000000',
        opacity: 1,
        width: 1.5,
        points: [
          { x: 1, y: 2 },
          { x: 3, y: 4 },
        ],
        sortOrder: 0,
        createdAt: 1700000000000,
      },
    ],
    ...overrides,
  };
}

function pdfBlockRaw(data: Record<string, unknown>): unknown {
  return { id: BLOCK_ID, type: 'PDF', version: 1, position: { x: 5, y: 6 }, data };
}

describe('PDF block — registry integration', () => {
  it('is a known lesson block type', () => {
    expect(isLessonBlockType('PDF')).toBe(true);
  });

  it('is registered with a factory and a renderer', () => {
    expect(getBlockDefinition('PDF')).toBeDefined();
    expect(getBlockDefinition('PDF')?.type).toBe('PDF');
  });

  it('createBlock(PDF) returns a fresh asset-less shell', () => {
    const block = createBlock('PDF');
    expect(block.type).toBe('PDF');
    expect(block.version).toBe(1);
    expect(block.data.assetId).toBe('');
    expect(block.data.fields).toEqual([]);
    expect(block.data.annotations).toEqual([]);
  });

  it('appears in the palette definitions (normal built-in block)', () => {
    expect(getPaletteDefinitions().some((def) => def.type === 'PDF')).toBe(true);
  });

  it('renders through the registry (placeholder, no bytes touched)', () => {
    const block = { ...createPdfBlock(), data: { ...createPdfBlock().data, assetId: ASSET_ID, title: 'T', pageCount: 2 } };
    expect(renderBlock(block)).not.toBeNull();
  });
});

describe('PDF block — deserialization', () => {
  it('loads a fully populated PDF block with position', () => {
    const doc = payloadToDocument(validPayload([pdfBlockRaw(pdfData())]));
    expect(doc?.blocks).toHaveLength(1);
    const block = doc?.blocks[0];
    expect(block?.type).toBe('PDF');
    expect(block?.position).toEqual({ x: 5, y: 6 });
    if (block?.type !== 'PDF') throw new Error('expected PDF block');
    expect(block.data.assetId).toBe(ASSET_ID);
    expect(block.data.title).toBe('Лекция 1');
    expect(block.data.pageCount).toBe(3);
    expect(block.data.initialPageIndex).toBe(1);
    expect(block.data.fields).toHaveLength(1);
    expect(block.data.annotations).toHaveLength(1);
  });

  it('drops a PDF block without a valid assetId (IMAGE precedent)', () => {
    const missing = pdfData();
    delete (missing as Record<string, unknown>).assetId;
    for (const data of [pdfData({ assetId: '' }), pdfData({ assetId: 'not-a-uuid' }), missing]) {
      const doc = payloadToDocument(validPayload([pdfBlockRaw(data)]));
      expect(doc?.blocks).toHaveLength(0);
    }
  });

  it('keeps valid entries and drops invalid fields/annotations (never invents)', () => {
    const doc = payloadToDocument(
      validPayload([
        pdfBlockRaw(
          pdfData({
            pageCount: 2,
            fields: [
              { id: FIELD_ID, pageIndex: 0, rect: { x: 1, y: 2, width: 10, height: 8 }, fieldType: 'TEXT', name: 'ok' },
              // stale page (removed after re-upload with fewer pages)
              { id: FIELD_ID, pageIndex: 5, rect: { x: 1, y: 2, width: 10, height: 8 }, fieldType: 'TEXT', name: 'stale' },
              // bad geometry
              { id: FIELD_ID, pageIndex: 0, rect: { x: 1, y: 2, width: 0, height: 8 }, fieldType: 'TEXT', name: 'flat' },
              // unknown field type
              { id: FIELD_ID, pageIndex: 0, rect: { x: 1, y: 2, width: 10, height: 8 }, fieldType: 'SIGNATURE', name: 'sig' },
              // bad id
              { id: 'nope', pageIndex: 0, rect: { x: 1, y: 2, width: 10, height: 8 }, fieldType: 'TEXT', name: 'noid' },
            ],
            annotations: [
              { id: ANN_ID, pageIndex: 1, type: 'TEXT_BOX', color: '#000', opacity: 1, text: 'hi', fontSize: 16, points: [{ x: 1, y: 2 }], sortOrder: 0, createdAt: 1 },
              // stale page annotation
              { id: ANN_ID, pageIndex: 9, type: 'TEXT_BOX', color: '#000', opacity: 1, text: 'stale', fontSize: 16, points: [{ x: 1, y: 2 }], sortOrder: 1, createdAt: 1 },
              // empty TEXT_BOX
              { id: ANN_ID, pageIndex: 0, type: 'TEXT_BOX', color: '#000', opacity: 1, text: '  ', fontSize: 16, points: [{ x: 1, y: 2 }], sortOrder: 2, createdAt: 1 },
            ],
          }),
        ),
      ]),
    );
    const block = doc?.blocks[0];
    if (block?.type !== 'PDF') throw new Error('expected PDF block');
    expect(block.data.fields.map((f) => f.name)).toEqual(['ok']);
    expect(block.data.annotations.map((a) => a.text)).toEqual(['hi']);
  });

  it('normalizes an out-of-range initialPageIndex to absent when pageCount is known', () => {
    const doc = payloadToDocument(validPayload([pdfBlockRaw(pdfData({ pageCount: 2, initialPageIndex: 7 }))]));
    const block = doc?.blocks[0];
    if (block?.type !== 'PDF') throw new Error('expected PDF block');
    expect(block.data.initialPageIndex).toBeUndefined();
  });

  it('keeps entries with unknown page count (asset not loaded yet)', () => {
    const data = pdfData({ pageCount: undefined, initialPageIndex: 4 });
    delete (data as Record<string, unknown>).pageCount;
    const doc = payloadToDocument(validPayload([pdfBlockRaw(data)]));
    const block = doc?.blocks[0];
    if (block?.type !== 'PDF') throw new Error('expected PDF block');
    expect(block.data.pageCount).toBeUndefined();
    expect(block.data.initialPageIndex).toBe(4);
    expect(block.data.fields).toHaveLength(1);
  });

  it('strips runtime-only properties by construction', () => {
    const doc = payloadToDocument(
      validPayload([
        pdfBlockRaw({
          ...pdfData(),
          pdfProxy: { numPages: 3 },
          blobUrl: 'blob:http://x',
          currentPageIndex: 2,
          zoom: 1.5,
          selectedFieldId: FIELD_ID,
          undoStack: [],
          loading: false,
        }),
      ]),
    );
    const block = doc?.blocks[0];
    if (block?.type !== 'PDF') throw new Error('expected PDF block');
    expect(block.data).toEqual({
      assetId: ASSET_ID,
      title: 'Лекция 1',
      pageCount: 3,
      initialPageIndex: 1,
      fields: [
        { id: FIELD_ID, pageIndex: 1, rect: { x: 10, y: 20, width: 100, height: 15 }, fieldType: 'TEXT', name: 'Фамилия', required: true, value: 'Иванов' },
      ],
      annotations: [
        { id: ANN_ID, pageIndex: 0, type: 'PENCIL', color: '#000000', opacity: 1, width: 1.5, points: [{ x: 1, y: 2 }, { x: 3, y: 4 }], sortOrder: 0, createdAt: 1700000000000 },
      ],
    });
  });

  it('truncates over-cap arrays instead of rejecting the block', () => {
    const fields = Array.from({ length: 1005 }, (_, i) => ({
      id: FIELD_ID, pageIndex: 0, rect: { x: i, y: 1, width: 5, height: 5 }, fieldType: 'TEXT', name: `f${i}`,
    }));
    const doc = payloadToDocument(validPayload([pdfBlockRaw(pdfData({ fields }))])); 
    const block = doc?.blocks[0];
    if (block?.type !== 'PDF') throw new Error('expected PDF block');
    expect(block.data.fields).toHaveLength(1000);
  });
});

describe('PDF block — serialization round-trip', () => {
  it('document → payload → document is stable', () => {
    const doc = payloadToDocument(validPayload([pdfBlockRaw(pdfData())]));
    expect(doc).not.toBeNull();
    const payload = documentToPayload(doc ?? { schemaVersion: 1, blocks: [] });
    expect(JSON.stringify(documentRoundTrip(doc ?? { schemaVersion: 1, blocks: [] }))).toBe(
      JSON.stringify(payloadToDocument(payload) ?? { schemaVersion: 1, blocks: [] }),
    );
    const reloaded = payloadToDocument(payload);
    expect(reloaded?.blocks).toHaveLength(1);
    expect(reloaded?.blocks[0]).toEqual(doc?.blocks[0]);
  });

  it('omits an asset-less shell from the payload (IMAGE/AUDIO precedent)', () => {
    const shell = createPdfBlock();
    const doc: EditorDocument = { schemaVersion: 1, blocks: [shell] };
    expect(documentToPayload(doc).blocks).toHaveLength(0);
    // …but a committed block is sent normally
    const committed: PdfBlock = { ...shell, data: { ...shell.data, assetId: ASSET_ID } };
    expect(documentToPayload({ schemaVersion: 1, blocks: [committed] }).blocks).toHaveLength(1);
  });

  it('legacy documents without PDF blocks deserialize exactly as before', () => {
    const doc = payloadToDocument(
      validPayload([{ id: BLOCK_ID, type: 'TEXT', version: 1, data: { children: [] } }]),
    );
    expect(doc).toEqual({ schemaVersion: 1, blocks: [{ id: BLOCK_ID, type: 'TEXT', version: 1, position: { x: 160, y: 120 }, data: { children: [] } }] });
  });
});

describe('PDF block — duplication semantics', () => {
  it('cloneBlock deep-clones PDF authoring state (no shared references)', () => {
    const doc = payloadToDocument(validPayload([pdfBlockRaw(pdfData({ sourcePageIndices: [0, 2] }))]));
    const source = doc?.blocks[0];
    if (source?.type !== 'PDF') throw new Error('expected PDF block');
    const copy = cloneBlock({ ...source, id: 'copy-id' });

    // Asset reference is preserved (bytes are NOT duplicated — reference only).
    expect(copy.data.assetId).toBe(ASSET_ID);
    // Mutating the copy leaves the original untouched at every level.
    copy.data.fields[0].name = 'CHANGED';
    copy.data.fields[0].rect.x = 999;
    copy.data.annotations[0].points = [{ x: 9, y: 9 }];
    copy.data.annotations[0].rects = [{ x: 1, y: 1, width: 2, height: 2 }];
    copy.data.sourcePageIndices?.push(1);
    copy.data.title = 'CHANGED';

    expect(source.data.fields[0].name).toBe('Фамилия');
    expect(source.data.fields[0].rect.x).toBe(10);
    expect(source.data.annotations[0].points).toEqual([{ x: 1, y: 2 }, { x: 3, y: 4 }]);
    expect(source.data.annotations[0].rects).toBeUndefined();
    expect(source.data.sourcePageIndices).toEqual([0, 2]);
    expect(source.data.title).toBe('Лекция 1');
  });
});

describe('PDF block — meaningful content', () => {
  it('counts a committed PDF block as meaningful, an empty shell as not', () => {
    const shell = createPdfBlock();
    expect(countMeaningfulBlocks({ schemaVersion: 1, blocks: [shell] })).toBe(0);
    const committed: PdfBlock = { ...shell, data: { ...shell.data, assetId: ASSET_ID } };
    expect(countMeaningfulBlocks({ schemaVersion: 1, blocks: [committed, createTextBlock([])] })).toBe(1);
  });
});
