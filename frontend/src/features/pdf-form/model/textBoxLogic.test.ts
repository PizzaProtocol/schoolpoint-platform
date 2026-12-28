import { describe, it, expect } from 'vitest';
import {
  createTextBoxAnnotation,
  withTextBoxAnchor,
  withTextBoxContent,
  withTextBoxRect,
  textBoxFramePdf,
  textBoxCascadeAnchor,
  textBoxDefaultFrameAtPoint,
  textBoxTopLeftAnchor,
  textBoxTopLeftAnchorImage,
  TEXT_BOX_CASCADE_STEP,
  TEXT_BOX_DEFAULT_HEIGHT,
  TEXT_BOX_DEFAULT_MARGIN,
  TEXT_BOX_DEFAULT_WIDTH,
} from './textBoxLogic';
import type { PdfAnnotation } from './annotationTypes';

function box(overrides: Partial<PdfAnnotation> = {}): PdfAnnotation {
  return {
    id: 'box-1',
    pageIndex: 0,
    type: 'TEXT_BOX',
    color: '#000000',
    opacity: 1,
    fontSize: 16,
    text: 'Hello',
    points: [{ x: 100, y: 200 }],
    sortOrder: 0,
    createdAt: 1,
    ...overrides,
  };
}

describe('textBoxCascadeAnchor (toolbar instant-create placement)', () => {
  it('first box lands at page center', () => {
    expect(textBoxCascadeAnchor(612, 792, 0, 0)).toEqual({ x: 306, y: 396 });
  });

  it('repeated clicks cascade so boxes never fully overlap', () => {
    const first = textBoxCascadeAnchor(612, 792, 0, 0);
    const second = textBoxCascadeAnchor(612, 792, 0, 1);
    const third = textBoxCascadeAnchor(612, 792, 0, 2);
    expect(second).toEqual({ x: 306 + TEXT_BOX_CASCADE_STEP, y: 396 + TEXT_BOX_CASCADE_STEP });
    expect(third).toEqual({ x: 306 + 2 * TEXT_BOX_CASCADE_STEP, y: 396 + 2 * TEXT_BOX_CASCADE_STEP });
    expect(new Set([first, second, third].map((p) => `${p.x},${p.y}`)).size).toBe(3);
  });

  it('accounts for already committed boxes (reload case)', () => {
    expect(textBoxCascadeAnchor(612, 792, 2, 0)).toEqual({
      x: 306 + 2 * TEXT_BOX_CASCADE_STEP,
      y: 396 + 2 * TEXT_BOX_CASCADE_STEP,
    });
  });

  it('clamps inside page bounds', () => {
    const p = textBoxCascadeAnchor(100, 100, 0, 9);
    expect(p.x).toBeLessThanOrEqual(100 - 8);
    expect(p.y).toBeLessThanOrEqual(100 - 8);
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.y).toBeGreaterThanOrEqual(0);
  });
});

describe('textBoxDefaultFrameAtPoint (1-click TEXT_BOX placement)', () => {
  const bounds = { x: 0, y: 0, width: 800, height: 600 };

  it('starts with the + Поле footprint at the click point (PDF top-left anchor)', () => {
    const geometry = textBoxDefaultFrameAtPoint({ x: 100, y: 500 }, bounds)!;
    expect(geometry.frame).toEqual({
      x: 100,
      y: 500,
      width: TEXT_BOX_DEFAULT_WIDTH,
      height: TEXT_BOX_DEFAULT_HEIGHT,
    });
    expect(geometry.anchor).toEqual({ x: 100, y: 500 });
  });

  it('clamps the whole frame inside page/CropBox bounds near edges', () => {
    const right = textBoxDefaultFrameAtPoint({ x: 790, y: 500 }, bounds)!;
    expect(right.frame.x + right.frame.width).toBeLessThanOrEqual(800);
    expect(right.anchor.x).toBe(800 - TEXT_BOX_DEFAULT_WIDTH);
    const bottom = textBoxDefaultFrameAtPoint({ x: 100, y: 5 }, bounds)!;
    expect(bottom.frame.y - bottom.frame.height).toBeGreaterThanOrEqual(0);
    expect(bottom.anchor.y).toBe(TEXT_BOX_DEFAULT_HEIGHT);
  });

  it('respects CropBox offset bounds', () => {
    const crop = { x: 20, y: 30, width: 200, height: 150 };
    const geometry = textBoxDefaultFrameAtPoint({ x: 200, y: 40 }, crop)!;
    expect(geometry.frame.x).toBeGreaterThanOrEqual(20);
    expect(geometry.frame.x + geometry.frame.width).toBeLessThanOrEqual(220);
    expect(geometry.frame.y - geometry.frame.height).toBeGreaterThanOrEqual(30);
    expect(geometry.frame.y).toBeLessThanOrEqual(180);
  });

  it('IMAGE coordinateOrigin uses top-left image pixels (no Y-flip)', () => {
    const geometry = textBoxDefaultFrameAtPoint({ x: 40, y: 30 }, { x: 0, y: 0, width: 400, height: 300 }, 'image')!;
    expect(geometry.anchor).toEqual({ x: 40, y: 30 });
    expect(geometry.frame).toEqual({ x: 40, y: 30, width: TEXT_BOX_DEFAULT_WIDTH, height: TEXT_BOX_DEFAULT_HEIGHT });
  });
});

describe('textBoxFramePdf / withTextBoxRect (resize frame in rects[0])', () => {
  it('legacy box without rects has no frame (auto-size)', () => {
    expect(textBoxFramePdf(box())).toBeNull();
  });

  it('rejects degenerate frames', () => {
    expect(textBoxFramePdf(box({ rects: [{ x: 1, y: 2, width: 0, height: 5 }] }))).toBeNull();
    expect(textBoxFramePdf(box({ rects: [{ x: 1, y: 2, width: -3, height: 5 }] }))).toBeNull();
    expect(withTextBoxRect(box(), { x: 1, y: 2, width: 0, height: 5 })).toBeNull();
  });

  it('resize stores the frame and glues the anchor to the frame origin', () => {
    const updated = withTextBoxRect(box(), { x: 100, y: 200, width: 150, height: 60 });
    expect(updated).not.toBeNull();
    expect(updated!.rects?.[0]).toEqual({ x: 100, y: 200, width: 150, height: 60 });
    expect(updated!.points?.[0]).toEqual({ x: 100, y: 200 });
    expect(textBoxFramePdf(updated!)).toEqual({ x: 100, y: 200, width: 150, height: 60 });
  });

  it('identical resize returns the same identity (no-op)', () => {
    const framed = withTextBoxRect(box(), { x: 100, y: 200, width: 150, height: 60 })!;
    expect(withTextBoxRect(framed, { x: 100, y: 200, width: 150, height: 60 })).toBe(framed);
  });

  it('move translates the frame together with the anchor', () => {
    const framed = withTextBoxRect(box(), { x: 100, y: 200, width: 150, height: 60 })!;
    const moved = withTextBoxAnchor(framed, { x: 120, y: 230 });
    expect(moved!.points?.[0]).toEqual({ x: 120, y: 230 });
    expect(moved!.rects?.[0]).toEqual({ x: 120, y: 230, width: 150, height: 60 });
  });

  it('move of an unframed box leaves rects untouched', () => {
    const moved = withTextBoxAnchor(box(), { x: 120, y: 230 });
    expect(moved!.rects).toBeUndefined();
  });
});

describe('IMAGE vs PDF default anchors (coordinate parity)', () => {
  it('IMAGE anchor is the fixed top-left margin in image pixels (no Y-flip)', () => {
    expect(textBoxTopLeftAnchorImage(1200, 800)).toEqual({
      x: TEXT_BOX_DEFAULT_MARGIN,
      y: TEXT_BOX_DEFAULT_MARGIN,
    });
  });

  it('IMAGE anchor is identical for every creation (no cascade, no center)', () => {
    const first = textBoxTopLeftAnchorImage(1200, 800);
    const second = textBoxTopLeftAnchorImage(1200, 800);
    expect(first).toEqual(second);
    expect(first.x).toBeLessThan(1200 / 2);
    expect(first.y).toBeLessThan(800 / 2);
  });

  it('IMAGE anchor never uses the PDF bottom-left flip', () => {
    const image = textBoxTopLeftAnchorImage(1200, 800);
    const pdf = textBoxTopLeftAnchor(1200, 800, 'Текст', 16);
    // Same project margin, opposite vertical edges: IMAGE y is the margin
    // itself, PDF y is pageHeight - margin (bottom-left origin).
    expect(image.y).toBe(TEXT_BOX_DEFAULT_MARGIN);
    expect(pdf.y).toBeGreaterThan(800 / 2);
    expect(image.x).toBe(pdf.x);
  });

  it('IMAGE anchor clamps inside tiny images', () => {
    const p = textBoxTopLeftAnchorImage(10, 10);
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.y).toBeGreaterThanOrEqual(0);
    expect(p.x).toBeLessThanOrEqual(10);
    expect(p.y).toBeLessThanOrEqual(10);
  });
});

describe('createTextBoxAnnotation / withTextBoxContent (unchanged contracts)', () => {
  it('still rejects blank content (factory guard intact)', () => {
    expect(createTextBoxAnnotation(0, { x: 1, y: 2 }, 0, { text: '   ' })).toBeNull();
  });

  it('committed boxes from distinct drafts keep distinct ids', () => {
    const a = createTextBoxAnnotation(0, { x: 10, y: 10 }, 0, { text: 'First' })!;
    const b = createTextBoxAnnotation(0, { x: 34, y: 34 }, 1, { text: 'Second' })!;
    expect(a.id).not.toBe(b.id);
    expect(withTextBoxContent(a, 'Edited')).not.toBe(a);
    expect(b.text).toBe('Second');
  });
});

import { isValidPdfAnnotation, ANNOTATION_COLORS } from './annotationTypes';

describe('annotationTypes — TEXT_BOX color validation', () => {
  const baseBox = (overrides: Partial<import('./annotationTypes').PdfAnnotation> = {}) => ({
    id: 'box-1',
    pageIndex: 0,
    type: 'TEXT_BOX',
    color: '#000000',
    opacity: 1,
    fontSize: 16,
    text: 'Hello',
    points: [{ x: 100, y: 200 }],
    sortOrder: 0,
    createdAt: 1,
    ...overrides,
  });

  it('#FFFFFF passes frontend annotation validation', () => {
    expect(isValidPdfAnnotation(baseBox({ color: '#FFFFFF' }))).toBe(true);
  });

  it('#000000 passes frontend annotation validation', () => {
    expect(isValidPdfAnnotation(baseBox({ color: '#000000' }))).toBe(true);
  });

  it('ANNOTATION_COLORS includes #FFFFFF', () => {
    // ANNOTATION_COLORS imported at top
    expect(ANNOTATION_COLORS.some((c) => c.value === '#FFFFFF')).toBe(true);
    expect(ANNOTATION_COLORS.find((c) => c.value === '#FFFFFF')?.label).toContain('#FFFFFF');
  });
});
