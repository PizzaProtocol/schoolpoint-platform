export type EditorMode = 'VIEW' | 'FILL' | 'DESIGN';
export type PdfExerciseFieldType = 'TEXT' | 'CHECKBOX';

export interface PdfRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PdfExerciseField {
  id: string;
  name: string;
  type: PdfExerciseFieldType;
  pageIndex: number;
  rect: PdfRect;
  value: string | boolean;
  required: boolean;
  readOnly: boolean;
  fontSize?: number;
  textColor?: string;
  /** Multiple correct answer variants for grading (authoring). Stored as JSON `correct_answers` on backend. */
  correctAnswers?: string[];
  caseSensitive?: boolean;
  exactMatch?: boolean;
  grading?: {
    correctValue: string | boolean;
    caseSensitive?: boolean;
    points: number;
    explanation?: string;
  };
  importedFromAcroForm?: boolean;
}

export interface PdfImportDiagnostics {
  unsupportedFields: Array<{
    pageIndex: number;
    fieldName?: string;
    type: string;
    reason: string;
  }>;
}

export interface PdfExtractionResult {
  fields: PdfExerciseField[];
  diagnostics: PdfImportDiagnostics;
}

export interface EditorState {
  fields: PdfExerciseField[];
  selectedFieldId: string | null;
  mode: EditorMode;
  currentPageIndex: number;
  totalPages: number;
  undoStack: EditorSnapshot[];
  redoStack: EditorSnapshot[];
  pageDimensions: Record<number, { width: number; height: number }>;
  /** Ordered list of source PDF page indices (0-based) included in this exercise. null = all pages. */
  sourcePageIndices: number[] | null;
}

export interface EditorSnapshot {
  readonly fields: readonly PdfExerciseField[];
  readonly sourcePageIndices: readonly number[] | null;
}

export type EditorAction =
  | { type: 'SET_MODE'; mode: EditorMode }
  | { type: 'SET_FIELDS'; fields: PdfExerciseField[] }
  | { type: 'SELECT_FIELD'; fieldId: string | null }
  | { type: 'UPDATE_FIELD_VALUE'; fieldId: string; value: string | boolean }
  | { type: 'ADD_FIELD'; field: PdfExerciseField }
  | { type: 'DELETE_FIELD'; fieldId: string }
  | { type: 'MOVE_FIELD'; fieldId: string; rect: PdfRect }
  | { type: 'RESIZE_FIELD'; fieldId: string; rect: PdfRect }
  | { type: 'RENAME_FIELD'; fieldId: string; name: string }
  | { type: 'SET_FONT_SIZE'; fieldId: string; fontSize: number }
  | { type: 'SET_TEXT_COLOR'; fieldId: string; textColor: string }
  | { type: 'SET_CURRENT_PAGE'; pageIndex: number }
  | { type: 'SET_TOTAL_PAGES'; totalPages: number }
  | { type: 'SET_PAGE_DIMENSIONS'; pageIndex: number; width: number; height: number }
  | { type: 'DELETE_PAGE'; sourcePageIndex: number }
  | { type: 'ADD_PAGES'; sourcePageIndices: number[] | null; totalPages: number }
  | { type: 'UNDO' }
  | { type: 'REDO' };

export const INITIAL_STATE: EditorState = {
  fields: [],
  selectedFieldId: null,
  mode: 'VIEW',
  currentPageIndex: 0,
  totalPages: 0,
  undoStack: [],
  redoStack: [],
  pageDimensions: {},
  sourcePageIndices: null,
};

export function createFormField(
  overrides: Partial<PdfExerciseField> & Pick<PdfExerciseField, 'name' | 'type' | 'pageIndex' | 'rect'>
): PdfExerciseField {
  return {
    id: crypto.randomUUID(),
    value: '',
    required: false,
    readOnly: false,
    ...overrides,
  };
}
