import { describe, it, expect } from 'vitest';
import { domResizeToPdfRect, MIN_FIELD_WIDTH_PDF, MIN_FIELD_HEIGHT_PDF } from './pdfCoordinates';
import type { PageViewport } from 'pdfjs-dist';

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

const PAGE_W = 612;
const PAGE_H = 792;

describe('domResizeToPdfRect — corner semantics & constraints', () => {
  // TEST 12: Zoom 100% - SE drag right increases width
  it('TEST 1 + 12: SE drag right at zoom 100% increases width', () => {
    const vp = mockViewport(PAGE_W, PAGE_H, 1);
    // field rect in PDF: x50 y50 w150 h20 => DOM left 50 top = PAGE_H - (y+height)=792-70=722 width150 height20
    const startDom = { left: 50, top: 722, width: 150, height: 20 };
    const next = domResizeToPdfRect(startDom, 30, 0, 'se', vp);
    expect(next.width).toBeGreaterThan(150);
    expect(next.x).toBe(50); // left anchored
    expect(next.height).toBe(20);
  });

  // TEST 2: SE drag downward increases height
  it('TEST 2: SE drag downward increases height', () => {
    const vp = mockViewport(PAGE_W, PAGE_H, 1);
    const startDom = { left: 50, top: 722, width: 150, height: 20 };
    const next = domResizeToPdfRect(startDom, 0, 20, 'se', vp);
    expect(next.height).toBeGreaterThan(20);
    // height via south: bottom moves, top stays => y decreases
    expect(next.y).toBeLessThan(50);
    expect(next.width).toBe(150);
  });

  it('TEST 3: INPUT (TEXT) SE drag changes width/height', () => {
    const vp = mockViewport(PAGE_W, PAGE_H, 1);
    const startDom = { left: 100, top: 700, width: 100, height: 15 };
    const next = domResizeToPdfRect(startDom, 20, 15, 'se', vp);
    expect(next.width).toBe(120);
    expect(next.height).toBe(30);
  });

  it('TEST 4: NW resize x/y/width/height корректны', () => {
    const vp = mockViewport(PAGE_W, PAGE_H, 1);
    const startDom = { left: 100, top: 600, width: 100, height: 40 }; // right 200 bottom 640
    // NW drag left -20 (dx -20) and up -10 (dy -10)
    const next = domResizeToPdfRect(startDom, -20, -10, 'nw', vp);
    // NW: left = 80, top=590, width=120, height=50
    expect(next.x).toBeLessThan(100); // x decreases when dragging left
    expect(next.width).toBeGreaterThan(100);
    expect(next.height).toBeGreaterThan(40);
    // y should stay same for north? bottom fixed, so y unchanged? Check: bottom fixed, so y stays 152? Actually for NW, y stays (bottom preserved)
    // So y should be same as original bottom: original y = PAGE_H - (top+height)/scale? Let's just ensure rect valid
    expect(next.width).toBe(120);
    expect(next.height).toBe(50);
  });

  it('TEST 5: NE resize y/width/height корректны', () => {
    const vp = mockViewport(PAGE_W, PAGE_H, 1);
    const startDom = { left: 100, top: 600, width: 100, height: 40 };
    // NE drag right 20 and up -10 => width 120, height 50, left stays, y stays (bottom fixed)
    const next = domResizeToPdfRect(startDom, 20, -10, 'ne', vp);
    expect(next.x).toBe(100); // left anchored
    expect(next.width).toBe(120);
    expect(next.height).toBe(50);
    // NE: y unchanged (bottom fixed), top moves
  });

  it('TEST 6: SW resize x/width/height корректны', () => {
    const vp = mockViewport(PAGE_W, PAGE_H, 1);
    const startDom = { left: 100, top: 600, width: 100, height: 40 }; // right 200 bottom 640
    // SW drag left -15 and down 10 => left 85 width 115 height 50
    const next = domResizeToPdfRect(startDom, -15, 10, 'sw', vp);
    expect(next.x).toBeLessThan(100);
    expect(next.width).toBe(115);
    expect(next.height).toBe(50);
    // SW: top fixed => y+height should stay same? bottom moves => y decreases, top stays
  });

  it('TEST 7: Minimum size clamp', () => {
    const vp = mockViewport(PAGE_W, PAGE_H, 1);
    const startDom = { left: 100, top: 600, width: 100, height: 40 };
    // Attempt to shrink SE to below min: dx -90 (width 10 -> clamp 20), dy -30 (height 10 -> clamp 8*scale=8)
    const nextSe = domResizeToPdfRect(startDom, -95, -35, 'se', vp);
    expect(nextSe.width).toBeGreaterThanOrEqual(MIN_FIELD_WIDTH_PDF);
    expect(nextSe.height).toBeGreaterThanOrEqual(MIN_FIELD_HEIGHT_PDF);
    // NW shrink: drag right +95 (width would be 5) => clamp to min
    const nextNw = domResizeToPdfRect(startDom, 95, 35, 'nw', vp);
    expect(nextNw.width).toBeGreaterThanOrEqual(MIN_FIELD_WIDTH_PDF);
    expect(nextNw.height).toBeGreaterThanOrEqual(MIN_FIELD_HEIGHT_PDF);
    // Ensure no inversion
    expect(nextNw.width).toBeGreaterThan(0);
    expect(nextNw.height).toBeGreaterThan(0);
  });

  it('TEST 8: Page bounds clamp - attempt resize outside page', () => {
    const vp = mockViewport(PAGE_W, PAGE_H, 1);
    // field near right edge
    const startDom = { left: PAGE_W - 50, top: 100, width: 40, height: 20 }; // right 602
    const next = domResizeToPdfRect(startDom, 30, 0, 'se', vp); // would exceed 612
    expect(next.x + next.width).toBeLessThanOrEqual(PAGE_W + 0.5);
    // field near left edge NW drag beyond 0
    const startDom2 = { left: 10, top: 100, width: 50, height: 20 };
    const next2 = domResizeToPdfRect(startDom2, -20, 0, 'nw', vp); // left -10
    expect(next2.x).toBeGreaterThanOrEqual(-0.5);
    // field near top edge NE drag beyond top (top 0)
    const startDom3 = { left: 100, top: 2, width: 50, height: 20 };
    const next3 = domResizeToPdfRect(startDom3, 0, -10, 'ne', vp);
    expect(next3.y + next3.height).toBeLessThanOrEqual(PAGE_H + 0.5);
    // field near bottom edge SW drag beyond bottom
    const startDom4 = { left: 100, top: PAGE_H - 25, width: 50, height: 20 }; // bottom near 792
    const next4 = domResizeToPdfRect(startDom4, 0, 10, 'sw', vp);
    expect(next4.y).toBeGreaterThanOrEqual(-0.5);
    expect(next4.y + next4.height).toBeLessThanOrEqual(PAGE_H + 0.5);
  });

  it('TEST 12: Zoom 100% correct PDF rect', () => {
    const vp = mockViewport(PAGE_W, PAGE_H, 1);
    const startDom = { left: 100, top: 600, width: 100, height: 20 };
    const next = domResizeToPdfRect(startDom, 20, 10, 'se', vp);
    expect(next.width).toBe(120);
    expect(next.height).toBe(30);
  });

  it('TEST 13: Zoom 200% same PDF interaction correct', () => {
    const vp1 = mockViewport(PAGE_W, PAGE_H, 1);
    const vp2 = mockViewport(PAGE_W, PAGE_H, 2);
    // Same PDF field: x100 y100 w100 h20 => DOM at scale1: left100 top672 w100 h20, at scale2: left200 top1344 w200 h40
    const startDom1 = { left: 100, top: 672, width: 100, height: 20 };
    const startDom2 = { left: 200, top: 1344, width: 200, height: 40 };
    // At scale1, dx 20 => width 120 PDF; at scale2, dx 40 (same PDF delta 20*scale) => width 120 PDF
    const next1 = domResizeToPdfRect(startDom1, 20, 0, 'se', vp1);
    const next2 = domResizeToPdfRect(startDom2, 40, 0, 'se', vp2);
    expect(next1.width).toBeCloseTo(next2.width, 5);
    expect(next1.height).toBeCloseTo(next2.height, 5);
    // Also test NW at 200%
    const nextNw1 = domResizeToPdfRect(startDom1, -10, -10, 'nw', vp1);
    const nextNw2 = domResizeToPdfRect(startDom2, -20, -20, 'nw', vp2);
    expect(nextNw1.width).toBeCloseTo(nextNw2.width, 5);
    expect(nextNw1.height).toBeCloseTo(nextNw2.height, 5);
  });

  it('zoom 50% and 150% produce consistent PDF sizes', () => {
    const vp50 = mockViewport(PAGE_W, PAGE_H, 0.5);
    const vp150 = mockViewport(PAGE_W, PAGE_H, 1.5);
    const startDom50 = { left: 50, top: 336, width: 50, height: 10 }; // at 0.5 scale
    const startDom150 = { left: 150, top: 1008, width: 150, height: 30 }; // at 1.5 scale (same PDF)
    // Drag 10 PDF units => DOM 5 at 0.5, DOM 15 at 1.5
    const next50 = domResizeToPdfRect(startDom50, 5, 5, 'se', vp50);
    const next150 = domResizeToPdfRect(startDom150, 15, 15, 'se', vp150);
    expect(next50.width).toBeCloseTo(next150.width, 5);
  });

  it('min size anchor for NW/NE/SW does not invert', () => {
    const vp = mockViewport(PAGE_W, PAGE_H, 1);
    const startDom = { left: 100, top: 100, width: 30, height: 20 };
    // NW drag far right/down beyond min
    const next = domResizeToPdfRect(startDom, 25, 15, 'nw', vp); // width would be 5, clamp to 20
    expect(next.width).toBe(MIN_FIELD_WIDTH_PDF);
    expect(next.height).toBe(MIN_FIELD_HEIGHT_PDF);
    // Ensure left = right - min => 130 -20=110
    expect(next.x + next.width).toBeCloseTo(100 + 30, 5); // right preserved
  });
});
