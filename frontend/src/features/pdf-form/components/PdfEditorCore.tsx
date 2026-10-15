import React, { useReducer, useCallback, useState, useMemo, useEffect, useRef } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { EditorMode, EditorState, PdfExerciseField } from '../model/types';
import type { AnnotationStyle, AnnotationTool, PdfAnnotation } from '../model/annotationTypes';
import { INITIAL_STATE } from '../model/types';
import { editorReducer } from '../model/editorReducer';
import { usePdfHistory } from '../hooks/usePdfHistory';
import { usePdfFormFill } from '../hooks/usePdfFormFill';
import { arePdfFieldsSemanticallyEqual } from '../model/arePdfFieldsEqual';
import { arePdfAnnotationsEqual } from '../model/arePdfAnnotationsEqual';
import { detectFieldsFromPdfBytes } from '../api/detectorClient';
import { serializePdf, createDownloadBlob } from '../pdf/pdfSerializer';
import { mergePdfBuffersSelected } from '../pdf/pdfMerger';
import { getNextTabTarget } from '../model/tabNavigation';
import { PdfToolbar } from './PdfToolbar';
import { PdfViewer } from './PdfViewer';
import type { TextBoxPlacementRequest } from './PdfTextAnnotationLayer';
import { withTextBoxFontSize, withTextBoxColor } from '../model/textBoxLogic';
import { PdfFieldProperties } from './PdfFieldProperties';
import { PdfPreviewDialog } from './PdfPreviewDialog';
import { AddPagesDialog } from './AddPagesDialog';
import { Box, Alert, Snackbar } from '@mui/material';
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
  /** Runtime mode seed. Exercise default (`VIEW`); Lesson passes `DESIGN`. */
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
  onSourcePageIndicesChange?: (indices: number[] | null) => void;
  onRuntimeSliceChange?: (slice: PdfEditorRuntimeSlice) => void;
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
  onPdfBytesChange,
  onFieldsChange,
  onSourcePageIndicesChange,
  onRuntimeSliceChange,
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

  const [exportError, setExportError] = useState<string | null>(null);
  const [isDetecting, setIsDetecting] = useState(false);
  const [deletePageConfirmOpen, setDeletePageConfirmOpen] = useState(false);
  const [pendingDeletePageIndex, setPendingDeletePageIndex] = useState<number | null>(null);
  const [isAddingPages, setIsAddingPages] = useState(false);
  const [addPagesSuccess, setAddPagesSuccess] = useState<string | null>(null);
  const addPagesInputRef = useRef<HTMLInputElement>(null);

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

  useEffect(() => {
    onFieldsChange?.(state.fields);
  }, [state.fields, onFieldsChange]);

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
  }, [readOnly]);

  const handleFieldSelect = useCallback((fieldId: string | null) => {
    dispatch({ type: 'SELECT_FIELD', fieldId });
  }, []);

  // Structural value path (DESIGN overlay). Lesson passes the ephemeral mode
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
    dispatch({ type: 'RESIZE_FIELD', fieldId, rect });
  }, []);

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
  const textBoxNonceRef = useRef(0);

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
    if (tool === 'TEXT_BOX') {
      if (mode !== 'DESIGN') return;
      const effective = state.sourcePageIndices ?? Array.from({ length: Math.max(state.totalPages, 1) }, (_, i) => i);
      // Fall back to the first page while the PDF is still loading: the draft
      // then appears as soon as the page viewport mounts (no silent dead click).
      const sourcePageIndex = effective[state.currentPageIndex] ?? effective[0] ?? 0;
      setTextBoxRequest({
        nonce: (textBoxNonceRef.current += 1),
        pageIndex: sourcePageIndex,
      });
      dispatch({ type: 'SET_ANNOTATION_TOOL', tool: 'TEXT_BOX' });
      return;
    }
    if (tool !== 'SELECT') setTextBoxRequest(null);
    dispatch({ type: 'SET_ANNOTATION_TOOL', tool });
  }, [mode, state.sourcePageIndices, state.totalPages, state.currentPageIndex]);

  const handleAnnotationStyleChange = useCallback((tool: Extract<AnnotationTool, 'PENCIL' | 'BRUSH' | 'TEXT_BOX'>, style: Partial<AnnotationStyle>) => {
    dispatch({ type: 'SET_ANNOTATION_STYLE', tool, style });
  }, []);

  const handleEraserSizeChange = useCallback((radiusPx: number) => {
    dispatch({ type: 'SET_ERASER_SIZE', radiusPx });
  }, []);

  const handlePageDimensionsChange = useCallback((pageIndex: number, width: number, height: number) => {
    dispatch({ type: 'SET_PAGE_DIMENSIONS', pageIndex, width, height });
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

  const handleDetectFields = useCallback(async () => {
    try {
      setIsDetecting(true);
      setExportError(null);

      const pdfBytes = await pdf.getData();
      const detectedFields = await detectFieldsFromPdfBytes(pdfBytes);

      if (detectedFields.length === 0) {
        setExportError('No fillable fields detected in this document.');
        return;
      }

      dispatch({ type: 'SET_FIELDS', fields: detectedFields });
      dispatch({ type: 'SET_MODE', mode: 'DESIGN' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Detection failed';
      setExportError(msg);
    } finally {
      setIsDetecting(false);
    }
  }, [pdf]);

  const handleSaveFillable = useCallback(async () => {
    try {
      setExportError(null);
      const snapshot = {
        fields: structuredClone(state.fields),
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
  }, [pdf, state.fields, state.sourcePageIndices]);

  const handleSaveFlatten = useCallback(async () => {
    try {
      setExportError(null);
      const snapshot = {
        fields: structuredClone(state.fields),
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
  }, [pdf, state.fields, state.sourcePageIndices]);

  const handleDeletePageRequest = useCallback((sourcePageIndex: number) => {
    setPendingDeletePageIndex(sourcePageIndex);
    setDeletePageConfirmOpen(true);
  }, []);

  const handleDeletePageConfirm = useCallback(() => {
    if (pendingDeletePageIndex != null) {
      dispatch({ type: 'DELETE_PAGE', sourcePageIndex: pendingDeletePageIndex });
    }
    setDeletePageConfirmOpen(false);
    setPendingDeletePageIndex(null);
  }, [pendingDeletePageIndex]);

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

      const oldOriginalCount = pdf.numPages;
      const effectiveBefore = state.sourcePageIndices != null ? state.sourcePageIndices.length : oldOriginalCount;
      const firstAddedExerciseIndex = effectiveBefore;

      const { mergedBytes, addedPageCount, mergedPageCount } = await mergePdfBuffersSelected(
        currentBytes as unknown as Uint8Array,
        selectedBytes,
        selectedIndices
      );

      // Compute new effective mapping — adding strictly to the end, existing fields stay
      const currentEffective = state.sourcePageIndices;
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
      // Switch to first added page for user feedback
      const targetIndex = Math.min(firstAddedExerciseIndex, Math.max(0, newTotalPages - 1));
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
  }, [pdf, pendingAddPagesBytes, state.sourcePageIndices, onPdfBytesChange]);

  // ── Предпросмотр PDF (сглаженный вид для ученика) ──
  const handlePreview = useCallback(async () => {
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
        sourcePageIndices: state.sourcePageIndices,
      };
      const data = await serializePdf(
        await pdf.getData(),
        snapshot,
        'FLATTEN',
      );
      const blob = new Blob([data as BlobPart], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      setPreviewUrl(url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Предпросмотр не удался';
      setPreviewError(msg);
    } finally {
      setIsPreviewGenerating(false);
    }
  }, [pdf, state.fields, state.sourcePageIndices]);

  const handlePreviewClose = useCallback(() => {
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
    <Box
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
        onSaveFillable={enableExerciseActions ? handleSaveFillable : undefined}
        onSaveFlatten={enableExerciseActions ? handleSaveFlatten : undefined}
        pageCount={state.totalPages}
        currentPage={state.currentPageIndex}
        onPageChange={(p) => dispatch({ type: 'SET_CURRENT_PAGE', pageIndex: p })}
        fieldsCount={state.fields.length}
        isDetecting={enableExerciseActions ? isDetecting : undefined}
        onDetectFields={enableExerciseActions ? handleDetectFields : undefined}
        sourcePageIndices={state.sourcePageIndices}
        onDeletePage={enableExerciseActions ? handleDeletePageRequest : undefined}
        onAddPages={enableExerciseActions ? handleAddPagesTrigger : undefined}
        isAddingPages={enableExerciseActions ? isAddingPages : undefined}
        onPreview={enableExerciseActions ? handlePreview : undefined}
        zoom={zoom}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onZoomReset={handleZoomReset}
        annotationTool={state.annotationTool}
        onAnnotationToolChange={handleAnnotationToolChange}
        annotationStyles={state.annotationStyles}
        onAnnotationStyleChange={handleAnnotationStyleChange}
        eraserRadiusPx={state.eraserRadiusPx}
        onEraserSizeChange={handleEraserSizeChange}
        textBoxFontSize={effectiveTextBoxFontSize}
        onTextBoxFontSizeChange={handleTextBoxFontSizeChange}
        textBoxColor={effectiveTextBoxColor}
        onTextBoxColorChange={handleTextBoxColorChange}
      />
      )}
      {enableExerciseActions && (
        <input
          ref={addPagesInputRef}
          type="file"
          accept="application/pdf,.pdf"
          style={{ display: 'none' }}
          onChange={handleAddPagesFileSelected}
        />
      )}
      {exportError && (
        <Alert severity="error" sx={{ m: 2 }}>{exportError}</Alert>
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
            annotationTool={state.annotationTool}
            onAnnotationAdd={handleAnnotationCommit}
            onAnnotationUpdate={handleAnnotationUpdate}
            onAnnotationDelete={handleAnnotationDelete}
            annotationStyles={state.annotationStyles}
            eraserRadiusPx={state.eraserRadiusPx}
            placementRequest={textBoxRequest}
            onPlacementCancel={handleTextBoxCancel}
            onTextBoxSelectionChange={handleTextBoxSelectionChange}
          />
        </Box>

        {enableExerciseActions && mode === 'DESIGN' && selectedField && (
          <PdfFieldProperties
            field={selectedField}
            onRename={(name) => handleFieldRename(selectedField.id, name)}
            onTypeChange={(type) => handleFieldTypeChange(selectedField.id, type)}
            onValueChange={(value) => handleFillValueChange(selectedField.id, value)}
            onFontSizeChange={(size) => handleFontSizeChange(selectedField.id, size)}
            onTextColorChange={(color) => handleTextColorChange(selectedField.id, color)}
            onDelete={() => handleFieldDelete(selectedField.id)}
          />
        )}
      </Box>

      {enableExerciseActions && (() => {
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

      {enableExerciseActions && (
        <PdfPreviewDialog
          open={previewOpen}
          onClose={handlePreviewClose}
          previewUrl={previewUrl}
          isGenerating={isPreviewGenerating}
          error={previewError}
          onDownload={handlePreviewDownload}
        />
      )}
      {enableExerciseActions && (
        <AddPagesDialog
          open={addPagesDialogOpen}
          onClose={handleAddPagesDialogClose}
          pdfBytes={pendingAddPagesBytes}
          onConfirm={handleAddPagesDialogConfirm}
          isMerging={isAddingPages}
        />
      )}
      <Snackbar
        open={enableExerciseActions && !!addPagesSuccess}
        autoHideDuration={3000}
        onClose={() => setAddPagesSuccess(null)}
        message={addPagesSuccess ?? ''}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </Box>
  );
}
