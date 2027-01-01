import { describe, it, expect } from 'vitest';
import {
  moveBlock,
  moveFlowSegment,
  reorderBlocks,
  splitBlockFlow,
} from './blockOrder';

interface TestBlock {
  id: string;
  type: string;
  data?: Record<string, unknown>;
}

const blocks: TestBlock[] = [
  { id: 'text-1', type: 'TEXT', data: { value: 'Посмотрите: ' } },
  { id: 'gap-1', type: 'INPUT', data: { expectedType: 'TEXT' } },
  { id: 'yt-1', type: 'YOUTUBE', data: { videoId: 'dQw4w9WgXcQ', title: 'Видео' } },
  { id: 'image-1', type: 'IMAGE', data: { url: 'https://example.com/a.png' } },
];

describe('reorderBlocks', () => {
  it('moves an element and preserves every object/id/data', () => {
    const result = reorderBlocks(blocks, 2, 0);
    expect(result.map((b) => b.id)).toEqual(['yt-1', 'text-1', 'gap-1', 'image-1']);
    expect(result[0]).toBe(blocks[2]);
    expect(result[0].data).toBe(blocks[2].data);
    expect(blocks.map((b) => b.id)).toEqual(['text-1', 'gap-1', 'yt-1', 'image-1']);
  });

  it('returns the same array on invalid indexes, boundaries and same-index move', () => {
    expect(reorderBlocks(blocks, -1, 0)).toBe(blocks);
    expect(reorderBlocks(blocks, 0, -1)).toBe(blocks);
    expect(reorderBlocks(blocks, 0, blocks.length)).toBe(blocks);
    expect(reorderBlocks(blocks, blocks.length, 0)).toBe(blocks);
    expect(reorderBlocks(blocks, 1, 1)).toBe(blocks);
    expect(reorderBlocks([], 0, 1)).toEqual([]);
  });
});

describe('moveBlock', () => {
  it('moves a block up and down by one position preserving ids/data', () => {
    const up = moveBlock(blocks, 'yt-1', 'up');
    expect(up.map((b) => b.id)).toEqual(['text-1', 'yt-1', 'gap-1', 'image-1']);
    expect(up[1]).toBe(blocks[2]);

    const down = moveBlock(blocks, 'yt-1', 'down');
    expect(down.map((b) => b.id)).toEqual(['text-1', 'gap-1', 'image-1', 'yt-1']);
    expect(down[3]).toBe(blocks[2]);
  });

  it('is a no-op for unknown ids and edges', () => {
    expect(moveBlock(blocks, 'missing', 'up')).toBe(blocks);
    expect(moveBlock(blocks, 'text-1', 'up')).toBe(blocks);
    expect(moveBlock(blocks, 'image-1', 'down')).toBe(blocks);
  });
});

describe('splitBlockFlow / moveFlowSegment', () => {
  const isMedia = (block: TestBlock): boolean => block.type === 'YOUTUBE' || block.type === 'IMAGE';

  it('splits into ordered editable runs and media segments with id-based keys', () => {
    const segments = splitBlockFlow(blocks, isMedia);
    expect(segments.map((s) => s.kind)).toEqual(['editable', 'media', 'media']);
    expect(segments[0].blocks.map((b) => b.id)).toEqual(['text-1', 'gap-1']);
    expect(segments[0].key).toBe('editable:start:text-1');
    expect(segments[1].key).toBe('media:yt-1');
    expect(segments[2].key).toBe('media:image-1');
  });

  it('moves media above an editable run in one step and back, preserving blocks', () => {
    const initial: TestBlock[] = [
      { id: 'text-1', type: 'TEXT', data: { value: 'Текст ' } },
      { id: 'gap-1', type: 'INPUT', data: { expectedType: 'TEXT' } },
      { id: 'yt-1', type: 'YOUTUBE', data: { videoId: 'dQw4w9WgXcQ' } },
    ];
    const segments = splitBlockFlow(initial, isMedia);
    const ytKey = segments[1].key;

    const up = moveFlowSegment(initial, segments, ytKey, 'up');
    expect(up.map((b) => b.id)).toEqual(['yt-1', 'text-1', 'gap-1']);
    expect(up[0]).toBe(initial[2]);
    expect(up[1]).toBe(initial[0]);
    expect(up[2]).toBe(initial[1]);

    const movedSegments = splitBlockFlow(up, isMedia);
    const down = moveFlowSegment(up, movedSegments, movedSegments[0].key, 'down');
    expect(down.map((b) => b.id)).toEqual(['text-1', 'gap-1', 'yt-1']);
    expect(down[2]).toBe(initial[2]);
  });

  it('is a no-op for missing segments and edges', () => {
    const segments = splitBlockFlow(blocks, isMedia);
    expect(moveFlowSegment(blocks, segments, 'missing', 'up')).toBe(blocks);
    expect(moveFlowSegment(blocks, segments, segments[0].key, 'up')).toBe(blocks);
    expect(moveFlowSegment(blocks, segments, segments[2].key, 'down')).toBe(blocks);
  });
});
