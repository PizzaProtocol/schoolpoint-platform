import { describe, expect, it } from 'vitest';
import {
  IMAGE_EDITOR_MAX_HEIGHT,
  IMAGE_EDITOR_MIN_HEIGHT,
  MAX_IMAGE_DISPLAY_HEIGHT,
  MAX_IMAGE_DISPLAY_WIDTH,
  MIN_IMAGE_DISPLAY_WIDTH,
  clampDisplayWidth,
  computeInitialDisplayWidth,
  imageEditorHeightDelta,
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

  it('respects a smaller supplied max height while preserving aspect ratio', () => {
    // 1600x900 (16:9) in a zoomed pane with 375px available picture height:
    // 375 * 16/9 = 666.66 -> floor 666, below the 760 width cap.
    expect(computeInitialDisplayWidth(1600, 900, 760, 375)).toBe(666);
    expect(computeInitialDisplayWidth(1600, 900, 760, 100)).toBe(177);
    expect(computeInitialDisplayWidth(1600, 900, 760, 0)).toBe(760);
    expect(computeInitialDisplayWidth(1600, 900, 760, Number.NaN)).toBe(760);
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

describe('imageEditorHeightDelta (Push-Down / Pull-Up for the editing card)', () => {
  const ASPECT_16_9 = 16 / 9;

  it('grows the box by the picture-height delta when the width grows', () => {
    // 320px wide at 16:9 paints 180px tall; 480px paints 270px.
    expect(imageEditorHeightDelta(180, 480, ASPECT_16_9)).toBeCloseTo(90, 5);
  });

  it('shrinks the box (negative delta) when the width shrinks', () => {
    expect(imageEditorHeightDelta(270, 320, ASPECT_16_9)).toBeCloseTo(-90, 5);
  });

  it('never pushes the chain below past the card height cap', () => {
    // 760px wide at 16:9 paints 427.5px, but the card clips at 420.
    expect(imageEditorHeightDelta(300, 760, ASPECT_16_9)).toBe(IMAGE_EDITOR_MAX_HEIGHT - 300);
    // Already at the cap: growing the width further cannot grow the card.
    expect(imageEditorHeightDelta(IMAGE_EDITOR_MAX_HEIGHT, 760, ASPECT_16_9)).toBe(0);
  });

  it('never reports a negative height below the card floor', () => {
    expect(imageEditorHeightDelta(IMAGE_EDITOR_MIN_HEIGHT, 100, ASPECT_16_9)).toBe(0);
  });

  it('returns 0 for unusable measurements instead of shifting the chain', () => {
    expect(imageEditorHeightDelta(0, 480, ASPECT_16_9)).toBe(0);
    expect(imageEditorHeightDelta(Number.NaN, 480, ASPECT_16_9)).toBe(0);
    expect(imageEditorHeightDelta(180, Number.NaN, ASPECT_16_9)).toBe(0);
    expect(imageEditorHeightDelta(180, 480, 0)).toBe(0);
  });
});
