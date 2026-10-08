import { describe, it, expect } from 'vitest';
import { editorReducer } from './editorReducer';
import { INITIAL_STATE, type PdfExerciseField } from './types';

function makeField(overrides: Partial<PdfExerciseField> & Pick<PdfExerciseField, 'id'>): PdfExerciseField {
  return {
    name: `field_${overrides.id}`,
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 10, y: 10, width: 100, height: 20 },
    value: 'hello',
    required: false,
    readOnly: false,
    fontSize: 12,
    textColor: '#000000',
    ...overrides,
  };
}

describe('DELETE_FIELD policy', () => {
  it('1. DESIGN selected user-created TEXT -> delete reduces length', () => {
    const f1 = makeField({ id: 'a' });
    const f2 = makeField({ id: 'b' });
    let state = { ...INITIAL_STATE, mode: 'DESIGN' as const, fields: [f1, f2], selectedFieldId: 'a' } as typeof INITIAL_STATE;
    state = editorReducer(state, { type: 'DELETE_FIELD', fieldId: 'a' });
    expect(state.fields.length).toBe(1);
    expect(state.fields[0].id).toBe('b');
    expect(state.selectedFieldId).toBeNull();
  });

  it('2. FILL selected user-created TEXT -> delete blocked (strict separation: FILL is interactive only)', () => {
    const f1 = makeField({ id: 'a' });
    const f2 = makeField({ id: 'b' });
    let state = { ...INITIAL_STATE, mode: 'FILL' as const, fields: [f1, f2], selectedFieldId: 'a' } as typeof INITIAL_STATE;
    const next = editorReducer(state, { type: 'DELETE_FIELD', fieldId: 'a' });
    expect(next).toBe(state);
    expect(next.fields.length).toBe(2);
  });

  it('3. VIEW -> delete blocked', () => {
    const f1 = makeField({ id: 'a' });
    let state = { ...INITIAL_STATE, mode: 'VIEW' as const, fields: [f1], selectedFieldId: 'a' };
    const next = editorReducer(state, { type: 'DELETE_FIELD', fieldId: 'a' });
    expect(next).toBe(state);
    expect(next.fields.length).toBe(1);
  });

  it('6. Imported AcroForm field -> delete blocked in both DESIGN and FILL', () => {
    const imported = makeField({ id: 'imp', importedFromAcroForm: true });
    let stateDesign = { ...INITIAL_STATE, mode: 'DESIGN' as const, fields: [imported] };
    let next = editorReducer(stateDesign, { type: 'DELETE_FIELD', fieldId: 'imp' });
    expect(next).toBe(stateDesign);

    let stateFill = { ...INITIAL_STATE, mode: 'FILL' as const, fields: [imported] };
    next = editorReducer(stateFill, { type: 'DELETE_FIELD', fieldId: 'imp' });
    expect(next).toBe(stateFill);
  });

  it('7. VIEW button absent - reducer blocks', () => {
    const f1 = makeField({ id: 'a' });
    const state = { ...INITIAL_STATE, mode: 'VIEW' as const, fields: [f1] };
    const next = editorReducer(state, { type: 'DELETE_FIELD', fieldId: 'a' });
    expect(next.fields.length).toBe(1);
  });

  it('preserves other fields and pageDimensions', () => {
    const f1 = makeField({ id: 'a', pageIndex: 0 });
    const f2 = makeField({ id: 'b', pageIndex: 1 });
    const state = {
      ...INITIAL_STATE,
      mode: 'DESIGN' as const,
      fields: [f1, f2],
      pageDimensions: { 0: { width: 600, height: 800 }, 1: { width: 600, height: 800 } },
      selectedFieldId: 'a',
    };
    const next = editorReducer(state, { type: 'DELETE_FIELD', fieldId: 'a' });
    expect(next.fields.length).toBe(1);
    expect(next.fields[0].id).toBe('b');
    expect(next.pageDimensions).toBe(state.pageDimensions); // not mutated
    expect(next.fields.find(f => f.id === 'b')).toBeTruthy();
  });

  it('save payload after delete does not contain deleted field', () => {
    const f1 = makeField({ id: 'a', value: 'Иван' });
    const f2 = makeField({ id: 'b', value: 'Петр' });
    let state = { ...INITIAL_STATE, mode: 'DESIGN' as const, fields: [f1, f2] } as typeof INITIAL_STATE;
    state = editorReducer(state, { type: 'DELETE_FIELD', fieldId: 'a' });
    const dtos = state.fields.map((f, idx) => ({
      id: f.id,
      value: f.value == null || f.value === '' ? null : String(f.value),
      sortOrder: idx,
    }));
    expect(dtos.length).toBe(1);
    expect(dtos[0].id).toBe('b');
    expect(dtos[0].value).toBe('Петр');
    expect(dtos.find(d => d.id === 'a')).toBeUndefined();
  });
});
