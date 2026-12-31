import { describe, expect, it } from 'vitest';
import {
  payloadToDocument,
  documentToPayload,
  documentRoundTrip,
  createTextBlock,
  createHeadingBlock,
  createMathBlock,
  createDividerBlock,
  createYoutubeBlock,
  createImageBlock,
  createFileBlock,
  createQuoteBlock,
  createCalloutBlock,
  createActivityReferenceBlock,
  createBlockId,
  cloneBlock,
  cloneBlockData,
  countMeaningfulBlocks,
  isLessonBlockType,
} from './adapters';
import type { EditorDocument, LessonBlock } from './types';

const UUID = '3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f';

const validPayload = (blocks: unknown[]): unknown => ({ schemaVersion: 1, blocks });

describe('isLessonBlockType — runtime type guard', () => {
  it('accepts every literal of the closed union', () => {
    for (const type of ['TEXT', 'MATH', 'IMAGE', 'EXCALIDRAW', 'CALCULATOR']) {
      expect(isLessonBlockType(type)).toBe(true);
    }
  });

  it('rejects unknown strings and empty input', () => {
    expect(isLessonBlockType('NO_SUCH_TYPE')).toBe(false);
    expect(isLessonBlockType('')).toBe(false);
  });

  it('rejects case/whitespace variants (exact-literal match)', () => {
    expect(isLessonBlockType('text')).toBe(false);
    expect(isLessonBlockType(' TEXT ')).toBe(false);
  });
});

describe('payloadToDocument', () => {
  it('returns null for non-object payloads', () => {
    expect(payloadToDocument(null)).toBeNull();
    expect(payloadToDocument('x')).toBeNull();
    expect(payloadToDocument({})).toBeNull();
  });

  it('drops unknown block types, keeps valid ones — including non-string like inputs', () => {
    const doc = payloadToDocument(
      validPayload([
        { id: UUID, type: 'TEXT', version: 1, data: { children: [] } },
        { id: UUID, type: 'BOGUS', version: 1, data: {} },
        { id: UUID, type: 'NO_SUCH_TYPE', version: 1, data: {} },
        { id: UUID, type: '', version: 1, data: {} },
        { id: UUID, type: 42, version: 1, data: {} },
        { id: UUID, version: 1, data: {} },
      ]),
    );
    expect(doc?.blocks).toHaveLength(1);
    expect(doc?.blocks[0]?.type).toBe('TEXT');
  });

  it('strips non-http(s) link urls', () => {
    const doc = payloadToDocument(
      validPayload([
        {
          id: UUID,
          type: 'TEXT',
          version: 1,
          data: {
            children: [
              { type: 'link', url: 'javascript:alert(1)', children: [{ type: 'text', text: 'x' }] },
              { type: 'link', url: 'https://ok.example', children: [{ type: 'text', text: 'ok' }] },
            ],
          },
        },
      ]),
    );
    const children = (doc?.blocks[0] as { data: { children: unknown[] } } | undefined)?.data.children ?? [];
    expect(children).toHaveLength(1);
    expect(children[0]).toMatchObject({ type: 'link', url: 'https://ok.example' });
  });

  it('normalizes unknown marks away', () => {
    const doc = payloadToDocument(
      validPayload([
        {
          id: UUID,
          type: 'TEXT',
          version: 1,
          data: {
            children: [{ type: 'text', text: 'привет', marks: ['bold', 'neon', 'inlineCode'] }],
          },
        },
      ]),
    );
    const first = (doc?.blocks[0] as { data: { children: { marks?: string[] }[] } } | undefined)?.data.children[0];
    expect(first?.marks).toEqual(['bold', 'inlineCode']);
  });

  it('preserves canonical object marks (textColor/fontSize) through load', () => {
    const doc = payloadToDocument(
      validPayload([
        {
          id: UUID,
          type: 'TEXT',
          version: 1,
          data: {
            children: [
              {
                type: 'text',
                text: 'важный',
                marks: ['bold', { type: 'fontSize', value: 24 }, { type: 'textColor', color: '#ff5733' }],
              },
            ],
          },
        },
      ]),
    );
    const first = (doc?.blocks[0] as { data: { children: { marks?: unknown[] }[] } } | undefined)?.data.children[0];
    expect(first?.marks).toEqual([
      'bold',
      { type: 'textColor', color: '#ff5733' },
      { type: 'fontSize', value: 24 },
    ]);
  });

  it('drops invalid object marks on load (bad color / px string / decimal)', () => {
    const doc = payloadToDocument(
      validPayload([
        {
          id: UUID,
          type: 'TEXT',
          version: 1,
          data: {
            children: [
              {
                type: 'text',
                text: 'x',
                marks: [
                  { type: 'textColor', color: 'red' },
                  { type: 'fontSize', value: '24px' },
                  { type: 'fontSize', value: 24.5 },
                ],
              },
            ],
          },
        },
      ]),
    );
    const first = (doc?.blocks[0] as { data: { children: { marks?: unknown[] }[] } } | undefined)?.data.children[0];
    expect(first?.marks).toBeUndefined();
  });

  it('round trips object marks verbatim through documentToPayload', () => {
    const doc: EditorDocument = {
      schemaVersion: 1,
      blocks: [
        createTextBlock([
          {
            type: 'paragraph',
            children: [
              { type: 'text', text: 'важный текст', marks: ['bold', { type: 'textColor', color: '#ff5733' }] },
            ],
          },
        ]),
      ],
    };
    const payload = documentToPayload(doc);
    const child = (payload.blocks[0] as { data: { children: { children: { marks?: unknown[] }[] }[] } }).data
      .children[0] as { children: { marks?: unknown[] }[] };
    expect(child.children[0]?.marks).toEqual(['bold', { type: 'textColor', color: '#ff5733' }]);
  });

  it('requires a valid UUID assetId for IMAGE/FILE blocks', () => {
    const doc = payloadToDocument(
      validPayload([
        { id: UUID, type: 'IMAGE', version: 1, data: { assetId: 'not-a-uuid' } },
        { id: UUID, type: 'FILE', version: 1, data: { assetId: UUID } },
      ]),
    );
    expect(doc?.blocks).toHaveLength(1);
    expect(doc?.blocks[0]?.type).toBe('FILE');
  });

  it('preserves a valid IMAGE width through load and payload', () => {
    const doc = payloadToDocument(
      validPayload([{ id: UUID, type: 'IMAGE', version: 1, data: { assetId: UUID, width: 640 } }]),
    );
    expect((doc?.blocks[0] as { data: { width?: number } }).data.width).toBe(640);
    const payload = documentToPayload(doc ?? { schemaVersion: 1, blocks: [] });
    expect((payload.blocks[0] as { data: { width?: number } }).data.width).toBe(640);
  });

  it('clamps an out-of-range IMAGE width and drops non-numeric width', () => {
    const doc = payloadToDocument(
      validPayload([
        { id: UUID, type: 'IMAGE', version: 1, data: { assetId: UUID, width: 99999 } },
        { id: '4f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f', type: 'IMAGE', version: 1, data: { assetId: UUID, width: 'huge' } },
      ]),
    );
    expect((doc?.blocks[0] as { data: { width?: number } }).data.width).toBe(4000);
    expect((doc?.blocks[1] as { data: { width?: number } }).data.width).toBeUndefined();
  });

  it('caps 128 blocks', () => {
    const blocks = Array.from({ length: 200 }, () => ({ id: UUID, type: 'DIVIDER', version: 1, data: {} }));
    const doc = payloadToDocument(validPayload(blocks));
    expect(doc?.blocks).toHaveLength(128);
  });

  it('normalizes heading level into 1..6', () => {
    const doc = payloadToDocument(
      validPayload([{ id: UUID, type: 'HEADING', version: 1, data: { level: 99, children: [] } }]),
    );
    expect((doc?.blocks[0] as { data: { level: number } }).data.level).toBe(6);
  });
});

describe('documentToPayload / round trip', () => {
  it('serializes an empty heading with a blank marker (schema minItems 1)', () => {
    const doc: EditorDocument = { schemaVersion: 1, blocks: [createHeadingBlock()] };
    const payload = documentToPayload(doc);
    const heading = payload.blocks[0] as { data: { children: { text: string }[] } };
    expect(heading.data.children).toEqual([{ type: 'text', text: ' ' }]);
  });

  it('serializes empty latex with a blank marker (schema minLength 1)', () => {
    const doc: EditorDocument = { schemaVersion: 1, blocks: [createMathBlock()] };
    const payload = documentToPayload(doc);
    expect((payload.blocks[0] as { data: { latex: string } }).data.latex).toBe(' ');
  });

  it('round trips a mixed document through the payload', () => {
    const doc: EditorDocument = {
      schemaVersion: 1,
      blocks: [
        createTextBlock([{ type: 'paragraph', children: [{ type: 'text', text: 'Строка' }] }]),
        createHeadingBlock(3),
        createDividerBlock(),
        {
          ...createYoutubeBlock(),
          data: {
            url: 'https://youtu.be/abcde-foo',
            videoId: 'abcde-foo',
            title: 'Учебное видео',
            startTime: 30,
            aspectRatio: '16:9',
            width: 640,
            height: 360,
            controls: true,
            allowFullscreen: true,
          },
        },
      ],
    };
    const roundTripped = documentRoundTrip(doc);
    expect(roundTripped.blocks).toHaveLength(4);
    expect(JSON.stringify(documentToPayload(roundTripped))).toBe(JSON.stringify(documentToPayload(doc)));
  });

  it('strips blank markers on load', () => {
    const doc: EditorDocument = { schemaVersion: 1, blocks: [createHeadingBlock()] };
    const roundTripped = documentRoundTrip(doc);
    const heading = roundTripped.blocks[0] as { data: { children: { text: string }[] } };
    expect(heading.data.children).toEqual([]);
  });
});

describe('factories', () => {
  it('creates unique block ids', () => {
    expect(createBlockId()).not.toBe(createBlockId());
    expect(createBlockId()).toMatch(/^[0-9a-f-]{36}$/i);
  });

  it('creates valid blocks with correct types and versions', () => {
    expect(createTextBlock().type).toBe('TEXT');
    expect(createHeadingBlock(6).data.level).toBe(6);
    expect(createImageBlock().type).toBe('IMAGE');
    expect(createFileBlock().data.assetId).toBe('');
  });
});

describe('cloneBlock / cloneBlockData', () => {
  it('recreates nested paragraph + inline nodes (TEXT)', () => {
    const source = createTextBlock([
      { type: 'paragraph', children: [{ type: 'text', text: 'a', marks: ['bold'] }] },
      { type: 'text', text: 'b' },
      { type: 'link', url: 'https://x.test', children: [{ type: 'text', text: 'c' }] },
    ]) as LessonBlock;
    const copy = cloneBlock(source);
    expect(copy).not.toBe(source);
    expect(copy.id).toBe(source.id);
    expect(copy.data).not.toBe(source.data);
    const data = copy.data as { children: unknown[] };
    const sourceData = source.data as { children: unknown[] };
    expect(data.children).not.toBe(sourceData.children);
    expect(data.children[0]).not.toBe(sourceData.children[0]);
    expect(data.children[0]).toEqual(sourceData.children[0]);
    const sourceParagraph = sourceData.children[0] as { children: { marks?: unknown[] }[] };
    const copyParagraph = data.children[0] as { children: { marks?: unknown[] }[] };
    expect(copyParagraph.children[0]).not.toBe(sourceParagraph.children[0]);
    expect(copyParagraph.children[0].marks).not.toBe(sourceParagraph.children[0].marks);
    expect(copyParagraph.children[0].marks).toEqual(['bold']);
    const copyLink = data.children[2] as { children: unknown[] };
    const sourceLink = sourceData.children[2] as { children: unknown[] };
    expect(copyLink.children).not.toBe(sourceLink.children);
  });

  it('cloneBlockData returns an independent tree for every block type', () => {
    const blocks: LessonBlock[] = [
      createTextBlock([{ type: 'text', text: 'x' }]),
      createHeadingBlock(2),
      createQuoteBlock(),
      createCalloutBlock(),
      createDividerBlock(),
      createMathBlock(),
      createYoutubeBlock(),
      createImageBlock(),
      createFileBlock(),
    ];
    for (const block of blocks) {
      const data = cloneBlockData(block);
      expect(data).toEqual(block.data);
      expect(data).not.toBe(block.data);
      if (Array.isArray(data)) throw new Error('data must stay an object');
      for (const value of Object.values(data)) {
        expect(value).not.toBe(
          block.data[value as keyof typeof block.data],
        );
      }
    }
  });

  it('cloneBlock keeps the source untouched', () => {
    const source = createTextBlock([{ type: 'paragraph', children: [{ type: 'text', text: 'original' }] }]);
    const copy = cloneBlock(source);
    (copy.data as { children: { children: { text: string }[] }[] }).children[0]!.children[0]!.text = 'mutated';
    expect((source.data as { children: { children: { text: string }[] }[] }).children[0]!.children[0]!.text).toBe(
      'original',
    );
  });
});

describe('countMeaningfulBlocks', () => {
  it('counts only blocks with meaningful content', () => {
    const doc: EditorDocument = {
      schemaVersion: 1,
      blocks: [createDividerBlock(), createTextBlock(), createHeadingBlock()],
    };
    expect(countMeaningfulBlocks(doc)).toBe(0);
    const withContent = documentRoundTrip({
      schemaVersion: 1,
      blocks: [
        createTextBlock([{ type: 'text', text: 'слово' }]),
        createDividerBlock(),
        { ...createMathBlock(), data: { latex: 'x^2' } },
      ],
    });
    expect(countMeaningfulBlocks(withContent)).toBe(2);
  });
});

describe('ACTIVITY_REFERENCE block', () => {
  it('isLessonBlockType accepts ACTIVITY_REFERENCE', () => {
    expect(isLessonBlockType('ACTIVITY_REFERENCE')).toBe(true);
  });

  it('payloadToDocument loads a valid ACTIVITY_REFERENCE block', () => {
    const doc = payloadToDocument(
      validPayload([
        {
          id: UUID,
          type: 'ACTIVITY_REFERENCE',
          version: 1,
          data: { activityId: 42 },
        },
      ]),
    );
    expect(doc?.blocks).toHaveLength(1);
    const block = doc?.blocks[0];
    expect(block?.type).toBe('ACTIVITY_REFERENCE');
    if (block?.type === 'ACTIVITY_REFERENCE') {
      expect(block.data.activityId).toBe(42);
    }
  });

  it('payloadToDocument drops ACTIVITY_REFERENCE with invalid activityId', () => {
    const doc = payloadToDocument(
      validPayload([
        { id: UUID, type: 'ACTIVITY_REFERENCE', version: 1, data: { activityId: 0 } },
        { id: UUID, type: 'ACTIVITY_REFERENCE', version: 1, data: {} },
        { id: UUID, type: 'ACTIVITY_REFERENCE', version: 1, data: { activityId: -1 } },
      ]),
    );
    expect(doc?.blocks).toHaveLength(0);
  });

  it('documentToPayload serializes ACTIVITY_REFERENCE with only activityId', () => {
    const block = createActivityReferenceBlock(42);
    const doc: EditorDocument = { schemaVersion: 1, blocks: [block] };
    const payload = documentToPayload(doc);
    expect(payload.blocks).toHaveLength(1);
    const serialized = payload.blocks[0];
    expect(serialized.type).toBe('ACTIVITY_REFERENCE');
    if (serialized.type === 'ACTIVITY_REFERENCE') {
      expect(serialized.data.activityId).toBe(42);
    }
  });

  it('documentRoundTrip preserves ACTIVITY_REFERENCE activityId', () => {
    const block = createActivityReferenceBlock(99);
    const doc: EditorDocument = { schemaVersion: 1, blocks: [block] };
    const roundTripped = documentRoundTrip(doc);
    expect(roundTripped.blocks).toHaveLength(1);
    const rtBlock = roundTripped.blocks[0];
    expect(rtBlock.type).toBe('ACTIVITY_REFERENCE');
    if (rtBlock.type === 'ACTIVITY_REFERENCE') {
      expect(rtBlock.data.activityId).toBe(99);
    }
  });

  it('cloneBlockData returns independent copy for ACTIVITY_REFERENCE', () => {
    const block = createActivityReferenceBlock(1);
    const cloned = cloneBlockData(block);
    expect(cloned).toEqual(block.data);
    expect(cloned).not.toBe(block.data);
  });

  it('countMeaningfulBlocks counts ACTIVITY_REFERENCE with valid activityId', () => {
    const block = createActivityReferenceBlock(1);
    const emptyBlock = createActivityReferenceBlock(0);
    const doc: EditorDocument = { schemaVersion: 1, blocks: [block, emptyBlock] };
    expect(countMeaningfulBlocks(doc)).toBe(1);
  });
});

describe('TEXT inline-answer (Cloze) serialization', () => {
  it('documentRoundTrip preserves inline-answer nodes and blanks map', () => {
    const doc: EditorDocument = {
      schemaVersion: 1,
      blocks: [
        {
          id: UUID,
          type: 'TEXT',
          version: 1,
          position: { x: 0, y: 0 },
          data: {
            children: [
              {
                type: 'paragraph',
                children: [
                  { type: 'text', text: 'My name is ' },
                  { type: 'inline-answer', id: 'blank_1', answerType: 'TEXT' },
                ],
              },
              {
                type: 'list',
                ordered: false,
                items: [
                  {
                    type: 'list-item',
                    children: [
                      {
                        type: 'paragraph',
                        children: [{ type: 'inline-answer', id: 'answer_2', answerType: 'NUMBER' }],
                      },
                    ],
                  },
                ],
              },
            ],
            blanks: {
              blank_1: { id: 'blank_1', answers: ['Anna'], caseSensitive: false },
              answer_2: { id: 'answer_2', answers: ['42'] },
            },
          },
        },
      ],
    };

    const roundTripped = documentRoundTrip(doc);
    const block = roundTripped.blocks[0];
    expect(block?.type).toBe('TEXT');
    if (block?.type !== 'TEXT') return;
    const paragraph = block.data.children[0];
    expect(paragraph).toMatchObject({
      type: 'paragraph',
      children: [
        { type: 'text', text: 'My name is ' },
        { type: 'inline-answer', id: 'blank_1', answerType: 'TEXT' },
      ],
    });
    const list = block.data.children[1];
    expect(list).toMatchObject({
      type: 'list',
      items: [
        {
          type: 'list-item',
          children: [
            {
              type: 'paragraph',
              children: [{ type: 'inline-answer', id: 'answer_2', answerType: 'NUMBER' }],
            },
          ],
        },
      ],
    });
    expect(block.data.blanks).toEqual({
      blank_1: { id: 'blank_1', answers: ['Anna'], caseSensitive: false },
      answer_2: { id: 'answer_2', answers: ['42'] },
    });
  });
});
