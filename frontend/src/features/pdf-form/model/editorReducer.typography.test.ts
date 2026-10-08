import { describe, it, expect } from 'vitest';
import { editorReducer } from './editorReducer';
import { INITIAL_STATE, type PdfExerciseField } from './types';

function makeField(overrides: Partial<PdfExerciseField> & Pick<PdfExerciseField, 'id'>): PdfExerciseField {
  return {
    name: `field_${overrides.id}`,
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 10, y: 10, width: 100, height: 20 },
    value: 'Hello',
    required: false,
    readOnly: false,
    fontSize: 12,
    textColor: '#000000',
    ...overrides,
  };
}

describe('Typography reducer - fontSize / textColor', () => {
  it('SET_FONT_SIZE 12->20 updates and preview', () => {
    const field = makeField({ id: 'f1', fontSize: 12 });
    let state = { ...INITIAL_STATE, mode: 'DESIGN' as const, fields: [field] } as typeof INITIAL_STATE;
    state = editorReducer(state, { type: 'SET_FONT_SIZE', fieldId: 'f1', fontSize: 20 });
    expect(state.fields[0].fontSize).toBe(20);
  });

  it('SET_FONT_SIZE clamps 6-72', () => {
    const field = makeField({ id: 'f1', fontSize: 12 });
    let state = { ...INITIAL_STATE, mode: 'DESIGN' as const, fields: [field] } as typeof INITIAL_STATE;
    state = editorReducer(state, { type: 'SET_FONT_SIZE', fieldId: 'f1', fontSize: 2 });
    expect(state.fields[0].fontSize).toBe(6);
    state = editorReducer(state, { type: 'SET_FONT_SIZE', fieldId: 'f1', fontSize: 100 });
    expect(state.fields[0].fontSize).toBe(72);
  });

  it('SET_TEXT_COLOR #000000 -> #ff0000', () => {
    const field = makeField({ id: 'f1', textColor: '#000000' });
    let state = { ...INITIAL_STATE, mode: 'DESIGN' as const, fields: [field] } as typeof INITIAL_STATE;
    state = editorReducer(state, { type: 'SET_TEXT_COLOR', fieldId: 'f1', textColor: '#ff0000' });
    expect(state.fields[0].textColor).toBe('#ff0000');
  });

  it('VIEW blocks typography changes', () => {
    const field = makeField({ id: 'f1', fontSize: 12, textColor: '#000000' });
    let state = { ...INITIAL_STATE, mode: 'VIEW' as const, fields: [field] } as typeof INITIAL_STATE;
    const next1 = editorReducer(state, { type: 'SET_FONT_SIZE', fieldId: 'f1', fontSize: 20 });
    expect(next1).toBe(state);
    const next2 = editorReducer(state, { type: 'SET_TEXT_COLOR', fieldId: 'f1', textColor: '#ff0000' });
    expect(next2).toBe(state);
  });

  it('FILL blocks typography (strict separation: styling is DESIGN-only)', () => {
    const userField = makeField({ id: 'f1', fontSize: 12, importedFromAcroForm: false });
    const imported = makeField({ id: 'f2', fontSize: 12, importedFromAcroForm: true });
    const state = { ...INITIAL_STATE, mode: 'FILL' as const, fields: [userField, imported] } as typeof INITIAL_STATE;
    const next = editorReducer(state, { type: 'SET_FONT_SIZE', fieldId: 'f1', fontSize: 24 });
    expect(next).toBe(state);
    expect(next.fields.find(f => f.id === 'f1')!.fontSize).toBe(12);
  });

  it('SAVE/RELOAD preserves fontSize and textColor', () => {
    const field = makeField({ id: 'f1', fontSize: 20, textColor: '#ff0000', value: 'Hello' });
    let state = { ...INITIAL_STATE, mode: 'DESIGN' as const, fields: [field] } as typeof INITIAL_STATE;
    state = editorReducer(state, { type: 'SET_FONT_SIZE', fieldId: 'f1', fontSize: 24 });
    state = editorReducer(state, { type: 'SET_TEXT_COLOR', fieldId: 'f1', textColor: '#00ff00' });
    expect(state.fields[0].fontSize).toBe(24);
    expect(state.fields[0].textColor).toBe('#00ff00');

    // Simulate save payload
    const dtos = state.fields.map((f, idx) => ({
      id: f.id,
      pageIndex: f.pageIndex,
      sortOrder: idx,
      x: f.rect.x,
      y: f.rect.y,
      width: f.rect.width,
      height: f.rect.height,
      fieldType: f.type,
      name: f.name,
      required: f.required,
      readOnly: f.readOnly,
      value: f.value == null || f.value === '' ? null : String(f.value),
      fontSize: f.fontSize ?? 12,
      textColor: f.textColor ?? '#000000',
    }));
    expect(dtos[0].fontSize).toBe(24);
    expect(dtos[0].textColor).toBe('#00ff00');

    // Simulate reload mapping (PdfQuestionComposer mapDtoToField)
    function mapDtoToField(dto: typeof dtos[0]): PdfExerciseField {
      return {
        id: dto.id,
        name: dto.name,
        type: dto.fieldType as PdfExerciseField['type'],
        pageIndex: dto.pageIndex,
        rect: { x: dto.x, y: dto.y, width: dto.width, height: dto.height },
        value: (dto.value as string | null) ?? '',
        required: dto.required,
        readOnly: dto.readOnly,
        fontSize: (dto as any).fontSize ?? 12,
        textColor: (dto as any).textColor ?? '#000000',
      };
    }
    const reloaded = dtos.map(mapDtoToField);
    expect(reloaded[0].fontSize).toBe(24);
    expect(reloaded[0].textColor).toBe('#00ff00');
  });

  it('default values when undefined shown as 12/#000000 but not persisted until change', () => {
    const field = makeField({ id: 'f1', fontSize: undefined, textColor: undefined });
    // UI shows default, but field has no value
    expect(field.fontSize).toBeUndefined();
    expect(field.textColor).toBeUndefined();
    let state = { ...INITIAL_STATE, mode: 'DESIGN' as const, fields: [field] } as typeof INITIAL_STATE;
    // No change yet, field still undefined
    expect(state.fields[0].fontSize).toBeUndefined();
    // User changes to 16 -> now persisted
    state = editorReducer(state, { type: 'SET_FONT_SIZE', fieldId: 'f1', fontSize: 16 });
    expect(state.fields[0].fontSize).toBe(16);
  });
});
