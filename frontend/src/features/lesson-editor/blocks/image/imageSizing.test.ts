import { describe, expect, it } from 'vitest';
import {
  MAX_IMAGE_DISPLAY_HEIGHT,
  MAX_IMAGE_DISPLAY_WIDTH,
  MIN_IMAGE_DISPLAY_WIDTH,
  clampDisplayWidth,
  computeInitialDisplayWidth,
} from './imageSizing';

describe('computeInitialDisplayWidth', () => {
  it('constrains a huge landscape image to the content width', () => {
    // 6000x4000 (aspect 1.5): height bound 520*1.5=780 > 760 cap.
    expect(computeInitialDisplayWidth(6000, 4000, 760)).toBe(760);
  });

  it('never upscales a small image', () => {
    expect(computeInitialDisplayWidth(100, 100, 760)).toBe(100);
  });

  it('fits a tall portrait image by height', () => {
    // 800x1200 (aspect 0.667): height bound 520*0.667=346.
    expect(computeInitialDisplayWidth(800, 1200, 760)).toBe(346);
  });

  it('fits a square image by height', () => {
    // 1000x1000: height bound 520.
    expect(computeInitialDisplayWidth(1000, 1000, 760)).toBe(520);
  });

  it('keeps a fitting landscape image at natural size', () => {
    // 640x480 (aspect 1.333): height bound 693; natural 640 wins.
    expect(computeInitialDisplayWidth(640, 480, 760)).toBe(640);
  });

  it('floors degenerate dimensions at the minimum', () => {
    expect(computeInitialDisplayWidth(0, 0, 760)).toBe(MIN_IMAGE_DISPLAY_WIDTH);
    expect(computeInitialDisplayWidth(Number.NaN, 100, 760)).toBe(MIN_IMAGE_DISPLAY_WIDTH);
  });

  it('never exceeds the global cap even with a wider container', () => {
    expect(computeInitialDisplayWidth(6000, 4000, 5000)).toBe(MAX_IMAGE_DISPLAY_WIDTH);
  });

  it('uses the default height bound', () => {
    expect(MAX_IMAGE_DISPLAY_HEIGHT).toBe(520);
  });
});

describe('clampDisplayWidth', () => {
  it('keeps aspect-ratio-neutral widths inside bounds', () => {
    expect(clampDisplayWidth(320, 760)).toBe(320);
  });

  it('enforces the minimum size', () => {
    expect(clampDisplayWidth(10, 760)).toBe(MIN_IMAGE_DISPLAY_WIDTH);
  });

  it('prevents overflow beyond the container', () => {
    expect(clampDisplayWidth(2000, 500)).toBe(500);
  });

  it('rounds fractional pointer positions to integers', () => {
    expect(clampDisplayWidth(320.6, 760)).toBe(321);
  });

  it('falls back to the cap for non-finite input', () => {
    expect(clampDisplayWidth(Number.NaN, 760)).toBe(760);
  });
});
