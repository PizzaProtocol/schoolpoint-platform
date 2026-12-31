import React, { useReducer, useCallback, useState, useMemo, useEffect, useRef } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { EditorMode, EditorState, PdfExerciseField, PdfExerciseFieldType, PdfIdReconciliationRequest } from '../model/types';
import type { TextLayerResponse } from '../api/textLayerClient';
import type { AnnotationStyle, AnnotationTool, PdfAnnotation, PdfPoint } from '../model/annotationTypes';
import { INITIAL_STATE, DEFAULT_PDF_FIELD_FONT_SIZE_PT } from '../model/types';
import { editorReducer } from '../model/editorReducer';
import { usePdfHistory } from '../hooks/usePdfHistory';
import { usePdfFormFill } from '../hooks/usePdfFormFill';
import { arePdfFieldsSemanticallyEqual } from '../model/arePdfFieldsEqual';
import { arePdfAnnotationsEqual } from '../model/arePdfAnnotationsEqual';
import { serializePdf, createDownloadBlob } from '../pdf/pdfSerializer';
import { mergePdfBuffersSelected } from '../pdf/pdfMerger';
import { getNextTabTarget } from '../model/tabNavigation';
import { PdfToolbar } from './PdfToolbar';
import { PdfViewer } from './PdfViewer';
import type { TextBoxPlacementRequest } from './PdfTextAnnotationLayer';
import { withTextBoxFontSize, withTextBoxColor, textBoxFramePdf, textBoxExtentPdf } from '../model/textBoxLogic';
import { clampRectToPage } from '../pdf/pdfCoordinates';
import { PdfFieldProperties } from './PdfFieldProperties';
import { PdfPreviewDialog } from './PdfPreviewDialog';
import { AddPagesDialog } from './AddPagesDialog';
import { PdfSuggestionActionsBar } from './PdfSuggestionOverlay';
import { Box, Alert, Button, Snackbar } from '@mui/material';
import { ThemeProvider as MuiThemeProvider, useTheme } from '@mui/material/styles';
import { buildPdfShellTheme } from '../model/pdfShellTheme';
import { usePdfTheme } from '../hooks/usePdfTheme';
import { usePdfNightMode } from '../hooks/usePdfNightMode';
import { usePdfDetectionSuggestions } from '../hooks/usePdfDetectionSuggestions';
import { ConfirmDialog } from '../../../shared/design-system/components/ConfirmDialog';

/**
 * Runtime slice owned by the shared PDF editor core. Exercise callers
 * subscribe through `onFieldsChange` / `onSourcePageIndicesChange` (existing
 * contract); Lesson subscribes through `onRuntimeSliceChange` and projects
 * the persisted subset into its document (Canvas layout stays outside).
 */
export interface PdfEditorRuntimeSlice {
  fields: PdfExerciseField[];
  annotations: PdfAnnotation[];
  sourcePageIndices: number[] | null;
}

export interface PdfEditorCoreProps {
  pdf: PDFDocumentProxy;
  initialFields: PdfExerciseField[];
  initialAnnotations?: PdfAnnotation[];
  numPages: number;
  initialSourcePageIndices?: number[] | null;
  /** Logical (navigable) initial page. Absent/malformed → 0, clamped. */
  initialPageIndex?: number;
  /** Runtime mode seed. Exercise default (`VIEW`); Lesson passes `FILL`. */
  initialMode?: EditorMode;
  /** Forces `VIEW` at render time (read-only sessions). Toolbar stays. */
  readOnly?: boolean;
  /**
   * `'persist'` (default, Exercise): FILL input dispatches `UPDATE_FIELD_VALUE`
   * into the runtime reducer. `'ephemeral'` (Lesson): values live only in
   * `usePdfFormFill` and never enter the reducer nor persistence.
   */
  fillPersistence?: 'persist' | 'ephemeral';
  /**
   * Exercise-only surface (Detect, Save Fillable/Flatten, Add/Delete pages,
   * Preview, field properties sidebar, dialogs). Absent/false = the sections
   * stay hidden (generic embedding, e.g. a Lesson canvas node). Existing
   * exercise callers pass `true` and see byte-identical UI.
   */
  enableExerciseActions?: boolean;
  /**
   * Lesson parity surface: the SAME authoring sections as
   * `enableExerciseActions` (Detect, Save Fillable/Flatten, Add/Delete pages,
   * Preview, field properties sidebar, dialogs) enabled for the Lesson PDF
   * block. Internally ORed with `enableExerciseActions`, so Exercise callers
   * are unaffected. TRUE_FALSE stays excluded on the Lesson surface through
   * `PdfFieldProperties.allowedTypes` (lesson content model is TEXT/CHECKBOX).
   */
  enableLessonActions?: boolean;
  /**
   * Text layer for search + text-selection actions. Absent/null = no layer
   * (existing callers, incl. Exercise, see byte-identical behavior — search
   * UI renders but finds nothing). Lesson passes the fetched layer.
   */
  textLayer?: TextLayerResponse | null;
  /**
   * Hides the `PdfToolbar` row (view-only): the viewer flex-fills the freed
   * space while the runtime (page, zoom, tool, mode, annotations, fields)
   * stays mounted and untouched, so showing it again restores the exact
   * working state. Omitted/false = toolbar visible (existing callers,
   * incl. Exercise, see byte-identical UI).
   */
  toolbarHidden?: boolean;
  /** Called when PDF bytes change due to add pages merge. Parent should reload pdf proxy. */
  onPdfBytesChange?: (buffer: ArrayBuffer, pageCount: number) => void | Promise<void>;
  onFieldsChange?: (fields: PdfExerciseField[]) => void;
  onAnnotationsChange?: (annotations: PdfAnnotation[]) => void;
  /** Non-blocking warning from AcroForm extraction (E1.5). */
  extractionError?: string | null;
  onSourcePageIndicesChange?: (indices: number[] | null) => void;
  onRuntimeSliceChange?: (slice: PdfEditorRuntimeSlice) => void;
  /** One-shot server-id reconciliation (RECONCILE_IDS + fill values remap). */
  idReconciliation?: PdfIdReconciliationRequest | null;
  /**
   * External state adoption (Lesson conflict-reload path): when defined, the
   * core dispatches `SET_FIELDS` / `SET_ANNOTATIONS` iff the value differs
   * semantically from runtime state. `undefined` = no sync (Exercise).
   */
  externalFields?: PdfExerciseField[] | null;
  externalAnnotations?: PdfAnnotation[] | null;
}

function clampInitialPage(raw: number | undefined, effectiveCount: number): number {
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0) return 0;
  if (effectiveCount > 0) return Math.min(raw, effectiveCount - 1);
  return raw;
}

/** Lesson content model (`block-pdf.json` enum): TRUE_FALSE is Exercise-only. */
const LESSON_PDF_FIELD_TYPES: readonly PdfExerciseFieldType[] = ['TEXT', 'CHECKBOX'];

/**
 * Shared PDF editor runtime — the SINGLE assembly of the Exercise PDF
 * pipeline (`PdfToolbar` → `PdfViewer` → `PdfPage` → shared layers) over the
 * existing `editorReducer` state machine.
 *
 * Used directly by Exercise (`PdfFormEditor`, thin wrapper) and by Lesson
 * (thin canvas boundary that only downloads bytes, seeds from its document
 * and projects the persisted slice back). No Lesson/Canvas/ReactFlow
 * knowledge lives here: the boundary talks through props and callbacks.
 *
 * Canvas concerns (position/size/drag/resize/selection, zoom) stay outside:
 * resize changes the container (width-driven re-raster in `PdfPage`), never
 * canonical coordinates; Canvas zoom and PDF zoom are independent.
 */
export function PdfEditorCore({
  pdf,
  initialFields,
  initialAnnotations = [],
  numPages,
  initialSourcePageIndices = null,
  initialPageIndex,
  initialMode,
  readOnly,
  fillPersistence = 'persist',
  enableExerciseActions = false,
  enableLessonActions = false,
  textLayer,
  onPdfBytesChange,
  onFieldsChange,
  onAnnotationsChange,
  extractionError,
  onSourcePageIndicesChange,
  onRuntimeSliceChange,
  idReconciliation,
  externalFields,
  externalAnnotations,
  toolbarHidden = false,
}: PdfEditorCoreProps): React.JSX.Element {
  const [state, dispatch] = useReducer(editorReducer, {
    ...INITIAL_STATE,
    fields: structuredClone(initialFields),
    annotations: structuredClone(initialAnnotations),
    totalPages: numPages,
    sourcePageIndices: initialSourcePageIndices ? [...initialSourcePageIndices] : null,
    mode: initialMode ?? INITIAL_STATE.mode,
    currentPageIndex: clampInitialPage(
      initialPageIndex,
      initialSourcePageIndices != null ? initialSourcePageIndices.length : numPages,
    ),
  } as EditorState);

  // Read-only sessions get a pure viewer: VIEW mode has no authoring gestures
  // by reducer construction, so every structural dispatch is a no-op there.
  const mode: EditorMode = readOnly ? 'VIEW' : state.mode;
  const ephemeralFill = fillPersistence === 'ephemeral';
  // Authoring surface visibility: Exercise (`enableExerciseActions`) and the
  // Lesson PDF block (`enableLessonActions`) share the SAME sections and
  // handlers — the flag is purely additive, so existing exercise callers keep
  // byte-identical behavior and generic embeddings (neither flag) stay bare.
  const surfaceActions = enableExerciseActions || enableLessonActions;

  // Scoped PDF shell theme (Phase 1 provider, Phase 2 builder): the provider
  // in the render output is ALWAYS mounted (stable tree — switching never
  // remounts PdfViewer/PdfPage and never resets page/zoom/search/annotations/
  // fill state). `system` passes the live app theme object through (mode +
  // accent follow the app automatically); forced modes reuse the matching
  // base theme with the live user accent and the ruRU locale re-applied
  // (`buildPdfShellTheme`, mirroring the app ThemeProvider). The page canvas
  // itself stays untouched (no filters, no PDF.js option changes).
  const appTheme = useTheme();
  const pdfTheme = usePdfTheme();
  // Page night mode (Phase 3): independent boolean, canvas-only presentation.
  // Never linked to the shell preference — any shell/night combination works.
  const pdfNight = usePdfNightMode();
  const scopedPdfTheme = useMemo(
    () => buildPdfShellTheme(pdfTheme.preference, pdfTheme.effective, appTheme),
    [pdfTheme.preference, pdfTheme.effective, appTheme],
  );

  const [exportError, setExportError] = useState<string | null>(null);
  const [replaceSuggestionsConfirmOpen, setReplaceSuggestionsConfirmOpen] = useState(false);
  const [deletePageConfirmOpen, setDeletePageConfirmOpen] = useState(false);
  const [pendingDeletePageIndex, setPendingDeletePageIndex] = useState<number | null>(null);
  const [isAddingPages, setIsAddingPages] = useState(false);
  const [addPagesSuccess, setAddPagesSuccess] = useState<string | null>(null);
  const addPagesInputRef = useRef<HTMLInputElement>(null);

  // Latest logical page mapping for async structural ops: handleAddPagesDialogConfirm
  // awaits mergePdfBuffersSelected, so the closure snapshot of state.sourcePageIndices
  // may be stale if DELETE_PAGE lands mid-merge. Reading this ref after the await
  // keeps the concurrent deletion instead of resurrecting the removed page.
  const sourcePageIndicesRef = useRef(state.sourcePageIndices);
  useEffect(() => {
    sourcePageIndicesRef.current = state.sourcePageIndices;
  }, [state.sourcePageIndices]);

  // Add pages modal state (selection of external PDF pages)
  const [addPagesDialogOpen, setAddPagesDialogOpen] = useState(false);
  const [pendingAddPagesBytes, setPendingAddPagesBytes] = useState<ArrayBuffer | null>(null);

  const [zoom, setZoom] = useState(1);
  const handleZoomIn = useCallback(() => setZoom((z) => Math.min(2, Math.round((z + 0.1) * 10) / 10)), []);
  const handleZoomOut = useCallback(() => setZoom((z) => Math.max(0.5, Math.round((z - 0.1) * 10) / 10)), []);
  const handleZoomReset = useCallback(() => setZoom(1), []);

  // ── Preview PDF state ──────────────────────────
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isPreviewGenerating, setIsPreviewGenerating] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  // Track mounted state to avoid state updates after unmount.
  // Mount-only effect: never tied to previewUrl, so preview Blob URL
  // rotations cannot falsely flip the flag mid-generation.
  const mountedRef = useRef(true);
  // Generation counter to handle race between handlePreview and handlePreviewClose
  const previewGenerationRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Preview Blob URL lifetime only: revokes the previous URL when it is
  // replaced and the current one on unmount. Never touches mountedRef.
  useEffect(() => {
    if (!previewUrl) return;
    return () => {
      URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    onFieldsChange?.(state.fields);
  }, [state.fields, onFieldsChange]);

  useEffect(() => {
    onAnnotationsChange?.(state.annotations);
  }, [state.annotations, onAnnotationsChange]);

  useEffect(() => {
    onSourcePageIndicesChange?.(state.sourcePageIndices);
  }, [state.sourcePageIndices, onSourcePageIndicesChange]);

  useEffect(() => {
    onRuntimeSliceChange?.({
      fields: state.fields,
      annotations: state.annotations,
      sourcePageIndices: state.sourcePageIndices,
    });
  }, [state.fields, state.annotations, state.sourcePageIndices, onRuntimeSliceChange]);

  // External-state adoption (Lesson only; Exercise never passes these):
  // semantically identical values never dispatch (no history/notify churn),
  // and runtime state is cloned so it never aliases foreign objects.
  useEffect(() => {
    if (externalFields === undefined) return;
    const next = externalFields ?? [];
    if (!arePdfFieldsSemanticallyEqual(state.fields, next)) {
      dispatch({ type: 'SET_FIELDS', fields: structuredClone(next) });
    }
  }, [externalFields, state.fields]);

  useEffect(() => {
    if (externalAnnotations === undefined) return;
    const next = externalAnnotations ?? [];
    if (!arePdfAnnotationsEqual(state.annotations, next)) {
      dispatch({ type: 'SET_ANNOTATIONS', annotations: structuredClone(next) });
    }
  }, [externalAnnotations, state.annotations]);

  usePdfHistory({
    dispatch,
    canUndo: state.undoStack.length > 0,
    canRedo: state.redoStack.length > 0,
  });

  const fill = usePdfFormFill({ fields: state.fields });
  const { reconcileFieldIds } = fill;

  const detection = usePdfDetectionSuggestions({
    pdf,
    existingFields: state.fields,
    dispatch,
    onError: setExportError,
  });
  const {
    isDetecting,
    suggestedFields,
    suggestedLines,
    detectMessage,
    applyNotice,
    hasSuggestions,
    detect,
    acceptField,
    rejectField,
    acceptAll,
    acceptPage,
    acceptLine,
    clearSuggestions,
    replaceNonAcroForm,
    dismissApplyNotice,
    clearDetectMessage,
  } = detection;

  // Apply server-generated IDs after persistence (fields + annotations + undo/redo snapshots + fill values).
  useEffect(() => {
    if (!idReconciliation) return;
    const fieldIdMap = idReconciliation.fieldIdMap ?? {};
    const annotationIdMap = idReconciliation.annotationIdMap ?? {};
    const hasFieldMap = Object.keys(fieldIdMap).length > 0;
    const hasAnnotationMap = Object.keys(annotationIdMap).length > 0;
    if (!hasFieldMap && !hasAnnotationMap) return;
    if (hasFieldMap) reconcileFieldIds(fieldIdMap);
    dispatch({
      type: 'RECONCILE_IDS',
      fieldIdMap: hasFieldMap ? fieldIdMap : undefined,
      annotationIdMap: hasAnnotationMap ? annotationIdMap : undefined,
    });
  }, [idReconciliation, reconcileFieldIds]);

  const handleFillValueChange = useCallback(
    (fieldId: string, value: string | boolean) => {
      fill.setFieldValue(fieldId, value as unknown as import('../model/fillTypes').FieldValue);
      if (!ephemeralFill) {
        dispatch({ type: 'UPDATE_FIELD_VALUE', fieldId, value });
      }
    },
    [fill, ephemeralFill],
  );

  const handleModeChange = useCallback((nextMode: EditorMode) => {
    if (readOnly) return;
    dispatch({ type: 'SET_MODE', mode: nextMode });
    dismissApplyNotice();
    if (nextMode === 'FILL') clearDetectMessage();
  }, [readOnly, dismissApplyNotice, clearDetectMessage]);

  const handleFieldSelect = useCallback((fieldId: string | null) => {
    dispatch({ type: 'SELECT_FIELD', fieldId });
  }, []);

  // Structural value path (FILL overlay). Lesson passes the ephemeral mode
  // and keeps this a dead-safe no-op: FILL input flows exclusively through
  // `usePdfFormFill` and must never enter the runtime reducer nor persistence.
  const handleFieldValueChange = useCallback((fieldId: string, value: string | boolean) => {
    if (ephemeralFill) return;
    dispatch({ type: 'UPDATE_FIELD_VALUE', fieldId, value });
  }, [ephemeralFill]);

  const handleFieldAdd = useCallback((field: PdfExerciseField) => {
    dispatch({ type: 'ADD_FIELD', field });
  }, []);

  const handleFieldDelete = useCallback((fieldId: string) => {
    dispatch({ type: 'DELETE_FIELD', fieldId });
  }, []);

  const handleFieldMove = useCallback((fieldId: string, rect: { x: number; y: number; width: number; height: number }) => {
    dispatch({ type: 'MOVE_FIELD', fieldId, rect });
  }, []);

  const handleFieldResize = useCallback((fieldId: string, rect: { x: number; y: number; width: number; height: number }) => {
    // FILL author resize uses UPDATE_FIELD_RECT; other modes keep the
    // historical RESIZE_FIELD contract.
    dispatch({ type: mode === 'FILL' ? 'UPDATE_FIELD_RECT' : 'RESIZE_FIELD', fieldId, rect });
  }, [mode]);

  const handleFieldRename = useCallback((fieldId: string, name: string) => {
    dispatch({ type: 'RENAME_FIELD', fieldId, name });
  }, []);

  const handleFieldTypeChange = useCallback((fieldId: string, fieldType: import('../model/types').PdfExerciseFieldType) => {
    dispatch({ type: 'SET_FIELD_TYPE', fieldId, fieldType });
  }, []);

  const handleFontSizeChange = useCallback((fieldId: string, fontSize: number) => {
    dispatch({ type: 'SET_FONT_SIZE', fieldId, fontSize });
  }, []);

  const handleTextColorChange = useCallback((fieldId: string, textColor: string) => {
    dispatch({ type: 'SET_TEXT_COLOR', fieldId, textColor });
  }, []);

  // Instant TEXT_BOX creation: every toolbar click is a new command identity
  // (fresh nonce) that appends an independent draft — never a singleton.
  // The tool stays armed like PENCIL/BRUSH (commit only clears the transient
  // request); disarm happens on explicit tool switch, last-draft Escape, or
  // mode change, so repeated Тт clicks keep working.
  const [textBoxRequest, setTextBoxRequest] = useState<TextBoxPlacementRequest | null>(null);
  const [fieldPlacementActive, setFieldPlacementActive] = useState(false);
  const pendingFillFocusRef = useRef<string | null>(null);

  const handleAnnotationCommit = useCallback((annotation: PdfAnnotation) => {
    dispatch({ type: 'ADD_ANNOTATION', annotation });
    if (annotation.type === 'TEXT_BOX') {
      setTextBoxRequest(null);
    }
  }, []);

  // Last-draft Escape clears the transient request but keeps the tool armed
  // (like PENCIL/BRUSH): existing boxes stay movable/resizable/editable
  // without spawning a replacement draft. Disarm happens on explicit tool
  // switch or mode change.
  const handleTextBoxCancel = useCallback(() => {
    setTextBoxRequest(null);
  }, []);

  const handleAnnotationUpdate = useCallback((annotation: PdfAnnotation) => {
    dispatch({ type: 'UPDATE_ANNOTATION', annotation });
  }, []);

  // Selected TEXT_BOX mirrored from the annotation layer (per-page layers
  // report here): the toolbar shows its font size and edits apply to it.
  // Declared before `handleAnnotationDelete` so the callback closes over an
  // already-initialised setter instead of a binding that is still in TDZ.
  const [selectedTextBoxId, setSelectedTextBoxId] = useState<string | null>(null);

  const handleAnnotationDelete = useCallback((annotationId: string) => {
    dispatch({ type: 'DELETE_ANNOTATION', annotationId });
    setSelectedTextBoxId((prev) => (prev === annotationId ? null : prev));
  }, []);

  const handleTextBoxSelectionChange = useCallback((annotationId: string | null) => {
    setSelectedTextBoxId(annotationId);
  }, []);

  const selectedTextBox = useMemo(
    () => state.annotations.find((a) => a.id === selectedTextBoxId && a.type === 'TEXT_BOX') ?? null,
    [state.annotations, selectedTextBoxId],
  );
  const effectiveTextBoxFontSize = selectedTextBox?.fontSize ?? state.annotationStyles.TEXT_BOX.width;

  // Dual-write: the size becomes the tool style (new TEXT_BOXes use it) and,
  // when a box is selected, applies to that box immediately (existing PT
  // storage, existing UPDATE_ANNOTATION + persist pipeline).
  const handleTextBoxFontSizeChange = useCallback((fontSize: number) => {
    dispatch({ type: 'SET_ANNOTATION_STYLE', tool: 'TEXT_BOX', style: { width: fontSize } });
    const target = state.annotations.find((a) => a.id === selectedTextBoxId && a.type === 'TEXT_BOX');
    if (target) {
      const updated = withTextBoxFontSize(target, fontSize);
      if (updated && updated !== target) dispatch({ type: 'UPDATE_ANNOTATION', annotation: updated });
    }
  }, [state.annotations, selectedTextBoxId]);

  const effectiveTextBoxColor = selectedTextBox?.color ?? state.annotationStyles.TEXT_BOX.color;

  // Dual-write, mirror of font size: tool style for new boxes + immediate
  // update of the selected box (existing color storage + pipeline).
  const handleTextBoxColorChange = useCallback((color: string) => {
    dispatch({ type: 'SET_ANNOTATION_STYLE', tool: 'TEXT_BOX', style: { color } });
    const target = state.annotations.find((a) => a.id === selectedTextBoxId && a.type === 'TEXT_BOX');
    if (target) {
      const updated = withTextBoxColor(target, color);
      if (updated && updated !== target) dispatch({ type: 'UPDATE_ANNOTATION', annotation: updated });
    }
  }, [state.annotations, selectedTextBoxId]);

  const handleAnnotationToolChange = useCallback((tool: AnnotationTool) => {
    // Unified authoring rule: creation tools are FILL-only.
    if (readOnly || mode !== 'FILL') return;
    if (tool === 'TEXT_BOX') {
      // Toggle the 1-click text tool in FILL. A second click on «Т» turns
      // it off and returns normal field input.
      const nextTool: AnnotationTool = state.annotationTool === 'TEXT_BOX' ? 'SELECT' : 'TEXT_BOX';
      setTextBoxRequest(null);
      setFieldPlacementActive(false);
      dispatch({ type: 'SET_ANNOTATION_TOOL', tool: nextTool });
      return;
    }
    if (tool !== 'SELECT') setTextBoxRequest(null);
    if (tool === 'SELECT') setFieldPlacementActive(false);
    dispatch({ type: 'SET_ANNOTATION_TOOL', tool });
  }, [state.annotationTool, readOnly, mode]);

  const handleTextToolDisarm = useCallback(() => {
    if (state.annotationTool !== 'TEXT_BOX') return;
    setTextBoxRequest(null);
    dispatch({ type: 'SET_ANNOTATION_TOOL', tool: 'SELECT' });
  }, [state.annotationTool]);

  const handleFieldPlacementToggle = useCallback(() => {
    if (readOnly || mode !== 'FILL') return;
    if (fieldPlacementActive) {
      setFieldPlacementActive(false);
      return;
    }
    setFieldPlacementActive(true);
    setTextBoxRequest(null);
    if (state.annotationTool !== 'SELECT') {
      dispatch({ type: 'SET_ANNOTATION_TOOL', tool: 'SELECT' });
    }
  }, [readOnly, mode, fieldPlacementActive, state.annotationTool]);

  useEffect(() => {
    if (!fieldPlacementActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setFieldPlacementActive(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fieldPlacementActive]);

  // Authoring state is FILL-only: leaving FILL disarms placement and the
  // one-click text tool so FILL/VIEW stay fill/preview-only surfaces.
  useEffect(() => {
    if (mode === 'FILL') return;
    if (fieldPlacementActive) setFieldPlacementActive(false);
    if (textBoxRequest) setTextBoxRequest(null);
    if (state.annotationTool !== 'SELECT') {
      dispatch({ type: 'SET_ANNOTATION_TOOL', tool: 'SELECT' });
    }
  }, [mode, fieldPlacementActive, textBoxRequest, state.annotationTool]);

  // Escape disarms the armed 1-click text tool when no inline editor owns the key.
  useEffect(() => {
    if (readOnly || state.annotationTool !== 'TEXT_BOX') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('input, textarea, select, [contenteditable="true"], [data-slate-editor]')) return;
      handleTextToolDisarm();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [readOnly, state.annotationTool, handleTextToolDisarm]);

  // Focus a newly accepted suggestion field in FILL mode as soon as it exists.
  const focusFillField = useCallback((fieldId: string) => {
    fill.setActiveFieldId(fieldId);
    fill.focusField(fieldId);
    const input = document.querySelector<HTMLInputElement>(`input[data-field-id="${fieldId}"], [data-field-id="${fieldId}"] input`);
    if (input && document.activeElement !== input) input.focus();
  }, [fill.setActiveFieldId, fill.focusField]);

  useEffect(() => {
    const id = pendingFillFocusRef.current;
    if (!id || mode !== 'FILL') return;
    if (!state.fields.some((f) => f.id === id)) return;
    pendingFillFocusRef.current = null;
    focusFillField(id);
  }, [state.fields, mode, focusFillField]);

  const handleFieldPlaceAtPoint = useCallback((pageIndex: number, point: PdfPoint) => {
    if (readOnly || mode !== 'FILL' || !fieldPlacementActive) return;
    const width = 160;
    const height = 18;
    const dims = state.pageDimensions[pageIndex];
    const bounds = dims && dims.width > 0 && dims.height > 0
      ? { x: dims.x ?? 0, y: dims.y ?? 0, width: dims.width, height: dims.height }
      : null;
    const rawRect = { x: point.x, y: point.y - height / 2, width, height };
    const rect = bounds ? clampRectToPage(rawRect, bounds, 0) : rawRect;
    const field: PdfExerciseField = {
      id: crypto.randomUUID(),
      name: `field_${crypto.randomUUID().slice(0, 8)}`,
      type: 'TEXT',
      pageIndex,
      rect,
      value: '',
      required: false,
      readOnly: false,
      fontSize: DEFAULT_PDF_FIELD_FONT_SIZE_PT,
      textColor: '#000000',
    };
    dispatch({ type: 'ADD_FIELD', field, allowInAnyMode: true });
    // + Поле is strictly one-shot: place once, then disarm.
    setFieldPlacementActive(false);
  }, [readOnly, fieldPlacementActive, state.pageDimensions, mode]);

  const handleMakeFieldFromText = useCallback(() => {
    if (readOnly || mode !== 'FILL' || !selectedTextBox) return;
    const anchor = selectedTextBox.points?.[0];
    if (!anchor) return;
    const fontSize = selectedTextBox.fontSize ?? DEFAULT_PDF_FIELD_FONT_SIZE_PT;
    const extent = textBoxExtentPdf(selectedTextBox.text ?? '', fontSize);
    const frame = textBoxFramePdf(selectedTextBox);
    const height = Math.max(frame?.height ?? extent.height, 16);
    const width = Math.max(frame?.width ?? extent.width, 40);
    const rectRaw = frame
      ? { x: frame.x, y: frame.y - frame.height, width: frame.width, height: frame.height }
      : { x: anchor.x, y: anchor.y - height, width, height };
    const dims = state.pageDimensions[selectedTextBox.pageIndex];
    const bounds = dims && dims.width > 0 && dims.height > 0
      ? { x: dims.x ?? 0, y: dims.y ?? 0, width: dims.width, height: dims.height }
      : null;
    const rect = bounds ? clampRectToPage(rectRaw, bounds, 0) : rectRaw;
    const field: PdfExerciseField = {
      id: crypto.randomUUID(),
      name: `field_${crypto.randomUUID().slice(0, 8)}`,
      type: 'TEXT',
      pageIndex: selectedTextBox.pageIndex,
      rect,
      value: '',
      required: false,
      readOnly: false,
      fontSize,
      textColor: selectedTextBox.color,
    };
    dispatch({ type: 'CONVERT_TEXT_BOX_TO_FIELD', annotationId: selectedTextBox.id, field });
    setSelectedTextBoxId(null);
  }, [readOnly, mode, selectedTextBox, state.pageDimensions]);

  const handleAnnotationStyleChange = useCallback((tool: Extract<AnnotationTool, 'PENCIL' | 'BRUSH' | 'TEXT_BOX'>, style: Partial<AnnotationStyle>) => {
    dispatch({ type: 'SET_ANNOTATION_STYLE', tool, style });
  }, []);

  const handleEraserSizeChange = useCallback((radiusPx: number) => {
    dispatch({ type: 'SET_ERASER_SIZE', radiusPx });
  }, []);

  const handlePageDimensionsChange = useCallback((
    pageIndex: number,
    width: number,
    height: number,
    bounds?: import('../model/types').PdfPageBounds,
  ) => {
    dispatch({
      type: 'SET_PAGE_DIMENSIONS',
      pageIndex,
      width: bounds?.width ?? width,
      height: bounds?.height ?? height,
      x: bounds?.x ?? 0,
      y: bounds?.y ?? 0,
    });
  }, []);

  const handleTabNavigation = useCallback((currentFieldId: string | null, shiftKey: boolean) => {
    const targetId = getNextTabTarget(state.fields, currentFieldId, shiftKey);
    if (targetId) {
      dispatch({ type: 'SELECT_FIELD', fieldId: targetId });
      requestAnimationFrame(() => {
        const el = document.querySelector<HTMLElement>(`[data-field-id="${targetId}"] input`);
        el?.focus();
      });
    }
  }, [state.fields]);

  const handleSuggestionFieldAccept = useCallback((fieldId: string) => {
    acceptField(fieldId);
    if (mode === 'FILL') {
      pendingFillFocusRef.current = fieldId;
      focusFillField(fieldId);
    }
  }, [acceptField, mode, focusFillField]);

  const handleDetectFields = detect;

  const handleSaveFillable = useCallback(async () => {
    try {
      setExportError(null);
      const snapshot = {
        fields: structuredClone(state.fields),
        annotations: structuredClone(state.annotations),
        sourcePageIndices: state.sourcePageIndices,
      };
      const data = await serializePdf(
        await pdf.getData(),
        snapshot,
        'FILLABLE'
      );
      createDownloadBlob(data, 'fillable-form.pdf');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export failed';
      setExportError(msg);
    }
  }, [pdf, state.fields, state.annotations, state.sourcePageIndices]);

  const handleSaveFlatten = useCallback(async () => {
    try {
      setExportError(null);
      const snapshot = {
        fields: structuredClone(state.fields),
        annotations: structuredClone(state.annotations),
        sourcePageIndices: state.sourcePageIndices,
      };
      const data = await serializePdf(
        await pdf.getData(),
        snapshot,
        'FLATTEN'
      );
      createDownloadBlob(data, 'flattened-form.pdf');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Flatten failed';
      setExportError(msg);
    }
  }, [pdf, state.fields, state.annotations, state.sourcePageIndices]);

  const handleDeletePageRequest = useCallback((sourcePageIndex: number) => {
    // Structural lock: no parallel delete while pages are being added.
    if (isAddingPages) return;
    setPendingDeletePageIndex(sourcePageIndex);
    setDeletePageConfirmOpen(true);
  }, [isAddingPages]);

  const handleDeletePageConfirm = useCallback(() => {
    // Structural lock: a confirm armed before the merge started must not
    // land mid-merge and be silently undone by the stale ADD_PAGES snapshot.
    if (isAddingPages) return;
    if (pendingDeletePageIndex != null) {
      dispatch({ type: 'DELETE_PAGE', sourcePageIndex: pendingDeletePageIndex });
    }
    setDeletePageConfirmOpen(false);
    setPendingDeletePageIndex(null);
  }, [pendingDeletePageIndex, isAddingPages]);

  const handleDeletePageCancel = useCallback(() => {
    setDeletePageConfirmOpen(false);
    setPendingDeletePageIndex(null);
  }, []);

  // ── Add pages from PDF (client-side merge via pdf-lib) ──
  const handleAddPagesTrigger = useCallback(() => {
    if (isAddingPages || addPagesDialogOpen) return;
    addPagesInputRef.current?.click();
  }, [isAddingPages, addPagesDialogOpen]);

  const handleAddPagesFileSelected = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // reset input so same file can be selected again
    e.target.value = '';
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setExportError('Выберите PDF-файл');
      return;
    }
    if (isAddingPages) return;
    setExportError(null);
    try {
      const selectedBytes = await file.arrayBuffer();
      if (selectedBytes.byteLength < 5) {
        setExportError('Файл слишком мал для PDF');
        return;
      }
      // Open selection dialog — user will choose pages there
      setPendingAddPagesBytes(selectedBytes);
      setAddPagesDialogOpen(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Не удалось прочитать файл';
      setExportError(msg);
    }
  }, [isAddingPages]);

  const handleAddPagesDialogClose = useCallback(() => {
    if (isAddingPages) return;
    setAddPagesDialogOpen(false);
    setPendingAddPagesBytes(null);
  }, [isAddingPages]);

  const handleAddPagesDialogConfirm = useCallback(async (selectedIndices: number[]) => {
    if (!pendingAddPagesBytes) return;
    if (selectedIndices.length === 0) {
      setExportError('Выберите хотя бы одну страницу');
      return;
    }
    setIsAddingPages(true);
    setExportError(null);
    try {
      const selectedBytes = pendingAddPagesBytes;
      const currentBytes = await pdf.getData();

      // Physical page count is stable for the duration of the merge (bytes
      // change only via onPdfBytesChange below), so it stays a pre-await snapshot.
      const oldOriginalCount = pdf.numPages;

      const { mergedBytes, addedPageCount, mergedPageCount } = await mergePdfBuffersSelected(
        currentBytes as unknown as Uint8Array,
        selectedBytes,
        selectedIndices
      );

      // Compute new effective mapping — adding strictly to the end, existing fields stay.
      // Uses the LATEST logical mapping (not the pre-await closure): combined with
      // the isAddingPages delete lock this is defense-in-depth — even if a deletion
      // slipped through mid-merge, it is preserved instead of resurrected.
      const currentEffective = sourcePageIndicesRef.current;
      let newSourceIndices: number[] | null;
      let newTotalPages: number;
      if (currentEffective != null) {
        const appended = Array.from({ length: addedPageCount }, (_, i) => oldOriginalCount + i);
        newSourceIndices = [...currentEffective, ...appended];
        newTotalPages = newSourceIndices.length;
      } else {
        newSourceIndices = null;
        newTotalPages = mergedPageCount;
      }

      const mergedArrayBuffer = mergedBytes.buffer.slice(
        mergedBytes.byteOffset,
        mergedBytes.byteOffset + mergedBytes.byteLength
      ) as ArrayBuffer;

      if (onPdfBytesChange) {
        await onPdfBytesChange(mergedArrayBuffer, mergedPageCount);
      }

      dispatch({ type: 'ADD_PAGES', sourcePageIndices: newSourceIndices, totalPages: newTotalPages });
      // Switch to first added page for user feedback — derived from the final
      // mapping so a concurrent structural change cannot shift the target.
      const targetIndex = Math.max(0, newTotalPages - addedPageCount);
      dispatch({ type: 'SET_CURRENT_PAGE', pageIndex: targetIndex });

      setAddPagesSuccess(`Добавлено страниц: ${addedPageCount} (всего ${newTotalPages})`);
      setAddPagesDialogOpen(false);
      setPendingAddPagesBytes(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Не удалось добавить страницы';
      setExportError(msg);
    } finally {
      setIsAddingPages(false);
    }
  }, [pdf, pendingAddPagesBytes, onPdfBytesChange]);

  // ── Предпросмотр PDF (сглаженный вид для ученика) ──
  const handlePreview = useCallback(async () => {
    const generation = ++previewGenerationRef.current;
    if (!mountedRef.current) return;
    setPreviewOpen(true);
    setIsPreviewGenerating(true);
    setPreviewError(null);
    // revoke previous url if any
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    try {
      const snapshot = {
        fields: structuredClone(state.fields),
        annotations: structuredClone(state.annotations),
        sourcePageIndices: state.sourcePageIndices,
      };
      const data = await serializePdf(
        await pdf.getData(),
        snapshot,
        'FLATTEN',
      );
      // Check if still mounted and this is the latest generation
      if (!mountedRef.current || generation !== previewGenerationRef.current) return;
      const blob = new Blob([data as BlobPart], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      setPreviewUrl(url);
    } catch (err) {
      if (!mountedRef.current || generation !== previewGenerationRef.current) return;
      const msg = err instanceof Error ? err.message : 'Предпросмотр не удался';
      setPreviewError(msg);
    } finally {
      if (mountedRef.current && generation === previewGenerationRef.current) {
        setIsPreviewGenerating(false);
      }
    }
  }, [pdf, state.fields, state.annotations, state.sourcePageIndices]);

  const handlePreviewClose = useCallback(() => {
    // Increment generation to invalidate any in-flight preview generation
    previewGenerationRef.current += 1;
    setPreviewOpen(false);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    setPreviewError(null);
  }, [previewUrl]);

  const handlePreviewDownload = useCallback(() => {
    if (!previewUrl) return;
    const a = document.createElement('a');
    a.href = previewUrl;
    a.download = 'preview.pdf';
    a.click();
  }, [previewUrl]);

  const selectedField = useMemo(
    () => state.fields.find((f) => f.id === state.selectedFieldId) ?? null,
    [state.fields, state.selectedFieldId]
  );

    return (
    <MuiThemeProvider theme={scopedPdfTheme}>
    <Box
      data-pdf-theme={pdfTheme.effective}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        bgcolor: 'background.default',
        flex: 1,
        minHeight: 0,
        overflowX: 'hidden',
        overflowY: 'auto',
      }}
    >
      {/* Toolbar visibility is pure view chrome (lesson dock toggle): the
          branch below mounts/unmounts only the toolbar subtree — the reducer,
          zoom, page and tool state live in this core and survive hiding, so
          the exact working state returns with it. */}
      {!toolbarHidden && (
      <PdfToolbar
        mode={mode}
        onModeChange={handleModeChange}
        canUndo={state.undoStack.length > 0}
        canRedo={state.redoStack.length > 0}
        onUndo={() => dispatch({ type: 'UNDO' })}
        onRedo={() => dispatch({ type: 'REDO' })}
        onSaveFillable={surfaceActions ? handleSaveFillable : undefined}
        onSaveFlatten={surfaceActions ? handleSaveFlatten : undefined}
        pageCount={state.totalPages}
        currentPage={state.currentPageIndex}
        onPageChange={(p) => dispatch({ type: 'SET_CURRENT_PAGE', pageIndex: p })}
        fieldsCount={state.fields.length}
        isDetecting={mode === 'FILL' && surfaceActions && !readOnly ? isDetecting : undefined}
        onDetectFields={mode === 'FILL' && surfaceActions && !readOnly ? handleDetectFields : undefined}
        sourcePageIndices={state.sourcePageIndices}
        onDeletePage={surfaceActions && !isAddingPages ? handleDeletePageRequest : undefined}
        onAddPages={surfaceActions ? handleAddPagesTrigger : undefined}
        isAddingPages={surfaceActions ? isAddingPages : undefined}
        onPreview={surfaceActions ? handlePreview : undefined}
        zoom={zoom}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onZoomReset={handleZoomReset}
        annotationTool={state.annotationTool}
        onAnnotationToolChange={readOnly || mode !== 'FILL' ? undefined : handleAnnotationToolChange}
        annotationStyles={state.annotationStyles}
        onAnnotationStyleChange={handleAnnotationStyleChange}
        eraserRadiusPx={state.eraserRadiusPx}
        onEraserSizeChange={handleEraserSizeChange}
        textBoxFontSize={effectiveTextBoxFontSize}
        onTextBoxFontSizeChange={handleTextBoxFontSizeChange}
        textBoxColor={effectiveTextBoxColor}
        onTextBoxColorChange={handleTextBoxColorChange}
        onFieldPlacementToggle={readOnly || mode !== 'FILL' ? undefined : handleFieldPlacementToggle}
        fieldPlacementActive={!readOnly && mode === 'FILL' && fieldPlacementActive}
        showTextTool={!readOnly && mode === 'FILL'}
        canMakeFieldFromText={!readOnly && mode === 'FILL' && selectedTextBox != null}
        onMakeFieldFromText={readOnly || mode !== 'FILL' ? undefined : handleMakeFieldFromText}
        hasSelectedTextBox={mode === 'FILL' && selectedTextBox != null}
        pdfThemePreference={pdfTheme.preference}
        onPdfThemePreferenceChange={pdfTheme.setPreference}
        pdfNightMode={pdfNight.enabled}
        onPdfNightModeChange={pdfNight.setEnabled}
      />
      )}
      {surfaceActions && (
        <input
          ref={addPagesInputRef}
          type="file"
          accept="application/pdf,.pdf"
          style={{ display: 'none' }}
          onChange={handleAddPagesFileSelected}
        />
      )}
      {extractionError && (
        <Alert severity="warning" sx={{ m: 2 }}>
          Не удалось автоматически извлечь поля AcroForm: {extractionError}. Можно создать поля вручную или запустить автодетект.
        </Alert>
      )}
      {exportError && (
        <Alert severity="error" sx={{ m: 2 }}>{exportError}</Alert>
      )}
      {mode === 'FILL' && detectMessage && (
        <Alert
          severity="info"
          data-testid="pdf-detect-message"
          onClose={clearDetectMessage}
          sx={{ mx: 2, mt: 1 }}
        >
          {detectMessage}
        </Alert>
      )}
      {mode === 'FILL' && surfaceActions && !readOnly
        && state.fields.length === 0
        && !extractionError
        && !hasSuggestions
        && !detectMessage
        && !isDetecting && (
        <Alert severity="info" data-testid="pdf-detect-cta" sx={{ mx: 2, mt: 1 }}>
          В документе нет готовых полей. Нажмите «Найти поля», чтобы обнаружить линии, ячейки таблиц, скобки и точки вставки.
        </Alert>
      )}
      {mode === 'FILL' && applyNotice && (
        <Alert
          severity="success"
          data-testid="pdf-detect-applied"
          sx={{ mx: 2, mt: 1 }}
          action={(
            <Button size="small" color="inherit" onClick={() => handleModeChange('FILL')}>
              Перейти к заполнению
            </Button>
          )}
        >
          Поля добавлены в документ.
        </Alert>
      )}
      {mode === 'FILL' && hasSuggestions && (
        <PdfSuggestionActionsBar
          fieldCount={suggestedFields.length}
          lineCount={suggestedLines.length}
          pageFieldCount={suggestedFields.filter((f) => f.pageIndex === state.currentPageIndex).length}
          pageLineCount={suggestedLines.filter((line) => line.page === state.currentPageIndex).length}
          currentPageIndex={state.currentPageIndex}
          onAddPage={() => acceptPage(state.currentPageIndex)}
          onAddAll={acceptAll}
          onClear={clearSuggestions}
          onReplaceNonAcroForm={() => setReplaceSuggestionsConfirmOpen(true)}
          onGoToFill={() => handleModeChange('FILL')}
        />
      )}
      <Box sx={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        <Box
          sx={{
            flex: 1,
            overflow: 'auto',
            bgcolor: 'background.paper',
            display: 'flex',
            flexDirection: 'column',
            minHeight: 0,
          }}
        >
          <PdfViewer
            pdf={pdf}
            fields={state.fields}
            annotations={state.annotations}
            mode={mode}
            selectedFieldId={state.selectedFieldId}
            sourcePageIndices={state.sourcePageIndices}
            currentPageIndex={state.currentPageIndex}
            onPageChange={(p) => dispatch({ type: 'SET_CURRENT_PAGE', pageIndex: p })}
            onFieldSelect={handleFieldSelect}
            onFieldValueChange={handleFieldValueChange}
            onFieldAdd={handleFieldAdd}
            onFieldDelete={handleFieldDelete}
            onFieldMove={handleFieldMove}
            onFieldResize={handleFieldResize}
            onTabNavigation={handleTabNavigation}
            fillValues={fill.values}
            fillActiveFieldId={fill.activeFieldId}
            onFillFieldValueChange={handleFillValueChange}
            onFillFieldFocus={fill.setActiveFieldId}
            onFillTabKey={fill.handleTabKey}
            onFillSetFieldRef={fill.setFieldRef}
            onFillClearActiveField={() => fill.setActiveFieldId(null)}
            zoom={zoom}
            onPageDimensionsChange={handlePageDimensionsChange}
            annotationTool={readOnly ? 'SELECT' : state.annotationTool}
            onAnnotationAdd={handleAnnotationCommit}
            onAnnotationUpdate={handleAnnotationUpdate}
            onAnnotationDelete={handleAnnotationDelete}
            annotationStyles={state.annotationStyles}
            eraserRadiusPx={state.eraserRadiusPx}
            placementRequest={textBoxRequest}
            onPlacementCancel={handleTextBoxCancel}
            onTextBoxSelectionChange={handleTextBoxSelectionChange}
            onTextToolDisarm={readOnly ? undefined : handleTextToolDisarm}
            fieldPlacementActive={!readOnly && mode === 'FILL' && fieldPlacementActive}
            onFieldPlaceAtPoint={readOnly || mode !== 'FILL' ? undefined : handleFieldPlaceAtPoint}
            authorInteractiveFields={mode === 'FILL' && !readOnly}
            nightMode={pdfNight.enabled}
            textLayer={textLayer ?? null}
            suggestedFields={mode === 'FILL' ? suggestedFields : []}
            suggestedLines={mode === 'FILL' ? suggestedLines : []}
            onSuggestionFieldAccept={handleSuggestionFieldAccept}
            onSuggestionFieldReject={rejectField}
            onSuggestionLineAccept={acceptLine}
          />
        </Box>

        {surfaceActions && mode === 'FILL' && selectedField && (
          <PdfFieldProperties
            field={selectedField}
            onRename={(name) => handleFieldRename(selectedField.id, name)}
            onTypeChange={(type) => handleFieldTypeChange(selectedField.id, type)}
            allowedTypes={enableExerciseActions ? undefined : LESSON_PDF_FIELD_TYPES}
            nightMode={enableExerciseActions ? false : pdfNight.enabled}
            onValueChange={(value) => handleFillValueChange(selectedField.id, value)}
            onFontSizeChange={(size) => handleFontSizeChange(selectedField.id, size)}
            onTextColorChange={(color) => handleTextColorChange(selectedField.id, color)}
            onDelete={() => handleFieldDelete(selectedField.id)}
          />
        )}
      </Box>

      {surfaceActions && (() => {
        // Display page number = index in current exercise (1-based). For null sourcePageIndices, display = source+1
        const displayNumber = pendingDeletePageIndex != null
          ? (state.sourcePageIndices != null
              ? state.sourcePageIndices.indexOf(pendingDeletePageIndex) + 1
              : pendingDeletePageIndex + 1)
          : '';
        return (
          <ConfirmDialog
            open={deletePageConfirmOpen}
            title={displayNumber ? `Удалить страницу ${displayNumber}?` : 'Удалить страницу?'}
            message={displayNumber ? `Страница ${displayNumber} будет удалена из текущего задания. Исходный PDF-файл останется без изменений.` : 'Страница будет удалена из текущего задания. Исходный PDF-файл останется без изменений.'}
            confirmLabel="Удалить страницу"
            confirmColor="error"
            onConfirm={handleDeletePageConfirm}
            onCancel={handleDeletePageCancel}
          />
        );
      })()}

      {surfaceActions && (
        <ConfirmDialog
          open={replaceSuggestionsConfirmOpen}
          title="Заменить автонайденные поля?"
          message={`Все поля, кроме импортированных из AcroForm, будут заменены на ${suggestedFields.length} найденных. Действие можно отменить через Undo.`}
          confirmLabel="Заменить"
          confirmColor="primary"
          onConfirm={() => {
            replaceNonAcroForm();
            setReplaceSuggestionsConfirmOpen(false);
          }}
          onCancel={() => setReplaceSuggestionsConfirmOpen(false)}
        />
      )}
      {surfaceActions && (
        <PdfPreviewDialog
          open={previewOpen}
          onClose={handlePreviewClose}
          previewUrl={previewUrl}
          isGenerating={isPreviewGenerating}
          error={previewError}
          onDownload={handlePreviewDownload}
        />
      )}
      {surfaceActions && (
        <AddPagesDialog
          open={addPagesDialogOpen}
          onClose={handleAddPagesDialogClose}
          pdfBytes={pendingAddPagesBytes}
          onConfirm={handleAddPagesDialogConfirm}
          isMerging={isAddingPages}
        />
      )}
      <Snackbar
        open={surfaceActions && !!addPagesSuccess}
        autoHideDuration={3000}
        onClose={() => setAddPagesSuccess(null)}
        message={addPagesSuccess ?? ''}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </Box>
    </MuiThemeProvider>
  );
}
