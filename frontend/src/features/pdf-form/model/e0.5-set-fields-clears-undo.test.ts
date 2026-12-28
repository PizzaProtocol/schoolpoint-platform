import { describe, it, expect, beforeEach } from 'vitest';
import { editorReducer } from './editorReducer';
import { INITIAL_STATE, type PdfExerciseField, type EditorState } from './types';
import { makeTestField, makeInitialEditorState } from './testUtils';

/**
 * E0.5 — SET_FIELDS removes manually created field and clears undo stack.
 *
 * Что проверяется:
 *  1. После ручного создания поля (ADD_FIELD) оно присутствует в состоянии.
 *  2. После ручного создания поля в undoStack появляется запись.
 *  3. После операции «Найти поля» (SET_FIELDS) ручное поле исчезает.
 *  4. После SET_FIELDS стек undo пуст.
 *
 * Тест вызывает редакторный редуктор напрямую — это интеграционный тест
 * доменной логики (не мокаем reducer, не мокаем SET_FIELDS/undo).
 */

let state: EditorState;

beforeEach(() => {
  // Чистое начальное состояние перед каждым тестом (изоляция).
  state = makeInitialEditorState();
});

describe('E0.5: SET_FIELDS removes manually created field and clears undo stack', () => {
  it('E0.5.1 — поле, созданное вручную, присутствует в состоянии и добавляет undo-запись', () => {
    const manual = makeTestField({ id: 'manual-1' });

    // Шаг E0.5.1: создаём поле вручную через ADD_FIELD (имитация UI-действия «создать поле»).
    state = editorReducer(state, { type: 'ADD_FIELD', field: manual });

    // Поле должно быть создано и находиться в списке полей.
    expect(state.fields).toHaveLength(1);
    expect(state.fields[0].id).toBe('manual-1');
    // Не относится к AC E0.5 — проверяем, что ADD_FIELD сохраняет переданное имя.
    expect(state.fields[0].name).toBe('field_manual-1');

    // После ручного создания в стеке undo должна появиться запись.
    expect(state.undoStack.length).toBeGreaterThan(0);
  });

  it('E0.5.2 + E0.5.3 — после «Найти поля» (SET_FIELDS) ручное поле исчезает и стек undo пуст', () => {
    const manual = makeTestField({ id: 'manual-1' });
    const detected = makeTestField({
      id: 'detected-1',
      detectionSource: 'OPENCV',
      detectionConfidence: 0.95,
    });

    // E0.5.1: создаём поле вручную.
    state = editorReducer(state, { type: 'ADD_FIELD', field: manual });
    expect(state.fields).toHaveLength(1);
    expect(state.fields[0].id).toBe('manual-1');

    // Фиксируем, что undo-стек не пуст после ручного создания.
    expect(state.undoStack.length).toBeGreaterThan(0);

    // E0.5.2: запускаем операцию «Найти поля» (SET_FIELDS с обнаруженными полями).
    // В реальном коде это делает handleDetectFields в PdfEditorCore:
    //   dispatch({ type: 'SET_FIELDS', fields: detectedFields });
    state = editorReducer(state, { type: 'SET_FIELDS', fields: [detected] });

    // E0.5.3.1: ручное поле должно исчезнуть (SET_FIELDS перезаписывает поля).
    const manualStillPresent = state.fields.some((f) => f.id === 'manual-1');
    expect(manualStillPresent).toBe(
      false,
      'E0.5: ручное поле не должно оставаться после SET_FIELDS (Найти поля)',
    );
    expect(state.fields).toHaveLength(1);
    expect(state.fields[0].id).toBe('detected-1');

    // E0.5.3.2: стек undo должен быть пуст после SET_FIELDS.
    expect(state.undoStack.length).toBe(0, 'E0.5: стек undo должен быть очищен после SET_FIELDS');
    expect(state.redoStack.length).toBe(0, 'E0.5: стек redo также должен быть очищен после SET_FIELDS');
  });

  it('SET_FIELDS с пустым списком полей также очищает undo и удаляет ручное поле', () => {
    const manual = makeTestField({ id: 'manual-2' });

    state = editorReducer(state, { type: 'ADD_FIELD', field: manual });
    expect(state.fields).toHaveLength(1);
    expect(state.undoStack.length).toBeGreaterThan(0);

    // «Найти поля» не нашло ни одного поля — SET_FIELDS с пустым массивом.
    state = editorReducer(state, { type: 'SET_FIELDS', fields: [] });

    expect(state.fields).toHaveLength(0, 'ручное поле должно быть удалено, когда detected fields пуст');
    expect(state.undoStack.length).toBe(0, 'undo-стек должен быть пуст после SET_FIELDS с []');
  });
});
