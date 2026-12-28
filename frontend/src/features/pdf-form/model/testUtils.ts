/**
 * Общие тестовые утилиты для pdf-form.
 * Используются в тестах E0.5 (редюктор) и E0.5.4 (интеграция через компонент).
 */

import { INITIAL_STATE } from './types';
import type { EditorState, PdfExerciseField } from './types';

/**
 * Создаёт тестовое поле PdfExerciseField с переопределяемыми полями.
 * По умолчанию: TEXT, страница 0, DESIGN-корректный rect.
 */
export function makeTestField(
  overrides: Partial<PdfExerciseField> & Pick<PdfExerciseField, 'id'>,
): PdfExerciseField {
  return {
    name: `field_${overrides.id}`,
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 100, y: 100, width: 120, height: 30 },
    value: '',
    required: false,
    readOnly: false,
    fontSize: 12,
    textColor: '#000000',
    ...overrides,
  };
}

/**
 * Создаёт чистое начальное EditorState без подавления типов (as EditorState).
 * INITIAL_STATE уже типизирован как EditorState, поэтому достаточно spread + overrides.
 */
export function makeInitialEditorState(
  overrides: Partial<EditorState> = {},
): EditorState {
  return {
    ...INITIAL_STATE,
    mode: 'DESIGN',
    pageDimensions: { 0: { width: 612, height: 792 } },
    totalPages: 1,
    ...overrides,
  };
}
