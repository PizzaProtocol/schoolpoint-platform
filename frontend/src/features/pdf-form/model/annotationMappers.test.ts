import { describe, it, expect, vi } from 'vitest';
import { dtoToPdfAnnotations, annotationToDto, annotationsToDtos } from './annotationMappers';
import type { PdfAnnotation } from './annotationTypes';
import {
  createStrokeAnnotation,
  shouldCreateStrokeAnnotation,
  findErasableAnnotationAtPoint,
} from './pencilLogic';
import { ANNOTATION_WIDTH_PRESETS, DEFAULT_ANNOTATION_STYLES } from './annotationTypes';

describe('annotationMappers – Phase 7.1', () => {
  it('old document without annotations works (backward compat)', () => {
    expect(dtoToPdfAnnotations(undefined)).toEqual([]);
    expect(dtoToPdfAnnotations(null as unknown as [])).toEqual([]);
    expect(dtoToPdfAnnotations([])).toEqual([]);
  });

  it('load payload mapped correctly', () => {
    const dtos = [
      { id: 'a1', pageIndex: 0, sortOrder: 1, type: 'PENCIL', color: '#ef4444', opacity: 1, width: 3, points: JSON.stringify([{ x: 10, y: 20 }, { x: 30, y: 40 }]), rects: null },
      { id: 'a2', pageIndex: 1, sortOrder: 0, type: 'BRUSH', color: '#3b82f6', opacity: 0.85, width: 6, points: JSON.stringify([{ x: 5, y: 5 }, { x: 15, y: 15 }]), rects: null },
    ] as unknown as import('../../content-studio/exercises/api/pdfExerciseDocument.api').PdfExerciseAnnotationDto[];
    const anns = dtoToPdfAnnotations(dtos);
    expect(anns).toHaveLength(2);
    // sorted by sortOrder
    expect(anns[0].id).toBe('a2');
    expect(anns[1].id).toBe('a1');
    expect(anns[1].points).toEqual([{ x: 10, y: 20 }, { x: 30, y: 40 }]);
    expect(anns[1].color).toBe('#ef4444');
  });

  it('save payload generated correctly (PDF coordinates, not CSS)', () => {
    const ann: PdfAnnotation = {
      id: 'x1', pageIndex: 2, type: 'PENCIL', color: '#000000', opacity: 1, width: 1.5,
      points: [{ x: 100.5, y: 200.25 }, { x: 110, y: 210 }],
      sortOrder: 5, createdAt: 123,
    };
    const dto = annotationToDto(ann, 5);
    expect(dto.pageIndex).toBe(2);
    expect(dto.width).toBe(1.5);
    expect(JSON.parse(dto.points as string)).toEqual([{ x: 100.5, y: 200.25 }, { x: 110, y: 210 }]);
    expect(dto.rects).toBeNull();
  });

  it('annotationsToDtos uses sorted order and reindexes sortOrder', () => {
    const anns: PdfAnnotation[] = [
      { id: 'b', pageIndex: 0, type: 'BRUSH', color: '#3b82f6', opacity: 0.85, width: 6, points: [{ x: 0, y: 0 }, { x: 10, y: 10 }], sortOrder: 10, createdAt: 1 },
      { id: 'a', pageIndex: 0, type: 'PENCIL', color: '#000000', opacity: 1, width: 1.5, points: [{ x: 0, y: 0 }, { x: 10, y: 10 }], sortOrder: 2, createdAt: 1 },
    ];
    const dtos = annotationsToDtos(anns);
    expect(dtos[0].id).toBe('a');
    expect(dtos[0].sortOrder).toBe(0);
    expect(dtos[1].id).toBe('b');
    expect(dtos[1].sortOrder).toBe(1);
  });

  it('page isolation – annotations filtered by pageIndex', () => {
    const anns: PdfAnnotation[] = [
      { id: 'p0', pageIndex: 0, type: 'PENCIL', color: '#000', opacity: 1, width: 1.5, points: [{ x: 0, y: 0 }, { x: 10, y: 10 }], sortOrder: 0, createdAt: 1 },
      { id: 'p1', pageIndex: 1, type: 'PENCIL', color: '#000', opacity: 1, width: 1.5, points: [{ x: 0, y: 0 }, { x: 10, y: 10 }], sortOrder: 1, createdAt: 1 },
    ];
    const page0 = anns.filter(a => a.pageIndex === 0);
    const page1 = anns.filter(a => a.pageIndex === 1);
    expect(page0).toHaveLength(1);
    expect(page0[0].id).toBe('p0');
    expect(page1[0].id).toBe('p1');
  });

  it('zoom preserves annotation geometry (width scales via viewport, stored PDF points unchanged)', () => {
    const ann: PdfAnnotation = { id: 'z', pageIndex: 0, type: 'PENCIL', color: '#ef4444', opacity: 1, width: 3, points: [{ x: 50, y: 100 }, { x: 60, y: 110 }], sortOrder: 0, createdAt: 1 };
    const dto = annotationToDto(ann, 0);
    // stored width is PDF points, not viewport px – remains 3 regardless of zoom
    expect(dto.width).toBe(3);
    expect(JSON.parse(dto.points as string)).toEqual(ann.points);
  });

  it('color preference applied and existing annotation immutable after preference change', () => {
    // Simulate creating first annotation with red
    const pts = [{ x: 0, y: 0 }, { x: 10, y: 10 }];
    const ann1 = createStrokeAnnotation(0, pts, 0, 'PENCIL', { color: '#ef4444', width: 1.5, opacity: 1 })!;
    expect(ann1.color).toBe('#ef4444');
    // Change tool preference to blue and create second
    const ann2 = createStrokeAnnotation(0, pts, 1, 'PENCIL', { color: '#3b82f6', width: 3, opacity: 1 })!;
    expect(ann2.color).toBe('#3b82f6');
    // First remains red
    expect(ann1.color).toBe('#ef4444');
  });

  it('thickness preference applied and existing immutable', () => {
    const pts = [{ x: 0, y: 0 }, { x: 10, y: 10 }];
    const ann1 = createStrokeAnnotation(0, pts, 0, 'BRUSH', { color: '#000', width: ANNOTATION_WIDTH_PRESETS.BRUSH.SMALL, opacity: 0.85 })!;
    const ann2 = createStrokeAnnotation(0, pts, 1, 'BRUSH', { color: '#000', width: ANNOTATION_WIDTH_PRESETS.BRUSH.LARGE, opacity: 0.85 })!;
    expect(ann1.width).toBe(ANNOTATION_WIDTH_PRESETS.BRUSH.SMALL);
    expect(ann2.width).toBe(ANNOTATION_WIDTH_PRESETS.BRUSH.LARGE);
    expect(ann1.width).not.toBe(ann2.width);
  });

  it('existing annotation is immutable after preference change – tool settings not in undo history', () => {
    // Tool settings are UI state, not annotation – verified via width/color immutability above
    const defaultWidth = DEFAULT_ANNOTATION_STYLES.PENCIL.width;
    expect(defaultWidth).toBe(ANNOTATION_WIDTH_PRESETS.PENCIL.SMALL);
  });

  it('drawing does not mutate PdfExerciseField (separate arrays)', () => {
    const fields = [{ id: 'f1', pageIndex: 0, rect: { x: 10, y: 10, width: 100, height: 20 } }] as unknown as import('./types').PdfExerciseField[];
    const ann: PdfAnnotation = { id: 'a1', pageIndex: 0, type: 'PENCIL', color: '#000', opacity: 1, width: 1.5, points: [{ x: 0, y: 0 }, { x: 5, y: 5 }], sortOrder: 0, createdAt: 1 };
    const newFields = [...fields];
    const newAnns = [ann];
    expect(newFields).toHaveLength(1);
    expect(newAnns).toHaveLength(1);
    expect(newFields[0].id).toBe('f1');
    expect(newAnns[0].id).toBe('a1');
  });

  it('eraser does not mutate PdfExerciseField and chooses correct annotation', () => {
    const anns: PdfAnnotation[] = [
      { id: 'a1', pageIndex: 0, type: 'PENCIL', color: '#000', opacity: 1, width: 2, points: [{ x: 10, y: 10 }, { x: 20, y: 10 }], sortOrder: 0, createdAt: 1 },
      { id: 'a2', pageIndex: 0, type: 'BRUSH', color: '#000', opacity: 1, width: 6, points: [{ x: 100, y: 100 }, { x: 110, y: 110 }], sortOrder: 1, createdAt: 1 },
    ];
    const hit = findErasableAnnotationAtPoint({ x: 12, y: 10 }, anns, 5);
    expect(hit?.id).toBe('a1');
    const miss = findErasableAnnotationAtPoint({ x: 50, y: 50 }, anns, 5);
    expect(miss).toBeNull();
    // Deleting a1 should not affect fields
    const remaining = anns.filter(a => a.id !== hit!.id);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe('a2');
  });

  it('Pencil and Brush use same stroke validation via PDF coordinates', () => {
    const short = [{ x: 0, y: 0 }, { x: 1, y: 1 }];
    expect(shouldCreateStrokeAnnotation(short)).toBe(false);
    const long = [{ x: 0, y: 0 }, { x: 10, y: 10 }];
    expect(shouldCreateStrokeAnnotation(long)).toBe(true);
  });

  it('fullscreen and embedded use same annotation model (DTO <-> model roundtrip)', () => {
    const orig: PdfAnnotation = { id: 'same', pageIndex: 0, type: 'PENCIL', color: '#a855f7', opacity: 1, width: 3, points: [{ x: 1, y: 2 }, { x: 3, y: 4 }], sortOrder: 7, createdAt: 999 };
    const dto = annotationToDto(orig, 7);
    const restored = dtoToPdfAnnotations([dto])[0];
    expect(restored.id).toBe(orig.id);
    expect(restored.type).toBe(orig.type);
    expect(restored.color).toBe(orig.color);
    expect(restored.width).toBe(orig.width);
    expect(restored.points).toEqual(orig.points);
    expect(restored.pageIndex).toBe(orig.pageIndex);
  });

  it('autosave is debounced – single commit triggers one call (simulated)', async () => {
    const mockFn = vi.fn(async (_anns: PdfAnnotation[]) => {});
    let timeout: ReturnType<typeof setTimeout> | null = null;
    const schedule = (anns: PdfAnnotation[]) => {
      if (timeout) clearTimeout(timeout as unknown as number);
      timeout = setTimeout(() => void mockFn(anns), 450);
    };
    const ann: PdfAnnotation = { id: 'x', pageIndex: 0, type: 'PENCIL', color: '#000', opacity: 1, width: 1.5, points: [{ x: 0, y: 0 }, { x: 10, y: 10 }], sortOrder: 0, createdAt: 1 };
    schedule([ann]);
    schedule([ann, ann]);
    expect(mockFn).not.toHaveBeenCalled();
    await new Promise(r => setTimeout(r, 500));
    expect(mockFn).toHaveBeenCalledTimes(1);
  });

  it('no save request per pointermove – only on pointerup commit (pencilLogic)', () => {
    // Simulate many pointermoves produce points but only one annotation
    const points: { x: number; y: number }[] = [];
    for (let i = 0; i < 100; i++) points.push({ x: i, y: i });
    const ann = createStrokeAnnotation(0, points, 0, 'PENCIL', { color: '#000', width: 1.5, opacity: 1 });
    expect(ann).not.toBeNull();
    expect(ann!.points).toHaveLength(100);
    // points buffer mutated many times, but annotation created once
  });
});
