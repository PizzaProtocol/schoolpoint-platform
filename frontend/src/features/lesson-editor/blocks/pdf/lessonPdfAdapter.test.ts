import { describe, expect, it } from 'vitest';
import type { PdfAnnotation } from '../../../pdf-form/model/annotationTypes';
import type { PdfExerciseField } from '../../../pdf-form/model/types';
import type { PdfBlockData, PdfBlockField } from '../../model/types';
import {
  arePersistedSlicesEqual,
  areSourcePageIndicesEqual,
  clonePdfAnnotations,
  exerciseFieldToLessonField,
  isPersistedSliceEqual,
  lessonFieldToExerciseField,
  type LessonPdfPersistedSlice,
} from './lessonPdfAdapter';

function lessonField(overrides: Partial<PdfBlockField> = {}): PdfBlockField {
  return {
    id: 'f1',
    pageIndex: 0,
    rect: { x: 10, y: 20, width: 100, height: 24 },
    fieldType: 'TEXT',
    name: 'name_1',
    ...overrides,
  };
}

function exerciseField(overrides: Partial<PdfExerciseField> = {}): PdfExerciseField {
  return {
    id: 'f1',
    name: 'name_1',
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 10, y: 20, width: 100, height: 24 },
    value: '',
    required: false,
    readOnly: false,
    ...overrides,
  };
}

describe('lessonPdfAdapter', () => {
  describe('lessonFieldToExerciseField', () => {
    it('maps geometry, identity and display type', () => {
      const out = lessonFieldToExerciseField(lessonField());
      expect(out).toMatchObject({
        id: 'f1',
        name: 'name_1',
        type: 'TEXT',
        pageIndex: 0,
        rect: { x: 10, y: 20, width: 100, height: 24 },
      });
      expect(out.rect).not.toBe(lessonField().rect);
    });

    it('defaults CHECKBOX value to false and TEXT value to empty string', () => {
      expect(lessonFieldToExerciseField(lessonField({ fieldType: 'CHECKBOX' })).value).toBe(false);
      expect(lessonFieldToExerciseField(lessonField({ fieldType: 'TEXT' })).value).toBe('');
      expect(lessonFieldToExerciseField(lessonField({ value: 'prefill' })).value).toBe('prefill');
    });

    it('defaults required/readOnly to false and passes typography through', () => {
      const out = lessonFieldToExerciseField(lessonField({ fontSize: 12, textColor: '#ff0000' }));
      expect(out.required).toBe(false);
      expect(out.readOnly).toBe(false);
      expect(out.fontSize).toBe(12);
      expect(out.textColor).toBe('#ff0000');
    });

    it('never carries exercise-only metadata', () => {
      const out = lessonFieldToExerciseField(lessonField());
      expect(out).not.toHaveProperty('grading');
      expect(out).not.toHaveProperty('correctAnswers');
      expect(out).not.toHaveProperty('detectionSource');
    });
  });

  describe('exerciseFieldToLessonField', () => {
    it('maps CHECKBOX and folds unknown types to TEXT', () => {
      expect(exerciseFieldToLessonField(exerciseField({ type: 'CHECKBOX' })).fieldType).toBe('CHECKBOX');
      expect(exerciseFieldToLessonField(exerciseField({ type: 'TEXT' })).fieldType).toBe('TEXT');
    });

    it('keeps required/readOnly only when true', () => {
      expect(exerciseFieldToLessonField(exerciseField()).required).toBeUndefined();
      expect(exerciseFieldToLessonField(exerciseField({ required: true })).required).toBe(true);
      expect(exerciseFieldToLessonField(exerciseField({ readOnly: true })).readOnly).toBe(true);
    });

    it('sanitizes prefill: empty string dropped, values kept', () => {
      expect(exerciseFieldToLessonField(exerciseField({ value: '' })).value).toBeUndefined();
      expect(exerciseFieldToLessonField(exerciseField({ value: 'a' })).value).toBe('a');
      expect(exerciseFieldToLessonField(exerciseField({ type: 'CHECKBOX', value: false })).value).toBe(false);
    });

    it('drops grading/correctAnswers/detector metadata', () => {
      const out = exerciseFieldToLessonField(
        exerciseField({
          correctAnswers: ['a'],
          grading: { correctValue: 'a', points: 1 },
          detectionSource: 'OCR',
          detectionConfidence: 0.9,
        }),
      );
      expect(out).not.toHaveProperty('correctAnswers');
      expect(out).not.toHaveProperty('grading');
      expect(out).not.toHaveProperty('detectionSource');
      expect(out).not.toHaveProperty('detectionConfidence');
    });
  });

  describe('round-trip stability (no phantom diffs)', () => {
    it('lesson → exercise → lesson is a fixed point', () => {
      const start = lessonField({ required: true, value: 'v' });
      const once = exerciseFieldToLessonField(lessonFieldToExerciseField(start));
      const twice = exerciseFieldToLessonField(lessonFieldToExerciseField(once));
      expect(once).toEqual(twice);
      expect(once.id).toBe(start.id);
      expect(once.rect).toEqual(start.rect);
    });
  });

  describe('clonePdfAnnotations', () => {
    it('deep-copies points/rects without aliasing', () => {
      const source: PdfAnnotation[] = [
        {
          id: 'a1',
          pageIndex: 0,
          type: 'PENCIL',
          color: '#000',
          opacity: 1,
          points: [{ x: 1, y: 2 }],
          rects: [{ x: 0, y: 0, width: 5, height: 5 }],
          sortOrder: 0,
          createdAt: 0,
        },
      ];
      const out = clonePdfAnnotations(source);
      expect(out).toEqual(source);
      expect(out[0]).not.toBe(source[0]);
      expect(out[0].points?.[0]).not.toBe(source[0].points?.[0]);
    });
  });

  describe('areSourcePageIndicesEqual', () => {
    it('treats null and undefined as the same empty selection', () => {
      expect(areSourcePageIndicesEqual(null, undefined)).toBe(true);
      expect(areSourcePageIndicesEqual(undefined, null)).toBe(true);
      expect(areSourcePageIndicesEqual([0, 1], [0, 1])).toBe(true);
      expect(areSourcePageIndicesEqual([0, 1], [0, 2])).toBe(false);
      expect(areSourcePageIndicesEqual(null, [0])).toBe(false);
      expect(areSourcePageIndicesEqual([0], [0, 1])).toBe(false);
    });
  });

  describe('persisted slice equality', () => {
    function slice(overrides: Partial<LessonPdfPersistedSlice> = {}): LessonPdfPersistedSlice {
      return { fields: [], annotations: [], sourcePageIndices: null, ...overrides };
    }

    it('equal slices compare true, changed fields/annotations/indices compare false', () => {
      expect(arePersistedSlicesEqual(slice(), slice())).toBe(true);
      expect(arePersistedSlicesEqual(slice(), slice({ fields: [lessonField()] }))).toBe(false);
      expect(arePersistedSlicesEqual(slice(), slice({ sourcePageIndices: [0] }))).toBe(false);
    });

    it('isPersistedSliceEqual projects PdfBlockData the same way', () => {
      const data = {
        assetId: 'a',
        fields: [lessonField()],
        annotations: [],
        sourcePageIndices: undefined,
      } as PdfBlockData;
      expect(
        isPersistedSliceEqual(data, { fields: [lessonField()], annotations: [], sourcePageIndices: null }),
      ).toBe(true);
      expect(
        isPersistedSliceEqual(data, { fields: [], annotations: [], sourcePageIndices: null }),
      ).toBe(false);
    });
  });
});
