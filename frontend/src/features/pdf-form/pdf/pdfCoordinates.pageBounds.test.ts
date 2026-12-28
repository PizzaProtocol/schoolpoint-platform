import { describe, it, expect } from 'vitest';
import { PDFDocument, degrees } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PageViewport } from 'pdfjs-dist';
import {
  pdfPageDimensions,
  pdfPageBounds,
  domRectToPdfRect,
  pdfRectToDomRect,
  clampRectToPage,
  isRectInsidePage,
  normalizePdfRect,
} from './pdfCoordinates';
import { editorReducer } from '../model/editorReducer';
import { INITIAL_STATE, type EditorState, type PdfExerciseField } from '../model/types';

async function realViewportForRotatedCrop(angle: number, scale = 2): Promise<PageViewport> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([600, 800]);
  page.setCropBox(50, 50, 500, 700);
  page.setRotation(degrees(angle));
  const bytes = await doc.save();
  const task = getDocument({ data: Uint8Array.from(bytes) });
  const pdf = await task.promise;
  const pdfPage = await pdf.getPage(1);
  return pdfPage.getViewport({ scale });
}

describe('E2.1 — pdfPageDimensions returns canonical CropBox bounds (no rotation swap)', () => {
  it('uses viewBox xMin/yMin and width/height instead of viewport width/height', () => {
    const viewport = {
      width: 1000,
      height: 1400,
      scale: 2,
      rotation: 0,
      viewBox: [50, 50, 550, 750],
      convertToViewportPoint: (x: number, y: number) => [x, y],
      convertToPdfPoint: (x: number, y: number) => [x, y],
    } as unknown as PageViewport;

    expect(pdfPageDimensions(viewport)).toEqual({ x: 50, y: 50, width: 500, height: 700 });
    expect(pdfPageBounds(viewport)).toEqual({ x: 50, y: 50, width: 500, height: 700 });
  });

  it('does not swap axes for viewport rotation 90/270 when viewBox is present', () => {
    // Rotated viewport has swapped display dimensions (700x500 at scale 1).
    const viewport = {
      width: 1400,
      height: 1000,
      scale: 2,
      rotation: 90,
      viewBox: [50, 50, 550, 750],
      convertToViewportPoint: (x: number, y: number) => [x, y],
      convertToPdfPoint: (x: number, y: number) => [x, y],
    } as unknown as PageViewport;

    expect(pdfPageDimensions(viewport)).toEqual({ x: 50, y: 50, width: 500, height: 700 });
  });

  it('falls back to [0, 0, w, h] when viewBox/bounds are absent and keeps canonical axes for rotation', () => {
    const legacy = {
      width: 1224,
      height: 1584,
      scale: 2,
      rotation: 0,
    } as unknown as PageViewport;
    expect(pdfPageDimensions(legacy)).toEqual({ x: 0, y: 0, width: 612, height: 792 });

    const rotatedFallback = {
      width: 1584,
      height: 1224,
      scale: 2,
      rotation: 90,
    } as unknown as PageViewport;
    expect(pdfPageDimensions(rotatedFallback)).toEqual({ x: 0, y: 0, width: 612, height: 792 });

    const noViewBox = { ...legacy };
    expect(pdfPageDimensions(noViewBox, [50, 50, 550, 750])).toEqual({
      x: 50,
      y: 50,
      width: 500,
      height: 700,
    });
  });

  it.each([0, 90, 180, 270])(
    'real pdf.js viewport: Rotate %d + CropBox [50,50,500,700] → canonical bounds 500×700 at x=50,y=50',
    async (angle) => {
      const viewport = await realViewportForRotatedCrop(angle, 2);
      expect(viewport.viewBox).toEqual([50, 50, 550, 750]);
      expect(pdfPageDimensions(viewport)).toEqual({ x: 50, y: 50, width: 500, height: 700 });
    }
  );
});

describe('E0.2 / E2.1 — CropBox + rotation coordinate conversion and clamping', () => {
  it.each([0, 90, 180, 270])(
    'DOM→PDF→DOM roundtrip stays inside canonical CropBox bounds (Rotate %d)',
    async (angle) => {
      const viewport = await realViewportForRotatedCrop(angle, 2);
      const bounds = pdfPageDimensions(viewport);
      const dom = { left: 40, top: 60, width: 200, height: 60 };

      const pdfRect = domRectToPdfRect(dom, viewport);
      expect(isRectInsidePage(pdfRect, bounds)).toBe(true);
      expect(clampRectToPage(pdfRect, bounds)).toEqual(pdfRect);

      const back = pdfRectToDomRect(pdfRect, viewport);
      expect(back.left).toBeCloseTo(dom.left, 5);
      expect(back.top).toBeCloseTo(dom.top, 5);
      expect(back.width).toBeCloseTo(dom.width, 5);
      expect(back.height).toBeCloseTo(dom.height, 5);

      // Canonical PDF axes don't swap on rotated viewports: DOM size maps along
      // the actual user-space axes.
      if (angle === 90 || angle === 270) {
        expect(pdfRect.width).toBeCloseTo(dom.height / viewport.scale, 5);
        expect(pdfRect.height).toBeCloseTo(dom.width / viewport.scale, 5);
      } else {
        expect(pdfRect.width).toBeCloseTo(dom.width / viewport.scale, 5);
        expect(pdfRect.height).toBeCloseTo(dom.height / viewport.scale, 5);
      }
    }
  );

  it('clampRectToPage / normalizePdfRect respect CropBox origin', () => {
    const bounds = { x: 50, y: 50, width: 500, height: 700 };
    expect(clampRectToPage({ x: 10, y: 20, width: 100, height: 20 }, bounds)).toEqual({
      x: 50,
      y: 50,
      width: 100,
      height: 20,
    });
    expect(clampRectToPage({ x: 540, y: 760, width: 100, height: 20 }, bounds)).toEqual({
      x: 450,
      y: 730,
      width: 100,
      height: 20,
    });
    expect(normalizePdfRect({ x: 10, y: 10, width: 100, height: 20 }, bounds)).toEqual({
      x: 50,
      y: 50,
      width: 100,
      height: 20,
    });
    // Legacy positional signature still works with origin 0.
    expect(clampRectToPage({ x: -10, y: 700, width: 100, height: 20 }, 612, 792)).toEqual({
      x: 0,
      y: 700,
      width: 100,
      height: 20,
    });
  });

  function makeField(rect: PdfExerciseField['rect']): PdfExerciseField {
    return {
      id: 'f1',
      name: 'f1',
      type: 'TEXT',
      pageIndex: 0,
      rect,
      value: '',
      required: false,
      readOnly: false,
    };
  }

  it('editorReducer SET_PAGE_DIMENSIONS + MOVE_RESIZE clamp to CropBox bounds', () => {
    let state: EditorState = {
      ...INITIAL_STATE,
      mode: 'DESIGN',
      totalPages: 1,
      fields: [makeField({ x: 60, y: 60, width: 100, height: 20 })],
    };

    state = editorReducer(state, {
      type: 'SET_PAGE_DIMENSIONS',
      pageIndex: 0,
      width: 500,
      height: 700,
      x: 50,
      y: 50,
    });
    expect(state.pageDimensions[0]).toEqual({ x: 50, y: 50, width: 500, height: 700 });

    // Same bounds call is idempotent.
    const same = editorReducer(state, {
      type: 'SET_PAGE_DIMENSIONS',
      pageIndex: 0,
      width: 500,
      height: 700,
      x: 50,
      y: 50,
    });
    expect(same).toBe(state);

    // Move below/left of CropBox → clamps to CropBox origin, not 0.
    state = editorReducer(state, {
      type: 'MOVE_FIELD',
      fieldId: 'f1',
      rect: { x: 10, y: 20, width: 100, height: 20 },
    });
    expect(state.fields[0].rect).toEqual({ x: 50, y: 50, width: 100, height: 20 });

    // Move beyond right/top CropBox edges.
    state = editorReducer(state, {
      type: 'MOVE_FIELD',
      fieldId: 'f1',
      rect: { x: 540, y: 760, width: 100, height: 20 },
    });
    expect(state.fields[0].rect).toEqual({ x: 450, y: 730, width: 100, height: 20 });

    // Resize overflow preserves the opposite anchor and stays inside CropBox.
    state = editorReducer(state, {
      type: 'RESIZE_FIELD',
      fieldId: 'f1',
      rect: { x: 480, y: 720, width: 200, height: 100 },
    });
    expect(state.fields[0].rect).toEqual({ x: 480, y: 720, width: 70, height: 30 });

    // Resize beyond left/bottom CropBox edges shrinks while preserving right/top.
    state = editorReducer(state, {
      type: 'RESIZE_FIELD',
      fieldId: 'f1',
      rect: { x: -10, y: -5, width: 80, height: 20 },
    });
    expect(state.fields[0].rect.x).toBe(50);
    expect(state.fields[0].rect.y).toBe(50);
    expect(state.fields[0].rect.x + state.fields[0].rect.width).toBeLessThanOrEqual(550);
    expect(state.fields[0].rect.y + state.fields[0].rect.height).toBeLessThanOrEqual(750);
  });

  it('SET_PAGE_DIMENSIONS retroactively clamps a field against CropBox origin', () => {
    let state: EditorState = {
      ...INITIAL_STATE,
      mode: 'DESIGN',
      totalPages: 1,
      fields: [makeField({ x: 10, y: 10, width: 100, height: 20 })],
      pageDimensions: {},
    };
    state = editorReducer(state, {
      type: 'SET_PAGE_DIMENSIONS',
      pageIndex: 0,
      width: 500,
      height: 700,
      x: 50,
      y: 50,
    });
    expect(state.fields[0].rect).toEqual({ x: 50, y: 50, width: 100, height: 20 });
  });
});
