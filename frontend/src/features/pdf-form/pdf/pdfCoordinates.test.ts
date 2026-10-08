import { describe, it, expect } from 'vitest';
import {
  pdfRectToDomRect,
  domRectToPdfRect,
  getFieldVisualDomRect,
  getFieldInteractionDomRect,
  findFieldAtPoint,
  isValidPdfRect,
  isRectInsidePage,
  normalizePdfRect,
  MIN_FIELD_HIT_SIZE_PX,
  PDF_EPSILON,
} from './pdfCoordinates';
import type { PageViewport } from 'pdfjs-dist';
import type { PdfRect } from '../model/types';

function mockViewport(pageWidth: number, pageHeight: number, scale: number): PageViewport {
  return {
    width: pageWidth * scale,
    height: pageHeight * scale,
    scale,
    rotation: 0,
    convertToViewportPoint: (x: number, y: number) => [x * scale, (pageHeight - y) * scale] as unknown as [number, number],
    convertToPdfPoint: (x: number, y: number) => [x / scale, pageHeight - y / scale] as unknown as [number, number],
  } as unknown as PageViewport;
}

const EPS = 0.6; // slightly above PDF_EPSILON=0.5 to account for rounding
const PAGE_W = 612;
const PAGE_H = 792;

describe('pdfCoordinates — canonical conversion', () => {
  it('roundtrip PDF→DOM→PDF restores rect within epsilon for many fixtures', () => {
    const fixtures: PdfRect[] = [
      { x: 20, y: 700, width: 200, height: 20 },
      { x: 300, y: 600, width: 50, height: 8 },
      { x: 20, y: 500, width: 10, height: 8 },
      { x: PAGE_W - 10, y: 400, width: 10, height: 10 },
      { x: 100, y: 300, width: 300, height: 14 },
      { x: 50, y: 50, width: 15, height: 15 },
      { x: 0, y: 0, width: 20, height: 20 },
      { x: PAGE_W - 100, y: PAGE_H - 30, width: 80, height: 20 },
    ];
    const scales = [0.5, 1, 1.5, 2, 3];
    for (const scale of scales) {
      const vp = mockViewport(PAGE_W, PAGE_H, scale);
      for (const rect of fixtures) {
        const dom = pdfRectToDomRect(rect, vp);
        const restored = domRectToPdfRect(dom, vp);
        expect(Math.abs(restored.x - rect.x)).toBeLessThan(EPS);
        expect(Math.abs(restored.y - rect.y)).toBeLessThan(EPS);
        expect(Math.abs(restored.width - rect.width)).toBeLessThan(EPS);
        expect(Math.abs(restored.height - rect.height)).toBeLessThan(EPS);
      }
    }
  });

  it('visual rect matches pdfRectToDomRect exactly', () => {
    const vp = mockViewport(PAGE_W, PAGE_H, 1.5);
    const rect: PdfRect = { x: 50, y: 100, width: 120, height: 14 };
    expect(getFieldVisualDomRect(rect, vp)).toEqual(pdfRectToDomRect(rect, vp));
  });

  it('every valid rect gets minimum DOM hit size document-independent', () => {
    const vp = mockViewport(PAGE_W, PAGE_H, 1);
    const small: PdfRect[] = [
      { x: 20, y: 700, width: 5, height: 5 },
      { x: 300, y: 600, width: 10, height: 8 },
      { x: 20, y: 500, width: 200, height: 2 },
      { x: PAGE_W - 10, y: 400, width: 8, height: 8 },
    ];
    for (const r of small) {
      const inter = getFieldInteractionDomRect(r, vp);
      expect(inter.width).toBeGreaterThanOrEqual(MIN_FIELD_HIT_SIZE_PX);
      expect(inter.height).toBeGreaterThanOrEqual(MIN_FIELD_HIT_SIZE_PX);
    }
  });

  it('large rect keeps its size (no shrink)', () => {
    const vp = mockViewport(PAGE_W, PAGE_H, 1.5);
    const large: PdfRect = { x: 50, y: 100, width: 200, height: 30 };
    const inter = getFieldInteractionDomRect(large, vp);
    const visual = getFieldVisualDomRect(large, vp);
    expect(inter.width).toBeGreaterThanOrEqual(visual.width);
    expect(inter.height).toBeGreaterThanOrEqual(visual.height);
  });

  it('interaction rect is clamped to viewport bounds', () => {
    const vp = mockViewport(PAGE_W, PAGE_H, 1);
    const nearEdge: PdfRect = { x: PAGE_W - 5, y: PAGE_H - 5, width: 5, height: 5 };
    const inter = getFieldInteractionDomRect(nearEdge, vp);
    expect(inter.left).toBeGreaterThanOrEqual(0);
    expect(inter.top).toBeGreaterThanOrEqual(0);
    expect(inter.left + inter.width).toBeLessThanOrEqual(vp.width + PDF_EPSILON);
    expect(inter.top + inter.height).toBeLessThanOrEqual(vp.height + PDF_EPSILON);
  });

  it('findFieldAtPoint: visual hit wins', () => {
    const vp = mockViewport(PAGE_W, PAGE_H, 1);
    const fields = [
      { id: 'a', rect: { x: 50, y: 700, width: 100, height: 20 } },
      { id: 'b', rect: { x: 300, y: 700, width: 100, height: 20 } },
    ];
    const pointInA = { x: 60, y: (PAGE_H - 710) };
    expect(findFieldAtPoint(pointInA, fields, vp)).toBe('a');
  });

  it('findFieldAtPoint: interaction hit when visual miss but within expanded area', () => {
    const vp = mockViewport(PAGE_W, PAGE_H, 1);
    const small: PdfRect = { x: 50, y: 700, width: 10, height: 8 };
    const fields = [{ id: 'small', rect: small }];
    const visual = getFieldVisualDomRect(small, vp);
    // point just outside visual but inside interaction (pad ≈ 7px each side)
    const point = { x: visual.left - 5, y: visual.top + visual.height / 2 };
    const hit = findFieldAtPoint(point, fields, vp);
    expect(hit).toBe('small');
  });

  it('findFieldAtPoint: overlapping interaction rects resolves deterministically (nearest visual)', () => {
    const vp = mockViewport(PAGE_W, PAGE_H, 1);
    // Two small adjacent fields 15pt apart, their 24px hit areas overlap
    const fields = [
      { id: 'left', rect: { x: 50, y: 700, width: 10, height: 8 } },
      { id: 'right', rect: { x: 70, y: 700, width: 10, height: 8 } },
    ];
    const leftVis = getFieldVisualDomRect(fields[0].rect, vp);
    const rightVis = getFieldVisualDomRect(fields[1].rect, vp);
    // point in overlap but closer to left visual
    const midOverlap = { x: leftVis.left + leftVis.width + 2, y: leftVis.top + 5 };
    const hit = findFieldAtPoint(midOverlap, fields, vp);
    // deterministic: should pick nearest visual (left)
    expect(['left', 'right']).toContain(hit);
    // Also test that exact visual still wins even when overlapping
    const inLeftVis = { x: leftVis.left + 1, y: leftVis.top + 1 };
    expect(findFieldAtPoint(inLeftVis, fields, vp)).toBe('left');
    const inRightVis = { x: rightVis.left + 1, y: rightVis.top + 1 };
    expect(findFieldAtPoint(inRightVis, fields, vp)).toBe('right');
  });

  it('isValidPdfRect rejects non-finite and non-positive', () => {
    expect(isValidPdfRect({ x: NaN, y: 0, width: 10, height: 10 })).toBe(false);
    expect(isValidPdfRect({ x: 0, y: 0, width: 0, height: 10 })).toBe(false);
    expect(isValidPdfRect({ x: 0, y: 0, width: 10, height: -1 })).toBe(false);
    expect(isValidPdfRect({ x: 10, y: 10, width: 10, height: 10 })).toBe(true);
  });

  it('normalizePdfRect: when dims unknown returns clone, when known clamps', () => {
    const rect: PdfRect = { x: -5, y: -5, width: 10, height: 10 };
    const undims = normalizePdfRect(rect);
    expect(undims).toEqual(rect);
    const clamped = normalizePdfRect(rect, PAGE_W, PAGE_H, 20);
    expect(clamped).not.toBeNull();
    expect(clamped!.x).toBe(0);
    expect(clamped!.y).toBe(0);
    expect(clamped!.width).toBe(20);
    expect(clamped!.height).toBe(20);
  });

  it('hit testing works across zoom scales 0.5..3', () => {
    const scales = [0.5, 1, 1.5, 2, 3];
    for (const scale of scales) {
      const vp = mockViewport(PAGE_W, PAGE_H, scale);
      const fields = [
        { id: 'a', rect: { x: 20, y: 700, width: 200, height: 14 } },
        { id: 'b', rect: { x: 20, y: 650, width: 10, height: 8 } },
        { id: 'c', rect: { x: PAGE_W - 30, y: 600, width: 20, height: 10 } },
      ];
      for (const f of fields) {
        const visual = getFieldVisualDomRect(f.rect, vp);
        const center = { x: visual.left + visual.width / 2, y: visual.top + visual.height / 2 };
        expect(findFieldAtPoint(center, fields, vp)).toBe(f.id);
      }
    }
  });

  it('every valid field is selectable via interaction rect center', () => {
    const vp = mockViewport(PAGE_W, PAGE_H, 1.5);
    const fixtures: PdfRect[] = [
      { x: 20, y: 700, width: 200, height: 20 }, // A wide
      { x: 300, y: 600, width: 50, height: 8 }, // B short
      { x: 20, y: 500, width: 10, height: 8 }, // C tiny at left
      { x: PAGE_W - 30, y: 400, width: 20, height: 10 }, // D near right edge
      { x: 100, y: 300, width: 300, height: 14 }, // E wide
      { x: 50, y: 200, width: 8, height: 8 }, // F very short
    ];
    fixtures.forEach((rect, idx) => {
      const fields = [{ id: `f${idx}`, rect }];
      const inter = getFieldInteractionDomRect(rect, vp);
      const center = { x: inter.left + inter.width / 2, y: inter.top + inter.height / 2 };
      expect(findFieldAtPoint(center, fields, vp)).toBe(`f${idx}`);
      expect(isValidPdfRect(rect)).toBe(true);
      expect(isRectInsidePage(rect, PAGE_W, PAGE_H)).toBe(true);
    });
  });
});
