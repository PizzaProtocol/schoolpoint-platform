import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mapLessonToExportDocument } from './lessonMapper';
import type { LessonBlock } from '../../lesson-editor/model/types';

vi.mock('../assetResolver', () => ({
  resolveAssetToDataUrl: vi.fn(async (ref: string) => {
    if (!ref) return '';
    return `data:image/png;base64,MOCKED_${ref}`;
  }),
}));

function baseBlock(
  overrides: { type: LessonBlock['type']; data: LessonBlock['data']; id?: string },
): LessonBlock {
  return {
    ...overrides,
    id: overrides.id ?? 'block-1',
    version: 1 as const,
    position: { x: 0, y: 0 },
  } as LessonBlock;
}

describe('lessonMapper', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('maps empty blocks to lesson document', async () => {
    const doc = await mapLessonToExportDocument('Lesson', []);
    expect(doc.kind).toBe('lesson');
    expect(doc.title).toBe('Lesson');
    expect(doc.blocks).toHaveLength(0);
  });

  // ── TEXT block ──────────────────────────────────────────────────────

  it('maps TEXT block with paragraph children', async () => {
    const block = baseBlock({
      type: 'TEXT' as const,
      data: {
        children: [
          { type: 'paragraph' as const, children: [
            { type: 'text' as const, text: 'Hello world' },
          ]},
        ],
      },
    });
    const doc = await mapLessonToExportDocument('T', [block]);

    expect(doc.blocks).toHaveLength(1);
    const b = doc.blocks[0];
    expect(b.type).toBe('text');
    if (b.type === 'text') {
      expect(b.children).toHaveLength(1);
      expect(b.children[0]).toEqual({ type: 'paragraph', children: [{ type: 'text', text: 'Hello world' }] });
    }
  });

  it('TEXT block: empty paragraph gets empty text child', async () => {
    const block = baseBlock({
      type: 'TEXT' as const,
      data: { children: [{ type: 'paragraph' as const, children: [] }] },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    const b = doc.blocks[0];
    if (b.type === 'text') {
      expect(b.children).toHaveLength(1);
      expect(b.children[0]).toEqual({ type: 'paragraph', children: [{ type: 'text', text: '' }] });
    }
  });

  // ── HEADING block ───────────────────────────────────────────────────

  it('maps HEADING block with level and inline children', async () => {
    const block = baseBlock({
      type: 'HEADING' as const,
      data: {
        level: 2 as const,
        children: [{ type: 'text' as const, text: 'Title' }],
      },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    const b = doc.blocks[0];
    expect(b.type).toBe('heading');
    if (b.type === 'heading') {
      expect(b.level).toBe(2);
      expect(b.children).toHaveLength(1);
      expect(b.children[0]).toEqual({ type: 'text', text: 'Title' });
    }
  });

  // ── QUOTE block ─────────────────────────────────────────────────────

  it('maps QUOTE block with paragraph children', async () => {
    const block = baseBlock({
      type: 'QUOTE' as const,
      data: {
        children: [{ type: 'paragraph' as const, children: [
          { type: 'text' as const, text: 'Famous quote' },
        ]}],
      },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    const b = doc.blocks[0];
    expect(b.type).toBe('quote');
    if (b.type === 'quote') {
      expect(b.children).toHaveLength(1);
    }
  });

  // ── CALLOUT block ───────────────────────────────────────────────────

  it('maps CALLOUT block with variant and icon', async () => {
    const block = baseBlock({
      type: 'CALLOUT' as const,
      data: {
        variant: 'idea' as const,
        children: [{ type: 'paragraph' as const, children: [
          { type: 'text' as const, text: 'Important idea' },
        ]}],
      },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    const b = doc.blocks[0];
    expect(b.type).toBe('callout');
    if (b.type === 'callout') {
      expect(b.variant).toBe('idea');
      expect(b.label).toBe('Идея');
      expect(b.iconDataUrl).toContain('MOCKED_');
      expect(b.children).toHaveLength(1);
    }
  });

  // ── DIVIDER block ───────────────────────────────────────────────────

  it('maps DIVIDER block', async () => {
    const block = baseBlock({
      type: 'DIVIDER' as const,
      data: {} as never,
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    expect(doc.blocks[0]).toEqual({ type: 'divider', id: 'block-1' });
  });

  // ── MATH block ──────────────────────────────────────────────────────

  it('maps MATH block with latex', async () => {
    const block = baseBlock({
      type: 'MATH' as const,
      data: { latex: 'E = mc^2' },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    const b = doc.blocks[0];
    expect(b.type).toBe('math');
    if (b.type === 'math') {
      expect(b.latex).toBe('E = mc^2');
    }
  });

  // ── YOUTUBE block ───────────────────────────────────────────────────

  it('maps YOUTUBE block with url and videoId', async () => {
    const block = baseBlock({
      type: 'YOUTUBE' as const,
      data: {
        url: 'https://www.youtube.com/watch?v=abc123',
        videoId: 'abc123',
        title: 'Видео',
        aspectRatio: '16:9',
        width: 640,
        height: 360,
      },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    const b = doc.blocks[0];
    expect(b.type).toBe('youtube');
    if (b.type === 'youtube') {
      expect(b.url).toBe('https://www.youtube.com/watch?v=abc123');
      expect(b.videoId).toBe('abc123');
    }
  });

  // ── IMAGE block ─────────────────────────────────────────────────────

  it('maps IMAGE block and resolves asset', async () => {
    const block = baseBlock({
      type: 'IMAGE' as const,
      data: { assetId: 'uuid-asset-1', alt: 'Photo', caption: 'Caption' },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    const b = doc.blocks[0];
    expect(b.type).toBe('image');
    if (b.type === 'image') {
      expect(b.src).toContain('MOCKED_uuid-asset-1');
      expect(b.alt).toBe('Photo');
      expect(b.caption).toBe('Caption');
    }
  });

  // ── FILE block ──────────────────────────────────────────────────────

  it('maps FILE block with title', async () => {
    const block = baseBlock({
      type: 'FILE' as const,
      data: { assetId: 'uuid-file-1', title: 'Document.pdf' },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    const b = doc.blocks[0];
    expect(b.type).toBe('file');
    if (b.type === 'file') {
      expect(b.title).toBe('Document.pdf');
    }
  });

  it('FILE block: missing title defaults to "Файл"', async () => {
    const block = baseBlock({
      type: 'FILE' as const,
      data: { assetId: 'uuid-file-2' },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    const b = doc.blocks[0];
    if (b.type === 'file') {
      expect(b.title).toBe('Файл');
    }
  });

  // ── Unsupported block types ─────────────────────────────────────────

  it('DRAWING block returns null (unsupported)', async () => {
    const block = baseBlock({
      type: 'DRAWING' as const,
      data: { strokes: [] },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    expect(doc.blocks).toHaveLength(0);
  });

  it('EXCALIDRAW block returns null (unsupported)', async () => {
    const block = baseBlock({
      type: 'EXCALIDRAW' as const,
      data: {} as never,
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    expect(doc.blocks).toHaveLength(0);
  });

  it('CALCULATOR block returns null (unsupported)', async () => {
    const block = baseBlock({
      type: 'CALCULATOR' as const,
      data: {} as never,
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    expect(doc.blocks).toHaveLength(0);
  });

  it('ACTIVITY_REFERENCE block returns null (unsupported)', async () => {
    const block = baseBlock({
      type: 'ACTIVITY_REFERENCE' as const,
      data: { activityId: 42 },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    expect(doc.blocks).toHaveLength(0);
  });

  it('QUESTION_REFERENCE block returns null (unsupported)', async () => {
    const block = baseBlock({
      type: 'QUESTION_REFERENCE' as const,
      data: { activityId: 1, questionId: 'q-1' },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    expect(doc.blocks).toHaveLength(0);
  });

  it('EPUB block returns null (unsupported — book export out of scope, like PDF/AUDIO)', async () => {
    const block = baseBlock({
      type: 'EPUB' as const,
      data: { assetId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', title: 'book.epub' },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    expect(doc.blocks).toHaveLength(0);
  });

  // ── Inline nodes ────────────────────────────────────────────────────

  it('maps text inline node', async () => {
    const block = baseBlock({
      type: 'TEXT' as const,
      data: {
        children: [{ type: 'paragraph' as const, children: [
          { type: 'text' as const, text: 'Plain text' },
        ]}],
      },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    const b = doc.blocks[0];
    if (b.type === 'text') {
      const paragraph = b.children[0];
      if (paragraph.type === 'paragraph') {
        expect(paragraph.children[0]).toEqual({ type: 'text', text: 'Plain text' });
      }
    }
  });

  it('maps link inline node with children', async () => {
    const block = baseBlock({
      type: 'TEXT' as const,
      data: {
        children: [{ type: 'paragraph' as const, children: [
          { type: 'link' as const, url: 'https://example.com', children: [
            { type: 'text' as const, text: 'Click here' },
          ]},
        ]}],
      },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    const b = doc.blocks[0];
    if (b.type === 'text') {
      const paragraph = b.children[0];
      if (paragraph.type === 'paragraph') {
        expect(paragraph.children[0]).toEqual({
          type: 'link', url: 'https://example.com',
          children: [{ type: 'text', text: 'Click here' }],
        });
      }
    }
  });

  it('maps inline-answer to placeholder text', async () => {
    const block = baseBlock({
      type: 'TEXT' as const,
      data: {
        children: [{ type: 'paragraph' as const, children: [
          { type: 'text' as const, text: 'Capital: ' },
          { type: 'inline-answer' as const, id: 'answer_1', answerType: 'TEXT' as const },
        ]}],
      },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    const b = doc.blocks[0];
    if (b.type === 'text') {
      const paragraph = b.children[0];
      if (paragraph.type === 'paragraph') {
        expect(paragraph.children).toHaveLength(2);
        expect(paragraph.children[1]).toEqual({ type: 'text', text: '___' });
      }
    }
  });

  it('maps inline-highlight to label text', async () => {
    const block = baseBlock({
      type: 'TEXT' as const,
      data: {
        children: [{ type: 'paragraph' as const, children: [
          { type: 'inline-highlight' as const, id: 'h-1', variant: 'idea' as const, children: [] },
        ]}],
      },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    const b = doc.blocks[0];
    if (b.type === 'text') {
      const paragraph = b.children[0];
      if (paragraph.type === 'paragraph') {
        expect(paragraph.children[0]).toEqual({ type: 'text', text: '[idea] ' });
      }
    }
  });

  it('maps inline-icon to label text', async () => {
    const block = baseBlock({
      type: 'TEXT' as const,
      data: {
        children: [{ type: 'paragraph' as const, children: [
          { type: 'inline-icon' as const, id: 'ic-1', iconId: 'lightbulb' },
        ]}],
      },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    const b = doc.blocks[0];
    if (b.type === 'text') {
      const paragraph = b.children[0];
      if (paragraph.type === 'paragraph') {
        expect(paragraph.children[0]).toEqual({ type: 'text', text: 'Лампочка' });
      }
    }
  });

  // ── Inline marks ────────────────────────────────────────────────────

  it('maps bold mark', async () => {
    const block = baseBlock({
      type: 'TEXT' as const,
      data: {
        children: [{ type: 'paragraph' as const, children: [
          { type: 'text' as const, text: 'Bold', marks: ['bold'] },
        ]}],
      },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    const b = doc.blocks[0];
    if (b.type === 'text') {
      const paragraph = b.children[0];
      if (paragraph.type === 'paragraph') {
        expect(paragraph.children[0]).toEqual({ type: 'text', text: 'Bold', marks: ['bold'] });
      }
    }
  });

  it('maps textColor mark', async () => {
    const block = baseBlock({
      type: 'TEXT' as const,
      data: {
        children: [{ type: 'paragraph' as const, children: [
          { type: 'text' as const, text: 'Red', marks: [{ type: 'textColor', color: '#FF0000' }] },
        ]}],
      },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    const b = doc.blocks[0];
    if (b.type === 'text') {
      const paragraph = b.children[0];
      if (paragraph.type === 'paragraph') {
        expect(paragraph.children[0]).toEqual({ type: 'text', text: 'Red', marks: [{ type: 'textColor', color: '#FF0000' }] });
      }
    }
  });

  it('maps fontSize mark', async () => {
    const block = baseBlock({
      type: 'TEXT' as const,
      data: {
        children: [{ type: 'paragraph' as const, children: [
          { type: 'text' as const, text: 'Big', marks: [{ type: 'fontSize', value: 24 }] },
        ]}],
      },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    const b = doc.blocks[0];
    if (b.type === 'text') {
      const paragraph = b.children[0];
      if (paragraph.type === 'paragraph') {
        expect(paragraph.children[0]).toEqual({ type: 'text', text: 'Big', marks: [{ type: 'fontSize', value: 24 }] });
      }
    }
  });

  it('drops unknown mark types', async () => {
    const block = baseBlock({
      type: 'TEXT' as const,
      data: {
        children: [{ type: 'paragraph' as const, children: [
          { type: 'text' as const, text: 'X', marks: ['unknownMark' as never] },
        ]}],
      },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    const b = doc.blocks[0];
    if (b.type === 'text') {
      const paragraph = b.children[0];
      if (paragraph.type === 'paragraph') {
        expect(paragraph.children[0]).toEqual({ type: 'text', text: 'X' });
      }
    }
  });

  // ── BlockChildNode: direct inline node (not paragraph) ──────────────

  it('BlockChildNode: bare inline node mapped via mapInlineNode', async () => {
    const block = baseBlock({
      type: 'TEXT' as const,
      data: {
        children: [
          { type: 'text' as const, text: 'Direct inline' },
        ],
      },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    const b = doc.blocks[0];
    if (b.type === 'text') {
      // Bare inline node goes through mapInlineNode → mapTextNode
      expect(b.children).toHaveLength(1);
      expect(b.children[0]).toEqual({ type: 'text', text: 'Direct inline' });
    }
  });

  // ── Empty content ───────────────────────────────────────────────────

  it('TEXT block with empty children array', async () => {
    const block = baseBlock({
      type: 'TEXT' as const,
      data: { children: [] },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    const b = doc.blocks[0];
    if (b.type === 'text') {
      expect(b.children).toHaveLength(0);
    }
  });

  it('HEADING block with empty children', async () => {
    const block = baseBlock({
      type: 'HEADING' as const,
      data: { level: 1 as const, children: [] },
    });
    const doc = await mapLessonToExportDocument('T', [block]);
    const b = doc.blocks[0];
    if (b.type === 'heading') {
      expect(b.children).toHaveLength(0);
    }
  });

  // ── Multiple blocks ─────────────────────────────────────────────────

  it('preserves block order', async () => {
    const blocks: LessonBlock[] = [
      baseBlock({ type: 'TEXT' as const, data: { children: [{ type: 'paragraph' as const, children: [{ type: 'text' as const, text: 'First' }] }] } }),
      baseBlock({ id: 'b-2', type: 'HEADING' as const, data: { level: 1 as const, children: [{ type: 'text' as const, text: 'Second' }] } }),
      baseBlock({ id: 'b-3', type: 'MATH' as const, data: { latex: 'x+y' } }),
    ];
    const doc = await mapLessonToExportDocument('T', blocks);

    expect(doc.blocks).toHaveLength(3);
    expect(doc.blocks[0].type).toBe('text');
    expect(doc.blocks[1].type).toBe('heading');
    expect(doc.blocks[2].type).toBe('math');
  });

  // ── mixed supported and unsupported ─────────────────────────────────

  it('supported blocks appear, unsupported are skipped', async () => {
    const blocks: LessonBlock[] = [
      baseBlock({ type: 'TEXT' as const, data: { children: [{ type: 'paragraph' as const, children: [{ type: 'text' as const, text: 'A' }] }] } }),
      baseBlock({ id: 'b-2', type: 'DRAWING' as const, data: { strokes: [] } }),
      baseBlock({ id: 'b-3', type: 'MATH' as const, data: { latex: '1+1' } }),
    ];
    const doc = await mapLessonToExportDocument('T', blocks);

    expect(doc.blocks).toHaveLength(2);
    expect(doc.blocks[0].type).toBe('text');
    expect(doc.blocks[1].type).toBe('math');
  });
});
