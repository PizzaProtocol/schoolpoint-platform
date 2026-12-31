import { describe, expect, it } from 'vitest';
import {
  CANVAS_PADDING_X,
  CANVAS_PADDING_Y,
  FALLBACK_BLOCK_HEIGHT,
  NEW_BLOCK_GAP,
  computeNewBlockPosition,
} from './layoutNewBlock';

const NEW_SIZE = { width: 640, height: 360 };

describe('computeNewBlockPosition', () => {
  it('returns canvas padding on an empty canvas', () => {
    expect(computeNewBlockPosition([], NEW_SIZE)).toEqual({
      x: CANVAS_PADDING_X,
      y: CANVAS_PADDING_Y,
    });
  });

  it('places a new block below one existing block with default gap', () => {
    const existing = [
      { position: { x: 100, y: 200 }, data: { width: 640, height: 180 } },
    ];
    expect(computeNewBlockPosition(existing, NEW_SIZE)).toEqual({
      x: 100,
      y: 200 + 180 + NEW_BLOCK_GAP,
    });
  });

  it('uses the maximum bottom edge across blocks with different y', () => {
    const existing = [
      { position: { x: 50, y: 100 }, data: { height: 200 } },
      { position: { x: 120, y: 400 }, data: { height: 300 } },
      { position: { x: 80, y: 250 }, data: { height: 100 } },
    ];
    expect(computeNewBlockPosition(existing, NEW_SIZE)).toEqual({
      x: 50,
      y: 400 + 300 + NEW_BLOCK_GAP,
    });
  });

  it('aligns x to the minimum existing x when blocks have different x', () => {
    const existing = [
      { position: { x: 300, y: 0 }, data: { height: 100 } },
      { position: { x: 20, y: 50 }, data: { height: 100 } },
      { position: { x: 150, y: 300 }, data: { height: 100 } },
    ];
    expect(computeNewBlockPosition(existing, NEW_SIZE)).toEqual({
      x: 20,
      y: 300 + 100 + NEW_BLOCK_GAP,
    });
  });

  it('falls back safely for blocks without data.height', () => {
    const withoutDataHeight = [
      { position: { x: 120, y: 100 } },
      { position: { x: 80, y: 500 }, data: { width: 400 } },
    ];
    expect(computeNewBlockPosition(withoutDataHeight, NEW_SIZE)).toEqual({
      x: 80,
      y: 500 + FALLBACK_BLOCK_HEIGHT + NEW_BLOCK_GAP,
    });
  });

  it('uses size.height fallback before FALLBACK_BLOCK_HEIGHT', () => {
    const existing = [
      { position: { x: 10, y: 20 }, size: { width: 300, height: 260 } },
    ];
    expect(computeNewBlockPosition(existing, NEW_SIZE)).toEqual({
      x: 10,
      y: 20 + 260 + NEW_BLOCK_GAP,
    });
  });

  it('prefers data.height over size.height and ignores invalid values', () => {
    const existing = [
      {
        position: { x: 10, y: 20 },
        size: { height: 400 },
        data: { height: 250 },
      },
      {
        position: { x: 10, y: 300 },
        size: { height: 220 },
        data: { height: Number.NaN },
      },
    ];
    expect(computeNewBlockPosition(existing, NEW_SIZE)).toEqual({
      x: 10,
      y: 300 + 220 + NEW_BLOCK_GAP,
    });
  });

  it('supports gap, alignX and fallbackHeight options', () => {
    const existing = [
      { position: { x: 80, y: 100 }, data: { height: 120 } },
    ];
    expect(
      computeNewBlockPosition(existing, NEW_SIZE, {
        gap: 40,
        alignX: 200,
        fallbackHeight: 300,
      }),
    ).toEqual({ x: 200, y: 100 + 120 + 40 });

    expect(
      computeNewBlockPosition(
        [{ position: { x: 80, y: 100 } }],
        NEW_SIZE,
        { fallbackHeight: 300 },
      ),
    ).toEqual({ x: 80, y: 100 + 300 + NEW_BLOCK_GAP });
  });

  it('uses safe defaults for missing/invalid position values', () => {
    const existing = [
      { data: { height: 100 } },
    ];
    expect(computeNewBlockPosition(existing, NEW_SIZE)).toEqual({
      x: CANVAS_PADDING_X,
      y: CANVAS_PADDING_Y + 100 + NEW_BLOCK_GAP,
    });
  });
});
