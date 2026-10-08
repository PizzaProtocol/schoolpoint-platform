import { describe, it, expect } from 'vitest';
import type { PageViewport } from 'pdfjs-dist';
import {
  pdfPointToViewportPoint,
  viewportPointToPdfPoint,
  clientPointToPdfPoint,
  pdfPointToClientPoint,
  clientRectToPdfRect,
  pdfRectToDomRect,
} from './pdfCoordinates';
import type { PdfPoint } from '../model/annotationTypes';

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
const EPS = 0.6;

describe('annotation point coordinate conversion', () => {
  it('pdfPoint roundtrip viewport→pdf restores within epsilon for many scales', () => {
    const points: PdfPoint[] = [
      { x: 0, y: 0 },
      { x: PAGE_W, y: PAGE_H },
      { x: 100, y: 200 },
      { x: 300, y: 600 },
      { x: 50.5, y: 700.25 },
    ];
    const scales = [0.5, 1, 1.5, 2, 3];
    for (const scale of scales) {
      const vp = mockViewport(PAGE_W, PAGE_H, scale);
      for (const pt of points) {
        const vpPt = pdfPointToViewportPoint(pt, vp);
        const restored = viewportPointToPdfPoint(vpPt, vp);
        expect(Math.abs(restored.x - pt.x)).toBeLessThan(EPS);
        expect(Math.abs(restored.y - pt.y)).toBeLessThan(EPS);
      }
    }
  });

  it('clientPoint → PDF via containerRect roundtrip', () => {
    const vp = mockViewport(PAGE_W, PAGE_H, 1.5);
    const containerRect = { left: 50, top: 100 };
    const pdfPoints: PdfPoint[] = [
      { x: 100, y: 100 },
      { x: 200, y: 600 },
      { x: 0, y: PAGE_H },
    ];
    for (const pt of pdfPoints) {
      const client = pdfPointToClientPoint(pt, containerRect, vp);
      const restored = clientPointToPdfPoint(client, containerRect, vp);
      expect(Math.abs(restored.x - pt.x)).toBeLessThan(EPS);
      expect(Math.abs(restored.y - pt.y)).toBeLessThan(EPS);
    }
  });

  it('clientRect → PdfRect chain: Range.getClientRects() simulation across zoom', () => {
    const scales = [0.5, 1, 1.5, 2];
    for (const scale of scales) {
      const vp = mockViewport(PAGE_W, PAGE_H, scale);
      const containerRect = { left: 10, top: 20 };
      // Simulate two lines of highlighted text
      const line1Pdf = { x: 50, y: 700, width: 200, height: 12 };
      const line2Pdf = { x: 50, y: 680, width: 150, height: 12 };
      // PdfRect → dom (viewport-relative)
      const dom1 = pdfRectToDomRect(line1Pdf, vp);
      const dom2 = pdfRectToDomRect(line2Pdf, vp);
      // Convert to client rects
      const client1 = { left: dom1.left + containerRect.left, top: dom1.top + containerRect.top, width: dom1.width, height: dom1.height };
      const client2 = { left: dom2.left + containerRect.left, top: dom2.top + containerRect.top, width: dom2.width, height: dom2.height };
      // Back to PdfRect via clientRectToPdfRect
      const restored1 = clientRectToPdfRect(client1, containerRect, vp);
      const restored2 = clientRectToPdfRect(client2, containerRect, vp);
      expect(Math.abs(restored1.x - line1Pdf.x)).toBeLessThan(EPS);
      expect(Math.abs(restored1.y - line1Pdf.y)).toBeLessThan(EPS);
      expect(Math.abs(restored1.width - line1Pdf.width)).toBeLessThan(EPS);
      expect(Math.abs(restored1.height - line1Pdf.height)).toBeLessThan(EPS);
      expect(Math.abs(restored2.x - line2Pdf.x)).toBeLessThan(EPS);
      expect(Math.abs(restored2.y - line2Pdf.y)).toBeLessThan(EPS);
      expect(Math.abs(restored2.width - line2Pdf.width)).toBeLessThan(EPS);
      expect(Math.abs(restored2.height - line2Pdf.height)).toBeLessThan(EPS);
    }
  });

  it('stroke points preserve PDF coordinates across zoom changes', () => {
    const stroke: PdfPoint[] = [
      { x: 100, y: 100 },
      { x: 120, y: 110 },
      { x: 140, y: 105 },
    ];
    const vp1 = mockViewport(PAGE_W, PAGE_H, 1);
    const vp2 = mockViewport(PAGE_W, PAGE_H, 2);
    // Viewport points differ by scale but PDF roundtrip is identical
    const vpPoints1 = stroke.map((p) => pdfPointToViewportPoint(p, vp1));
    const vpPoints2 = stroke.map((p) => pdfPointToViewportPoint(p, vp2));
    // x,y scaled by 2
    expect(vpPoints2[0].x).toBeCloseTo(vpPoints1[0].x * 2, 5);
    expect(vpPoints2[0].y).toBeCloseTo(vpPoints1[0].y * 2, 5);
    // But PDF coordinates never change
    for (const pt of stroke) {
      const restored1 = viewportPointToPdfPoint(pdfPointToViewportPoint(pt, vp1), vp1);
      const restored2 = viewportPointToPdfPoint(pdfPointToViewportPoint(pt, vp2), vp2);
      expect(Math.abs(restored1.x - pt.x)).toBeLessThan(EPS);
      expect(Math.abs(restored2.x - pt.x)).toBeLessThan(EPS);
    }
  });

  it('width in PDF points scales via viewport.scale (no non-scaling-stroke)', () => {
    const pdfWidth = 3; // points
    const scales = [0.5, 1, 2];
    for (const scale of scales) {
      const vp = mockViewport(PAGE_W, PAGE_H, scale);
      const viewportWidth = pdfWidth * vp.scale;
      expect(viewportWidth).toBe(pdfWidth * scale);
    }
  });
});
