import { describe, it, expect } from 'vitest';
import {
  buildAnnotationSaveDtos,
  buildFieldSaveDtos,
  buildIdReconciliationMap,
  fromEditorAnnotationDto,
  fromEditorFieldDto,
  fromStudentFieldDto,
  serializeCorrectAnswersRaw,
  serverIdSetFromResponse,
  toEditorFieldDto,
} from './pdfFieldMapper';
import type { PdfExerciseField } from './types';
import type { PdfAnnotation } from './annotationTypes';

function makeField(overrides: Partial<PdfExerciseField> = {}): PdfExerciseField {
  return {
    id: 'local-1',
    name: 'field_1',
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 10, y: 20, width: 100, height: 20 },
    value: 'Ответ',
    required: true,
    readOnly: false,
    fontSize: 14,
    textColor: '#ff0000',
    correctAnswers: ['Ответ', 'ответ'],
    caseSensitive: false,
    exactMatch: true,
    ...overrides,
  };
}

describe('pdfFieldMapper — editor DTO roundtrip', () => {
  it('preserves authoring fields including answers, flags, style and value', () => {
    const field = makeField();
    const dto = toEditorFieldDto(field, 2, { serverId: true });
    const restored = fromEditorFieldDto(dto);

    expect(restored).toEqual(expect.objectContaining({
      id: field.id,
      name: field.name,
      type: field.type,
      pageIndex: 0,
      rect: field.rect,
      value: 'Ответ',
      required: true,
      readOnly: false,
      fontSize: 14,
      textColor: '#ff0000',
      correctAnswers: ['Ответ', 'ответ'],
      caseSensitive: false,
      exactMatch: true,
    }));
  });

  it('new field payload uses id:null + clientKey = local id', () => {
    const dto = toEditorFieldDto(makeField({ id: 'tmp-uuid' }), 0, { serverId: false });
    expect(dto.id).toBeNull();
    expect(dto.clientKey).toBe('tmp-uuid');
    expect(dto.correctAnswers).toBe(JSON.stringify(['Ответ', 'ответ']));
  });

  it('known field payload uses server id and no clientKey', () => {
    const dto = toEditorFieldDto(makeField({ id: 'server-uuid' }), 0, { serverId: true });
    expect(dto.id).toBe('server-uuid');
    expect(dto.clientKey).toBeNull();
  });

  it('clamps sub-minimum field geometry to API minimums before save', () => {
    const narrow = makeField({
      id: 'narrow',
      type: 'CHECKBOX',
      rect: { x: 10, y: 20, width: 16, height: 6 },
    });
    const [dto] = buildFieldSaveDtos([narrow], new Set());
    expect(dto).toMatchObject({
      x: 10,
      y: 20,
      width: 20,
      height: 8,
    });
  });

  it('buildFieldSaveDtos treats only known ids as persisted', () => {
    const known = new Set(['server-1']);
    const dtos = buildFieldSaveDtos([
      makeField({ id: 'server-1' }),
      makeField({ id: 'local-2' }),
    ], known);
    expect(dtos.map((d) => [d.id, d.clientKey])).toEqual([
      ['server-1', null],
      [null, 'local-2'],
    ]);
  });

  it('serializes empty/missing correct answers as null and parses non-JSON as single value', () => {
    expect(serializeCorrectAnswersRaw(undefined)).toBeNull();
    expect(serializeCorrectAnswersRaw([])).toBeNull();
    expect(fromEditorFieldDto({
      id: 'f', pageIndex: 0, sortOrder: 0, x: 0, y: 0, width: 20, height: 20,
      fieldType: 'TEXT', name: 'n', required: false, readOnly: false, correctAnswers: 'single',
    }).correctAnswers).toEqual(['single']);
  });

  it('maps checkbox/true-false values correctly', () => {
    const cb = fromEditorFieldDto({
      id: 'cb', pageIndex: 0, sortOrder: 0, x: 0, y: 0, width: 20, height: 20,
      fieldType: 'CHECKBOX', name: 'cb', required: false, readOnly: false, value: 'true',
    });
    expect(cb.type).toBe('CHECKBOX');
    expect(cb.value).toBe(true);

    const tf = fromEditorFieldDto({
      id: 'tf', pageIndex: 0, sortOrder: 0, x: 0, y: 0, width: 20, height: 20,
      fieldType: 'TRUE_FALSE', name: 'tf', required: false, readOnly: false, value: 'F',
    });
    expect(tf.type).toBe('TRUE_FALSE');
    expect(tf.value).toBe('F');
  });
});

describe('pdfFieldMapper — student-safe mapping', () => {
  it('never maps correctAnswers/value prefill from student DTO', () => {
    const field = fromStudentFieldDto({
      id: 's1', pageIndex: 0, sortOrder: 0, x: 1, y: 2, width: 20, height: 20,
      fieldType: 'TEXT', name: 'n', required: false, readOnly: false,
      fontSize: null, textColor: null,
    });
    expect(field.id).toBe('s1');
    expect(field.value).toBe('');
    expect(field.correctAnswers).toBeUndefined();
    expect(field.type).toBe('TEXT');
  });

  it('maps CHECKBOX student field to false by default', () => {
    const field = fromStudentFieldDto({
      id: 's2', pageIndex: 0, sortOrder: 0, x: 1, y: 2, width: 20, height: 20,
      fieldType: 'CHECKBOX', name: 'cb', required: false, readOnly: false,
    });
    expect(field.type).toBe('CHECKBOX');
    expect(field.value).toBe(false);
  });
});

describe('pdfFieldMapper — reconciliation helpers', () => {
  it('builds old->server id map from clientKey response and supports positional fallback', () => {
    const sent = [
      { id: null, clientKey: 'local-1' },
      { id: null, clientKey: 'local-2' },
      { id: 'existing', clientKey: null },
    ];
    const saved = [
      { id: 'server-1', clientKey: 'local-1' },
      { id: 'server-2', clientKey: null }, // legacy response without echo
      { id: 'existing', clientKey: null },
    ];
    expect(buildIdReconciliationMap(sent, saved)).toEqual({
      'local-1': 'server-1',
      'local-2': 'server-2',
    });
  });

  it('serverIdSetFromResponse returns exact current ids (not append-only)', () => {
    expect([...serverIdSetFromResponse([{ id: 'a' }, { id: 'b' }])]).toEqual(['a', 'b']);
    expect([...serverIdSetFromResponse([{ id: 'b' }])]).toEqual(['b']);
    expect([...serverIdSetFromResponse([{ id: null }])]).toEqual([]);
  });

  it('annotation DTO roundtrip and save payload echo clientKey for new annotations', () => {
    const ann: PdfAnnotation = {
      id: 'local-ann', pageIndex: 0, type: 'TEXT_BOX', color: '#000000', opacity: 1,
      points: [{ x: 10, y: 20 }], text: 'Hello', fontSize: 16, sortOrder: 0, createdAt: 1,
    };
    const dto = {
      id: 'local-ann', pageIndex: 0, sortOrder: 0, type: 'TEXT_BOX', color: '#000000',
      opacity: 1, width: null, points: JSON.stringify(ann.points), rects: null,
      textContent: 'Hello', fontSize: 16,
    };
    const restored = fromEditorAnnotationDto(dto);
    expect(restored.id).toBe('local-ann');
    expect(restored.text).toBe('Hello');
    expect(restored.points).toEqual([{ x: 10, y: 20 }]);

    const payload = buildAnnotationSaveDtos([ann], new Set());
    expect(payload[0].id).toBeNull();
    expect(payload[0].clientKey).toBe('local-ann');
    expect(buildAnnotationSaveDtos([ann], new Set(['local-ann']))[0].id).toBe('local-ann');
  });
});
