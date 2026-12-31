import { describe, expect, it } from 'vitest';
import {
  createYoutubeBlock,
  documentRoundTrip,
  documentToPayload,
  isLocalOnlyBlock,
  payloadToDocument,
} from './adapters';
import type { YoutubeBlock } from './types';

const UUID = '3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f';

const persistedYoutubeData = {
  url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  videoId: 'dQw4w9WgXcQ',
  title: 'Учебное видео',
  startTime: 42,
  aspectRatio: '16:9',
  width: 640,
  height: 360,
  controls: false,
  allowFullscreen: false,
  embeddable: false,
};

function payload(data: Record<string, unknown>): Record<string, unknown> {
  return {
    schemaVersion: 1,
    blocks: [
      {
        id: UUID,
        type: 'YOUTUBE',
        version: 1,
        position: { x: 12, y: 34 },
        data,
      },
    ],
  };
}

describe('YOUTUBE persistence adapter', () => {
  it('round-trips every YT-1 field without loss', () => {
    const loaded = payloadToDocument(payload(persistedYoutubeData));
    const block = loaded?.blocks[0] as YoutubeBlock;

    expect(block.position).toEqual({ x: 12, y: 34 });
    expect(block.data).toEqual(persistedYoutubeData);

    const wire = documentToPayload(loaded!);
    expect(wire.blocks[0]).toEqual({
      id: UUID,
      type: 'YOUTUBE',
      version: 1,
      position: { x: 12, y: 34 },
      data: persistedYoutubeData,
    });
  });

  it('falls back to videoId when serialized title is blank and caps it at 255 chars', () => {
    const loadedBlank = payloadToDocument(
      payload({ ...persistedYoutubeData, title: '   ' }),
    );
    const wire = documentToPayload(loadedBlank!).blocks[0] as YoutubeBlock;
    expect(wire.data.title).toBe('dQw4w9WgXcQ');

    const longTitle = payloadToDocument(
      payload({ ...persistedYoutubeData, title: 't'.repeat(300) }),
    )?.blocks[0] as YoutubeBlock;
    expect(longTitle.data.title).toHaveLength(255);
  });

  it('never serializes runtime isPlaying', () => {
    const loaded = payloadToDocument(
      payload({ ...persistedYoutubeData, isPlaying: true }),
    );
    const block = loaded?.blocks[0] as YoutubeBlock;

    expect(block.data).not.toHaveProperty('isPlaying');
    expect(documentToPayload(loaded!).blocks[0]?.data).not.toHaveProperty(
      'isPlaying',
    );
  });

  it('normalizes legacy startAt and derives missing aspectRatio from the URL', () => {
    const loaded = payloadToDocument(
      payload({
        url: 'https://www.youtube.com/shorts/dQw4w9WgXcQ',
        videoId: 'dQw4w9WgXcQ',
        title: 'Shorts',
        startAt: 30,
      }),
    );
    const block = loaded?.blocks[0] as YoutubeBlock;

    expect(block.data.startTime).toBe(30);
    expect(block.data.startAt).toBeUndefined();
    expect(block.data.aspectRatio).toBe('9:16');
    expect(block.data.width).toBe(360);
    expect(block.data.height).toBe(640);
    expect(block.data.controls).toBe(true);
    expect(block.data.allowFullscreen).toBe(true);
    expect(documentToPayload(loaded!).blocks[0]?.data).not.toHaveProperty(
      'startAt',
    );
  });

  it('prefers startTime over legacy startAt, including explicit zero', () => {
    const withSeconds = payloadToDocument(
      payload({ ...persistedYoutubeData, startTime: 15, startAt: 30 }),
    )?.blocks[0] as YoutubeBlock;
    expect(withSeconds.data.startTime).toBe(15);
    expect(withSeconds.data.startAt).toBeUndefined();

    const withZero = payloadToDocument(
      payload({ ...persistedYoutubeData, startTime: 0, startAt: 30 }),
    )?.blocks[0] as YoutubeBlock;
    expect(withZero.data.startTime).toBe(0);
    expect(withZero.data.startAt).toBeUndefined();
  });

  it('serializes startTime: 0 instead of falling back to startAt: 30', () => {
    const loaded = payloadToDocument(
      payload({ ...persistedYoutubeData, startTime: 0, startAt: 30 }),
    );
    const wire = documentToPayload(loaded!).blocks[0] as YoutubeBlock;

    expect(wire.data.startTime).toBe(0);
    expect(wire.data).not.toHaveProperty('startAt');
  });

  it('takes the timecode from the URL only when both fields are absent', () => {
    const withoutStartTime = {
      ...persistedYoutubeData,
      startTime: undefined,
    };
    const loaded = payloadToDocument(
      payload({
        ...withoutStartTime,
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s',
      }),
    );
    expect((loaded?.blocks[0] as YoutubeBlock).data.startTime).toBe(90);
  });

  it('does not recalculate aspectRatio from resized width/height on reload', () => {
    const resized = payloadToDocument(
      payload({
        ...persistedYoutubeData,
        aspectRatio: '9:16',
        width: 900,
        height: 400,
      }),
    );
    const block = resized?.blocks[0] as YoutubeBlock;
    expect(block.data.aspectRatio).toBe('9:16');
    expect(block.data.width).toBe(900);
    expect(block.data.height).toBe(400);

    const wire = documentToPayload(resized!).blocks[0] as YoutubeBlock;
    expect(wire.data.aspectRatio).toBe('9:16');
    expect(wire.data.width).toBe(900);
    expect(wire.data.height).toBe(400);
  });

  it('keeps an unfinished YouTube shell local until a video is attached', () => {
    const fresh = createYoutubeBlock();
    expect(isLocalOnlyBlock(fresh)).toBe(true);
    expect(documentToPayload({ schemaVersion: 1, blocks: [fresh] }).blocks).toHaveLength(0);

    const roundTrip = documentRoundTrip({
      schemaVersion: 1,
      blocks: [
        {
          ...fresh,
          data: {
            ...fresh.data,
            ...persistedYoutubeData,
          },
        },
      ],
    });
    expect(isLocalOnlyBlock(roundTrip.blocks[0]!)).toBe(false);
    expect(roundTrip.blocks).toHaveLength(1);
  });
});
