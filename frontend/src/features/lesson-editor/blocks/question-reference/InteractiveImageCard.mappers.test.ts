import { describe, it, expect } from 'vitest';
import { toImageFields, toImageAnnotations, annotationToDto } from './InteractiveImageCard';
import type { PdfAnnotation } from '../../../pdf-form/model/annotationTypes';
import type { PdfExerciseFieldDto, PdfExerciseAnnotationDto } from '../../../content-studio/exercises/api/pdfExerciseDocument.api';

function fieldDto(overrides: Partial<PdfExerciseFieldDto> = {}): PdfExerciseFieldDto {
  return {
    id: 'f1',
    pageIndex: 0,
    sortOrder: 0,
    x: 10,
    y: 20,
    width: 100,
    height: 30,
    fieldType: 'TEXT',
    name: 'field_1',
    required: false,
    readOnly: false,
    value: null,
    fontSize: null,
    textColor: null,
    correctAnswers: null,
    caseSensitive: null,
    exactMatch: null,
    ...overrides,
  };
}

describe('InteractiveImageCard mappers (Phase 9 M3)', () => {
  it('toImageFields forces pageIndex 0 and maps style/answer metadata', () => {
    const [f] = toImageFields([
      fieldDto({
        id: 'a',
        pageIndex: 3,
        fontSize: 14,
        textColor: '#ff0000',
        correctAnswers: '["cat","cats"]',
        caseSensitive: true,
        exactMatch: true,
      }),
    ]);
    expect(f.pageIndex).toBe(0);
    expect(f.rect).toEqual({ x: 10, y: 20, width: 100, height: 30 });
    expect(f.fontSize).toBe(14);
    expect(f.textColor).toBe('#ff0000');
    expect(f.correctAnswers).toEqual(['cat', 'cats']);
    expect(f.caseSensitive).toBe(true);
    expect(f.exactMatch).toBe(true);
  });

  it('toImageFields maps CHECKBOX type', () => {
    const [f] = toImageFields([fieldDto({ fieldType: 'CHECKBOX' })]);
    expect(f.type).toBe('CHECKBOX');
  });

  it('toImageFields parses single correct answer without JSON brackets', () => {
    const [f] = toImageFields([fieldDto({ correctAnswers: 'dog' })]);
    expect(f.correctAnswers).toEqual(['dog']);
  });

  it('toImageAnnotations forces pageIndex 0 and parses points/rects JSON', () => {
    const dto: PdfExerciseAnnotationDto = {
      id: 'ann1',
      pageIndex: 2,
      sortOrder: 0,
      type: 'PENCIL',
      color: '#000000',
      opacity: 1,
      width: 2,
      points: JSON.stringify([{ x: 1, y: 2 }]),
      rects: null,
    };
    const [a] = toImageAnnotations([dto]);
    expect(a.pageIndex).toBe(0);
    expect(a.points).toEqual([{ x: 1, y: 2 }]);
    expect(a.type).toBe('PENCIL');
  });

  it('toImageFields parses CHECKBOX/TRUE_FALSE wire values like PDF fromEditorFieldDto', () => {
    const [checkbox] = toImageFields([fieldDto({ fieldType: 'CHECKBOX', value: 'true' })]);
    expect(checkbox.value).toBe(true);
    const [unchecked] = toImageFields([fieldDto({ fieldType: 'CHECKBOX', value: null })]);
    expect(unchecked.value).toBe('');
    const [trueFalse] = toImageFields([fieldDto({ fieldType: 'TRUE_FALSE', value: 'TRUE' })]);
    expect(trueFalse.value).toBe('T');
  });

  it('toImageAnnotations sorts hydrated annotations by sortOrder then id', () => {
    const make = (id: string, sortOrder: number): PdfExerciseAnnotationDto => ({
      id, pageIndex: 0, sortOrder, type: 'PENCIL', color: '#000000', opacity: 1, width: 2,
      points: JSON.stringify([{ x: 1, y: 2 }]), rects: null,
    });
    const sorted = toImageAnnotations([make('b', 1), make('c', 0), make('a', 0)]);
    expect(sorted.map((a) => a.id)).toEqual(['a', 'c', 'b']);
  });

  it('toImageAnnotations skips malformed entries', () => {
    const dto: PdfExerciseAnnotationDto = {
      id: 'bad',
      pageIndex: 0,
      sortOrder: 0,
      type: 'PENCIL',
      color: '#000',
      opacity: 1,
      points: '{invalid',
      rects: null,
    };
    expect(toImageAnnotations([dto])).toEqual([]);
    expect(toImageAnnotations([])).toEqual([]);
  });
});

describe('annotationToDto — annotation persistence save path (Phase 9 M3.5 §12)', () => {
  it('serializes PENCIL points to JSON and forces pageIndex 0', () => {
    const dto = annotationToDto(
      {
        id: 'a1',
        pageIndex: 0,
        type: 'PENCIL',
        color: '#ff0000',
        opacity: 0.5,
        width: 3,
        points: [
          { x: 1, y: 2 },
          { x: 3, y: 4 },
        ],
        sortOrder: 7,
        createdAt: 123,
      },
      7,
    );
    expect(dto).toEqual({
      id: 'a1',
      pageIndex: 0,
      sortOrder: 7,
      type: 'PENCIL',
      color: '#ff0000',
      opacity: 0.5,
      width: 3,
      points: JSON.stringify([
        { x: 1, y: 2 },
        { x: 3, y: 4 },
      ]),
      rects: null,
      textContent: null,
      fontSize: null,
    });
  });

  it('serializes HIGHLIGHT rects and nulls the unused geometry slot', () => {
    const dto = annotationToDto(
      {
        id: 'a2',
        pageIndex: 0,
        type: 'HIGHLIGHT',
        color: '#ffff00',
        opacity: 0.3,
        width: undefined,
        rects: [{ x: 10, y: 20, width: 30, height: 40 }],
        sortOrder: 0,
        createdAt: 1,
      },
      0,
    );
    expect(dto.points).toBeNull();
    expect(dto.rects).toBe(JSON.stringify([{ x: 10, y: 20, width: 30, height: 40 }]));
    expect(dto.width).toBeNull();
  });

  it.each(['PENCIL', 'BRUSH', 'HIGHLIGHT'] as const)('%s survives a save/reload round trip', (type) => {
    const original: PdfAnnotation = {
      id: `rt-${type}`,
      pageIndex: 0,
      type,
      color: '#123456',
      opacity: 1,
      width: type === 'HIGHLIGHT' ? undefined : 2,
      points: type === 'HIGHLIGHT' ? undefined : [{ x: 5, y: 6 }],
      rects: type === 'HIGHLIGHT' ? [{ x: 5, y: 6, width: 7, height: 8 }] : undefined,
      sortOrder: 0,
      createdAt: 1,
    };
    const [reloaded] = toImageAnnotations([annotationToDto(original, 0)]);
    expect(reloaded.type).toBe(type);
    expect(reloaded.color).toBe('#123456');
    expect(reloaded.pageIndex).toBe(0);
    expect(reloaded.points).toEqual(original.points);
    expect(reloaded.rects).toEqual(original.rects);
  });

  it('re-assigns contiguous sortOrder so an erased annotation does not leave a gap', () => {
    // The card saves `nextAnns.map((a, idx) => annotationToDto(a, idx))`, so sortOrder
    // must be derived from the surviving array position, not the annotation's old value.
    const survivors: PdfAnnotation[] = [
      { id: 'a', pageIndex: 0, type: 'BRUSH', color: '#000', opacity: 1, width: 1, points: [{ x: 0, y: 0 }], sortOrder: 4, createdAt: 1 },
      { id: 'b', pageIndex: 0, type: 'PENCIL', color: '#000', opacity: 1, width: 1, points: [{ x: 0, y: 0 }], sortOrder: 9, createdAt: 1 },
    ];
    expect(survivors.map((a, idx) => annotationToDto(a, idx).sortOrder)).toEqual([0, 1]);
  });
});
