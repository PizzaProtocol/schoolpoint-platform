import { describe, it, expect } from 'vitest';
import { mapDetectedFieldsToExerciseFields, clampImageRect } from './detectorClient';

/**
 * Runtime-trace regression (Case B/C guard): a backend response with
 * 6 CHECKBOX + 5 TEXT must survive frontend mapping untouched —
 * same count per type, unique IDs, rects intact (0.1 rounding only).
 * Mirrors the real 6-checkbox worksheet scenario.
 */
function rawCheckbox(x: number, y: number, size = 40) {
  return { page: 0, rect: { x, y, width: size, height: size }, confidence: 0.9, type: 'CHECKBOX' as const };
}

function rawText(x: number, y: number, w = 800) {
  return { page: 0, rect: { x, y, width: w, height: 27 }, confidence: 0.75, type: 'TEXT' as const };
}

describe('detectorClient IMAGE mapping (6 CHECKBOX runtime trace)', () => {
  it('preserves all 6 CHECKBOX + 5 TEXT through mapping', () => {
    const raw = [
      ...[112, 282, 452, 622, 792, 962].map((y) => rawCheckbox(800, y)),
      ...[400, 500, 600, 700, 800].map((y) => rawText(100, y)),
    ];
    const fields = mapDetectedFieldsToExerciseFields(raw, { yOrigin: 'top' });
    expect(fields).toHaveLength(11);
    expect(fields.filter((f) => f.type === 'CHECKBOX')).toHaveLength(6);
    expect(fields.filter((f) => f.type === 'TEXT')).toHaveLength(5);
  });

  it('assigns unique IDs to all applied fields', () => {
    const raw = [...[112, 282, 452, 622, 792, 962].map((y) => rawCheckbox(800, y))];
    const fields = mapDetectedFieldsToExerciseFields(raw, { yOrigin: 'top' });
    expect(new Set(fields.map((f) => f.id)).size).toBe(6);
  });

  it('keeps IMAGE top-left coordinates intact', () => {
    const fields = mapDetectedFieldsToExerciseFields([rawCheckbox(799, 159, 38)], { yOrigin: 'top' });
    expect(fields[0].rect).toEqual({ x: 799, y: 159, width: 38, height: 38 });
    expect(fields[0].pageIndex).toBe(0);
  });

  it('drops only invalid rects, never valid checkboxes', () => {
    const raw = [
      rawCheckbox(800, 112),
      { page: 0, rect: { x: 1, y: 1, width: 0, height: 10 }, confidence: 0.5, type: 'CHECKBOX' as const },
      { page: -1, rect: { x: 1, y: 1, width: 10, height: 10 }, confidence: 0.5, type: 'TEXT' as const },
    ];
    const fields = mapDetectedFieldsToExerciseFields(raw, { yOrigin: 'top' });
    expect(fields).toHaveLength(1);
    expect(fields[0].type).toBe('CHECKBOX');
  });

  it('clampImageRect keeps in-bounds checkbox rects unchanged', () => {
    const rect = { x: 799, y: 159, width: 38, height: 38 };
    expect(clampImageRect(rect, 1000, 1200)).toEqual(rect);
  });

  it('passes detector provenance through for diagnostics', () => {
    const raw = [
      { page: 0, rect: { x: 10, y: 20, width: 60, height: 15 }, confidence: 0.9, type: 'TEXT', source: 'UNDERSCORE', candidateType: 'INLINE_BLANK' },
      { page: 0, rect: { x: 100, y: 20, width: 80, height: 15 }, confidence: 0.8, type: 'TEXT', source: 'OPENCV', candidateType: 'HORIZONTAL_LINE' },
      { page: 0, rect: { x: 200, y: 20, width: 40, height: 15 }, confidence: 0.7, type: 'TEXT', candidateType: 'VECTOR_LINE' },
    ];
    const fields = mapDetectedFieldsToExerciseFields(raw);
    expect(fields).toHaveLength(3);
    // source wins over geometry kind
    expect(fields[0].detectionSource).toBe('UNDERSCORE');
    expect(fields[0].detectionConfidence).toBe(0.9);
    expect(fields[1].detectionSource).toBe('OPENCV');
    // fallback to candidateType when source is absent
    expect(fields[2].detectionSource).toBe('VECTOR_LINE');
  });
});
