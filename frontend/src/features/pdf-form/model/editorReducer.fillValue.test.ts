import { describe, it, expect } from 'vitest';
import { editorReducer } from './editorReducer';
import { INITIAL_STATE, type PdfExerciseField } from './types';

describe('SET_FIELD_TYPE (authoring variant switch)', () => {
  function stateWith(field: PdfExerciseField) {
    return { ...INITIAL_STATE, mode: 'DESIGN' as const, fields: [field] };
  }

  function makeCheckboxField(overrides: Partial<PdfExerciseField> & Pick<PdfExerciseField, 'id'>): PdfExerciseField {
    return {
      name: `field_${overrides.id}`,
      type: 'CHECKBOX',
      pageIndex: 0,
      rect: { x: 50, y: 50, width: 24, height: 24 },
      value: true,
      required: false,
      readOnly: false,
      fontSize: 12,
      textColor: '#000000',
      ...overrides,
    };
  }

  it('CHECKBOX → TRUE_FALSE resets value to empty and pushes undo', () => {
    const before = stateWith(makeCheckboxField({ id: 'f1' }));
    const after = editorReducer(before, { type: 'SET_FIELD_TYPE', fieldId: 'f1', fieldType: 'TRUE_FALSE' });
    expect(after.fields[0].type).toBe('TRUE_FALSE');
    expect(after.fields[0].value).toBe('');
    expect(after.undoStack).toHaveLength(1);
    expect(after.redoStack).toHaveLength(0);
  });

  it('same type is a no-op (no undo entry)', () => {
    const before = stateWith(makeCheckboxField({ id: 'f1' }));
    const after = editorReducer(before, { type: 'SET_FIELD_TYPE', fieldId: 'f1', fieldType: 'CHECKBOX' });
    expect(after.undoStack).toHaveLength(0);
    expect(after.fields[0].value).toBe(true);
  });

  it('rejected outside DESIGN (FILL keeps authoring geometry intact)', () => {
    const before = { ...stateWith(makeCheckboxField({ id: 'f1' })), mode: 'FILL' as const };
    const after = editorReducer(before, { type: 'SET_FIELD_TYPE', fieldId: 'f1', fieldType: 'TEXT' });
    expect(after.fields[0].type).toBe('CHECKBOX');
  });
});

function makeTextField(overrides: Partial<PdfExerciseField> & Pick<PdfExerciseField, 'id'>): PdfExerciseField {
  return {
    name: `field_${overrides.id}`,
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 50, y: 50, width: 150, height: 20 },
    value: '',
    required: false,
    readOnly: false,
    fontSize: 12,
    textColor: '#000000',
    ...overrides,
  };
}

describe('PDF FILL save lifecycle regression', () => {
  it('FILL mode -> TEXT field "Иван" persists through canonical state -> Save payload -> reload', () => {
    // Initial state: one TEXT field empty, FILL mode
    const field = makeTextField({ id: 'field-1', value: '' });
    let state = editorReducer(
      { ...INITIAL_STATE, mode: 'FILL', fields: [field] },
      { type: 'SET_MODE', mode: 'FILL' },
    );
    // Ensure mode FILL
    expect(state.mode).toBe('FILL');
    expect(state.fields[0].value).toBe('');

    // User types "Иван" via UPDATE_FIELD_VALUE (direct canonical binding)
    state = editorReducer(state, { type: 'UPDATE_FIELD_VALUE', fieldId: 'field-1', value: 'Иван' });

    // Canonical state must contain "Иван"
    expect(state.fields[0].value).toBe('Иван');

    // Save payload formation (ExerciseEditorPage / PdfQuestionComposer mapping)
    const fieldDtos = state.fields.map((f, idx) => ({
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

    // Payload must contain "Иван"
    expect(fieldDtos[0].value).toBe('Иван');

    // Simulate backend persistence & reload: DTO -> toPdfFields mapping (PdfQuestionComposer / InteractivePdfCard)
    function mapDtoToField(dto: (typeof fieldDtos)[number]): PdfExerciseField {
      const rawValue = (dto as unknown as { value?: string | null }).value;
      const isCheckbox = dto.fieldType === 'CHECKBOX';
      const value: string | boolean = rawValue == null ? '' : isCheckbox ? rawValue === 'true' : rawValue;
      return {
        id: dto.id,
        name: dto.name,
        type: (isCheckbox ? 'CHECKBOX' : 'TEXT') as PdfExerciseField['type'],
        pageIndex: dto.pageIndex,
        rect: { x: dto.x, y: dto.y, width: dto.width, height: dto.height },
        value,
        required: dto.required,
        readOnly: dto.readOnly,
        fontSize: (dto as unknown as { fontSize?: number }).fontSize ?? 12,
        textColor: (dto as unknown as { textColor?: string }).textColor ?? '#000000',
      };
    }

    const reloadedFields = fieldDtos.map(mapDtoToField);

    // After reload field.value must be "Иван"
    expect(reloadedFields[0].value).toBe('Иван');
    expect(String(reloadedFields[0].value ?? '')).toBe('Иван');
  });

  it('tolerant fieldId: accepts both fieldId and id keys', () => {
    const field = makeTextField({ id: 'field-2', value: '' });
    let state = { ...INITIAL_STATE, mode: 'FILL' as const, fields: [field] } as typeof INITIAL_STATE;

    // Dispatch with fieldId (canonical)
    state = editorReducer(state, { type: 'UPDATE_FIELD_VALUE', fieldId: 'field-2', value: 'Test' } as any);
    expect(state.fields[0].value).toBe('Test');

    // Dispatch with id fallback (robustness)
    state = editorReducer(state, { type: 'UPDATE_FIELD_VALUE', fieldId: undefined as unknown as string, value: 'Fallback' } as unknown as any);
    // Since targetId missing, state unchanged
    expect(state.fields[0].value).toBe('Test');

    // Dispatch with id key
    state = editorReducer(state, { type: 'UPDATE_FIELD_VALUE', value: 'ViaId' } as unknown as any);
    // Our reducer handles action.id fallback, but type says fieldId required; simulate id
    const withId = { type: 'UPDATE_FIELD_VALUE', id: 'field-2', value: 'ViaId' } as unknown as any;
    state = editorReducer(state, withId);
    expect(state.fields[0].value).toBe('ViaId');
  });

  it('VIEW mode blocks UPDATE_FIELD_VALUE', () => {
    const field = makeTextField({ id: 'field-3', value: 'Initial' });
    const state = editorReducer(
      { ...INITIAL_STATE, mode: 'VIEW', fields: [field] },
      { type: 'UPDATE_FIELD_VALUE', fieldId: 'field-3', value: 'Hacked' },
    );
    expect(state.fields[0].value).toBe('Initial');
  });

  it('no-op UPDATE_FIELD_VALUE does not create new array (stale render avoidance)', () => {
    const field = makeTextField({ id: 'field-4', value: 'Same' });
    const initial = { ...INITIAL_STATE, mode: 'FILL' as const, fields: [field] } as typeof INITIAL_STATE;
    const next = editorReducer(initial, { type: 'UPDATE_FIELD_VALUE', fieldId: 'field-4', value: 'Same' });
    expect(next).toBe(initial); // same reference, no new array
  });
});
