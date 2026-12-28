export type EditorMode = 'VIEW' | 'FILL' | 'DESIGN';
export type PdfExerciseFieldType = 'TEXT' | 'CHECKBOX' | 'TRUE_FALSE';

/** Default font size for new TEXT fields — PDF points. 12pt ≈ 85–90% of typical PDF 14pt at scale, slightly smaller than surrounding text. */
export const DEFAULT_PDF_FIELD_FONT_SIZE_PT = 12;

export interface PdfRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Canonical PDF page bounds in unrotated user space (`page.view` / CropBox):
 * `[x, y, width, height]`. Unlike viewport dimensions, these never swap axes
 * for `/Rotate 90|270` and include the CropBox origin (`xMin/yMin`).
 */
export interface PdfPageBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PdfFieldBaseline {
  x0: number;
  x1: number;
  y: number;
}

/** Raw horizontal line geometry reported by the detector (canonical PDF pt). */
export interface PdfDetectedLine {
  page: number;
  x0: number;
  x1: number;
  y: number;
  thickness?: number | null;
  source: string;
  classifiedAsField: boolean;
}

/** Local-only stable identity for a missed raw-line suggestion (E5). */
export interface PdfSuggestedLine extends PdfDetectedLine {
  id: string;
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
  /**
   * Detector provenance for diagnostics (OPENCV / UNDERSCORE / DOTTED /
   * VECTOR / TEXT_CONTEXT / OCR / ACROFORM). Debug-only: never persisted
   * to the backend (field DTO mapping is an explicit whitelist) and
   * ignored by field equality checks.
   */
  detectionSource?: string;
  /** Raw detector confidence 0..1, if reported. Debug-only, see above. */
  detectionConfidence?: number;
  /** Detector candidateType (e.g. UNDERLINE/LONG_LINE/INLINE_BLANK). Debug-only. */
  detectionCandidateType?: string;
  /** Optional canonical bottom-left baseline/anchor of the detected field. Debug-only. */
  detectionBaseline?: PdfFieldBaseline;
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

import type { PdfAnnotation, AnnotationTool, AnnotationStyle } from './annotationTypes';
import { DEFAULT_ANNOTATION_STYLES, ERASER_SIZE_PRESETS } from './annotationTypes';

export interface EditorState {
  fields: PdfExerciseField[];
  annotations: PdfAnnotation[];
  selectedFieldId: string | null;
  mode: EditorMode;
  currentPageIndex: number;
  totalPages: number;
  undoStack: EditorSnapshot[];
  redoStack: EditorSnapshot[];
  pageDimensions: Record<number, { x?: number; y?: number; width: number; height: number }>;
  /** Ordered list of source PDF page indices (0-based) included in this exercise. null = all pages. */
  sourcePageIndices: number[] | null;
  /** Active annotation tool — not part of undo history */
  annotationTool: AnnotationTool;
  /** Per-tool style preferences — not part of undo history (TEXT_BOX width carries font size) */
  annotationStyles: {
    PENCIL: AnnotationStyle;
    BRUSH: AnnotationStyle;
    TEXT_BOX: AnnotationStyle;
  };
  /** Eraser radius in viewport px — not part of undo */
  eraserRadiusPx: number;
}

export interface EditorSnapshot {
  readonly fields: readonly PdfExerciseField[];
  readonly annotations: readonly PdfAnnotation[];
  readonly sourcePageIndices: readonly number[] | null;
}

/** One-shot server-id reconciliation request applied by the PDF runtime. */
export interface PdfIdReconciliationRequest {
  token: number;
  fieldIdMap?: Record<string, string>;
  annotationIdMap?: Record<string, string>;
}

export type EditorAction =
  | { type: 'SET_MODE'; mode: EditorMode }
  | { type: 'SET_FIELDS'; fields: PdfExerciseField[] }
  | { type: 'MERGE_DETECTED_FIELDS'; fields: PdfExerciseField[]; replaceNonAcroForm?: boolean }
  | { type: 'SELECT_FIELD'; fieldId: string | null }
  | { type: 'UPDATE_FIELD_VALUE'; fieldId: string; value: string | boolean }
  | { type: 'ADD_FIELD'; field: PdfExerciseField; allowInAnyMode?: boolean }
  | { type: 'CONVERT_TEXT_BOX_TO_FIELD'; annotationId: string; field: PdfExerciseField }
  | { type: 'DELETE_FIELD'; fieldId: string }
  | { type: 'MOVE_FIELD'; fieldId: string; rect: PdfRect }
  | { type: 'RESIZE_FIELD'; fieldId: string; rect: PdfRect }
  | { type: 'UPDATE_FIELD_RECT'; fieldId: string; rect: PdfRect }
  | { type: 'RENAME_FIELD'; fieldId: string; name: string }
  | { type: 'SET_FIELD_TYPE'; fieldId: string; fieldType: PdfExerciseFieldType }
  | { type: 'SET_FONT_SIZE'; fieldId: string; fontSize: number }
  | { type: 'SET_TEXT_COLOR'; fieldId: string; textColor: string }
  | { type: 'SET_CURRENT_PAGE'; pageIndex: number }
  | { type: 'SET_TOTAL_PAGES'; totalPages: number }
  | { type: 'SET_PAGE_DIMENSIONS'; pageIndex: number; width: number; height: number; x?: number; y?: number; bounds?: PdfPageBounds }
  | { type: 'DELETE_PAGE'; sourcePageIndex: number }
  | { type: 'ADD_PAGES'; sourcePageIndices: number[] | null; totalPages: number }
  | { type: 'SET_ANNOTATIONS'; annotations: PdfAnnotation[] }
  | { type: 'ADD_ANNOTATION'; annotation: PdfAnnotation }
  | { type: 'UPDATE_ANNOTATION'; annotation: PdfAnnotation }
  | { type: 'DELETE_ANNOTATION'; annotationId: string }
  | { type: 'CLEAR_PAGE_ANNOTATIONS'; pageIndex: number }
  | { type: 'SET_ANNOTATION_TOOL'; tool: AnnotationTool }
  | { type: 'SET_ANNOTATION_STYLE'; tool: Extract<AnnotationTool, 'PENCIL' | 'BRUSH' | 'TEXT_BOX'>; style: Partial<AnnotationStyle> }
  | { type: 'SET_ERASER_SIZE'; radiusPx: number }
  | { type: 'RECONCILE_IDS'; fieldIdMap?: Record<string, string>; annotationIdMap?: Record<string, string> }
  | { type: 'UNDO' }
  | { type: 'REDO' };

export const INITIAL_STATE: EditorState = {
  fields: [],
  annotations: [],
  selectedFieldId: null,
  mode: 'VIEW',
  currentPageIndex: 0,
  totalPages: 0,
  undoStack: [],
  redoStack: [],
  pageDimensions: {},
  sourcePageIndices: null,
  annotationTool: 'SELECT',
  annotationStyles: {
    PENCIL: { ...DEFAULT_ANNOTATION_STYLES.PENCIL },
    BRUSH: { ...DEFAULT_ANNOTATION_STYLES.BRUSH },
    TEXT_BOX: { ...DEFAULT_ANNOTATION_STYLES.TEXT_BOX },
  },
  eraserRadiusPx: ERASER_SIZE_PRESETS.MEDIUM,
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
