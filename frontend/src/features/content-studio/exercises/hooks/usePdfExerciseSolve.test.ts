import { describe, it, expect } from 'vitest';
import {
  buildSubmitAnswers,
  mapStudentFieldToFormField,
} from './usePdfExerciseSolve';
import type { StudentPdfExerciseDocumentDto } from '../api/pdfExerciseDocument.api';

function makeDoc(): StudentPdfExerciseDocumentDto {
  return {
    id: 'doc-1',
    exerciseId: 42,
    pageCount: 1,
    sourcePageIndices: null,
    title: 'Doc',
    sourceType: 'PDF',
    imageWidth: null,
    imageHeight: null,
    fields: [
      { id: 'f-text', pageIndex: 0, sortOrder: 0, x: 10, y: 20, width: 100, height: 20, fieldType: 'TEXT', name: 'field_5', required: true, readOnly: false, fontSize: 12, textColor: '#000' },
      { id: 'f-check', pageIndex: 0, sortOrder: 1, x: 10, y: 60, width: 14, height: 14, fieldType: 'CHECKBOX', name: 'checkbox_1', required: false, readOnly: false, fontSize: null, textColor: null },
      { id: 'f-tf', pageIndex: 0, sortOrder: 2, x: 10, y: 80, width: 24, height: 24, fieldType: 'TRUE_FALSE', name: 'tf_1', required: false, readOnly: false, fontSize: null, textColor: null },
      { id: 'f-ro', pageIndex: 0, sortOrder: 2, x: 10, y: 100, width: 100, height: 20, fieldType: 'TEXT', name: 'ro', required: false, readOnly: true, fontSize: null, textColor: null },
    ],
  };
}

describe('usePdfExerciseSolve helpers', () => {
  it('buildSubmitAnswers включает только gradable поля с точными типами', () => {
    const doc = makeDoc();
    const answers = buildSubmitAnswers(doc, { 'f-text': 'User text answer', 'f-check': true, 'f-ro': 'ignored' });
    expect(answers).toEqual({ 'f-text': 'User text answer', 'f-check': true, 'f-tf': '' });
    expect('f-ro' in answers).toBe(false);
  });

  it('CHECKBOX нормализуется к boolean, TEXT к строке', () => {
    const doc = makeDoc();
    const answers = buildSubmitAnswers(doc, { 'f-text': 123 as unknown as string, 'f-check': 'true' as unknown as boolean });
    expect(answers['f-text']).toBe('');
    expect(answers['f-check']).toBe(false);
  });

  it('TRUE_FALSE передаёт T/F/пусто строками без boolean-приведения', () => {
    const doc = makeDoc();
    expect(buildSubmitAnswers(doc, { 'f-text': '', 'f-check': false, 'f-tf': 'T' })['f-tf']).toBe('T');
    expect(buildSubmitAnswers(doc, { 'f-text': '', 'f-check': false, 'f-tf': 'F' })['f-tf']).toBe('F');
    expect(buildSubmitAnswers(doc, { 'f-text': '', 'f-check': false, 'f-tf': '' })['f-tf']).toBe('');
    // Мусор нормализуется к пусто, а не падает.
    expect(buildSubmitAnswers(doc, { 'f-text': '', 'f-check': false, 'f-tf': 'да' })['f-tf']).toBe('');
  });

  it('mapStudentFieldToFormField сохраняет геометрию и типы', () => {
    const doc = makeDoc();
    const text = mapStudentFieldToFormField(doc.fields[0]);
    expect(text.type).toBe('TEXT');
    expect(text.rect).toEqual({ x: 10, y: 20, width: 100, height: 20 });
    expect(text.value).toBe('');
    const check = mapStudentFieldToFormField(doc.fields[1]);
    expect(check.type).toBe('CHECKBOX');
    expect(check.value).toBe(false);
    const tf = mapStudentFieldToFormField(doc.fields[2]);
    expect(tf.type).toBe('TRUE_FALSE');
    expect(tf.value).toBe('');
  });
});
