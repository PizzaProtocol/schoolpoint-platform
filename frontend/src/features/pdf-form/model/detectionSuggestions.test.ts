import { describe, it, expect } from 'vitest';
import {
  candidateTypeLabel,
  createFieldFromDetectedLine,
  filterMissedLineSuggestions,
  filterNewFieldSuggestions,
} from './detectionSuggestions';
import type { PdfExerciseField } from './types';

function field(id: string, x: number, y: number): PdfExerciseField {
  return {
    id,
    name: id,
    type: 'TEXT',
    pageIndex: 0,
    rect: { x, y, width: 100, height: 20 },
    value: '',
    required: false,
    readOnly: false,
  };
}

describe('detectionSuggestions helpers', () => {
  it('filters high-IoU duplicates against existing fields and within suggestions', () => {
    const existing = [field('existing', 50, 50)];
    const out = filterNewFieldSuggestions(
      [field('dup-existing', 51, 50), field('fresh', 300, 300), field('fresh-dup', 300, 300)],
      existing,
    );
    expect(out.map((f) => f.id)).toEqual(['fresh']);
  });

  it('deduplicates overlapping raw missed lines from different sources', () => {
    const lines = filterMissedLineSuggestions(
      [
        { page: 0, x0: 70, x1: 320, y: 600, thickness: 0.8, source: 'VECTOR', classifiedAsField: false },
        { page: 0, x0: 70, x1: 320, y: 600.5, thickness: 1, source: 'OPENCV', classifiedAsField: false },
        { page: 0, x0: 70, x1: 320, y: 540, thickness: 0.8, source: 'VECTOR', classifiedAsField: true },
      ],
      [],
    );
    expect(lines).toHaveLength(1);
    expect(lines[0].source).toBe('VECTOR');
  });

  it('creates snapped TEXT field from a missed line', () => {
    const created = createFieldFromDetectedLine({ page: 0, x0: 70, x1: 320, y: 600, source: 'VECTOR' });
    expect(created.type).toBe('TEXT');
    expect(created.rect).toEqual({ x: 70, y: 600, width: 250, height: 15 });
    expect(created.detectionBaseline).toEqual({ x0: 70, x1: 320, y: 600 });
    expect(created.detectionCandidateType).toBe('LONG_LINE');
  });

  it('maps candidate types to Russian badge labels', () => {
    expect(candidateTypeLabel('TABLE_CELL')).toBe('Ячейка таблицы');
    expect(candidateTypeLabel('BRACKET_BLANK')).toBe('Скобки');
    expect(candidateTypeLabel('INSERTION_POINT')).toBe('Точка вставки');
    expect(candidateTypeLabel('CHECKBOX')).toBe('Чекбокс');
    expect(candidateTypeLabel('HORIZONTAL_LINE')).toBe('Линия');
    expect(candidateTypeLabel(undefined)).toBe('');
  });
});
