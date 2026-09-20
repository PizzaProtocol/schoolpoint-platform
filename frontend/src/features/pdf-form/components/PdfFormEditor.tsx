import React, { useReducer, useCallback, useState, useMemo, useEffect, useRef } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { EditorMode, EditorState, PdfExerciseField } from '../model/types';
import { INITIAL_STATE } from '../model/types';
import { editorReducer } from '../model/editorReducer';
import { usePdfHistory } from '../hooks/usePdfHistory';
import { usePdfFormFill } from '../hooks/usePdfFormFill';
import { detectFieldsFromPdfBytes } from '../api/detectorClient';
import { serializePdf, createDownloadBlob } from '../pdf/pdfSerializer';
import { mergePdfBuffersSelected } from '../pdf/pdfMerger';
import { getNextTabTarget } from '../model/tabNavigation';
import { PdfToolbar } from './PdfToolbar';
import { PdfViewer } from './PdfViewer';
import { PdfFieldProperties } from './PdfFieldProperties';
import { PdfPreviewDialog } from './PdfPreviewDialog';
import { AddPagesDialog } from './AddPagesDialog';
import { Box, Alert, Snackbar } from '@mui/material';
import { ConfirmDialog } from '../../../shared/design-system/components/ConfirmDialog';

interface PdfFormEditorProps {
  pdf: PDFDocumentProxy;
  initialFields: PdfExerciseField[];
  numPages: number;
  initialSourcePageIndices?: number[] | null;
  onChange?: (fields: PdfExerciseField[]) => void;
  onSourcePageIndicesChange?: (indices: number[] | null) => void;
  /** Called when PDF bytes change due to add pages merge. Parent should reload pdf proxy. */
  onPdfBytesChange?: (buffer: ArrayBuffer, pageCount: number) => void | Promise<void>;
}

export function PdfFormEditor({ pdf, initialFields, numPages, initialSourcePageIndices = null, onChange, onSourcePageIndicesChange, onPdfBytesChange }: PdfFormEditorProps): React.JSX.Element {
  const [state, dispatch] = useReducer(editorReducer, {
    ...INITIAL_STATE,
    fields: structuredClone(initialFields),
    totalPages: numPages,
    sourcePageIndices: initialSourcePageIndices ? [...initialSourcePageIndices] : null,
  } as EditorState);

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
    onChange?.(state.fields);
  }, [state.fields, onChange]);

  useEffect(() => {
    onSourcePageIndicesChange?.(state.sourcePageIndices);
  }, [state.sourcePageIndices, onSourcePageIndicesChange]);

  usePdfHistory({
    dispatch,
    canUndo: state.undoStack.length > 0,
    canRedo: state.redoStack.length > 0,
  });

  const fill = usePdfFormFill({ fields: state.fields });

  const handleFillValueChange = useCallback(
    (fieldId: string, value: string | boolean) => {
      fill.setFieldValue(fieldId, value as unknown as import('../model/fillTypes').FieldValue);
      dispatch({ type: 'UPDATE_FIELD_VALUE', fieldId, value });
    },
    [fill],
  );

  const handleModeChange = useCallback((mode: EditorMode) => {
    dispatch({ type: 'SET_MODE', mode });
  }, []);

  const handleFieldSelect = useCallback((fieldId: string | null) => {
    dispatch({ type: 'SELECT_FIELD', fieldId });
  }, []);

  const handleFieldValueChange = useCallback((fieldId: string, value: string | boolean) => {
    dispatch({ type: 'UPDATE_FIELD_VALUE', fieldId, value });
  }, []);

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

  const handleFontSizeChange = useCallback((fieldId: string, fontSize: number) => {
    dispatch({ type: 'SET_FONT_SIZE', fieldId, fontSize });
  }, []);

  const handleTextColorChange = useCallback((fieldId: string, textColor: string) => {
    dispatch({ type: 'SET_TEXT_COLOR', fieldId, textColor });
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
      dispatch({ type: 'SET_MODE', mode: 'FILL' });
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
      <PdfToolbar
        mode={state.mode}
        onModeChange={handleModeChange}
        canUndo={state.undoStack.length > 0}
        canRedo={state.redoStack.length > 0}
        onUndo={() => dispatch({ type: 'UNDO' })}
        onRedo={() => dispatch({ type: 'REDO' })}
        onSaveFillable={handleSaveFillable}
        onSaveFlatten={handleSaveFlatten}
        pageCount={state.totalPages}
        currentPage={state.currentPageIndex}
        onPageChange={(p) => dispatch({ type: 'SET_CURRENT_PAGE', pageIndex: p })}
        fieldsCount={state.fields.length}
        isDetecting={isDetecting}
        onDetectFields={handleDetectFields}
        sourcePageIndices={state.sourcePageIndices}
        onDeletePage={handleDeletePageRequest}
        onAddPages={handleAddPagesTrigger}
        isAddingPages={isAddingPages}
        onPreview={handlePreview}
        zoom={zoom}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onZoomReset={handleZoomReset}
      />
      <input
        ref={addPagesInputRef}
        type="file"
        accept="application/pdf,.pdf"
        style={{ display: 'none' }}
        onChange={handleAddPagesFileSelected}
      />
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
            mode={state.mode}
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
          />
        </Box>

        {state.mode === 'DESIGN' && selectedField && (
          <PdfFieldProperties
            field={selectedField}
            onRename={(name) => handleFieldRename(selectedField.id, name)}
            onValueChange={(value) => handleFillValueChange(selectedField.id, value)}
            onFontSizeChange={(size) => handleFontSizeChange(selectedField.id, size)}
            onTextColorChange={(color) => handleTextColorChange(selectedField.id, color)}
            onDelete={() => handleFieldDelete(selectedField.id)}
          />
        )}
      </Box>

      {(() => {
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

      <PdfPreviewDialog
        open={previewOpen}
        onClose={handlePreviewClose}
        previewUrl={previewUrl}
        isGenerating={isPreviewGenerating}
        error={previewError}
        onDownload={handlePreviewDownload}
      />
      <AddPagesDialog
        open={addPagesDialogOpen}
        onClose={handleAddPagesDialogClose}
        pdfBytes={pendingAddPagesBytes}
        onConfirm={handleAddPagesDialogConfirm}
        isMerging={isAddingPages}
      />
      <Snackbar
        open={!!addPagesSuccess}
        autoHideDuration={3000}
        onClose={() => setAddPagesSuccess(null)}
        message={addPagesSuccess ?? ''}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </Box>
  );
}
