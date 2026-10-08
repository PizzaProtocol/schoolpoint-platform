import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import {
  Dialog,
  Typography,
  Button,
  Box,
  CircularProgress,
  Paper,
  Alert,
} from '@mui/material';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';

import { usePdfDocument } from '../../../pdf-form/hooks/usePdfDocument';
import { PdfFormEditor } from '../../../pdf-form/components/PdfFormEditor';
import type { PdfExerciseField } from '../../../pdf-form/model/types';
import { arePdfFieldsSemanticallyEqual } from '../../../pdf-form/model/arePdfFieldsEqual';
import { ExerciseComposerHeader } from './ExerciseComposerHeader';
import { ComposerOverflowMenu } from './ComposerOverflowMenu';
import { pdfExerciseDocumentApi, type PdfExerciseDocumentDto } from '../api/pdfExerciseDocument.api';
import { DEFAULT_PDF_FIELD_FONT_SIZE_PT } from '../../../pdf-form/model/types';
import { dtoFieldTypeToFormType } from '../../../pdf-form/model/pdfFieldDisplay';
import { normalizeTrueFalse } from '../../../pdf-form/model/trueFalse';

export interface PdfExerciseDraft {
  id: string;
  exerciseId: number;
  fileName: string;
  pageCount: number;
  fields: PdfExerciseField[];
  /** Source PDF page indices included in this exercise. null = all pages. */
  sourcePageIndices: number[] | null;
  /** Raw PDF binary buffer for upload to backend. */
  pdfBuffer: ArrayBuffer;
  createdAt: string;
}

function mapDtoToField(dto: PdfExerciseDocumentDto['fields'][number]): PdfExerciseField {
  const rawValue = (dto as unknown as { value?: string | null }).value;
  const type = dtoFieldTypeToFormType(dto.fieldType);
  const value: string | boolean = rawValue == null
    ? ''
    : type === 'CHECKBOX'
      ? rawValue === 'true'
      : type === 'TRUE_FALSE'
        ? (normalizeTrueFalse(rawValue) ?? '')
        : rawValue;
  const dtoWithStyle = dto as unknown as { fontSize?: number | null; textColor?: string | null };
  return {
    id: dto.id,
    name: dto.name,
    type,
    pageIndex: dto.pageIndex,
    rect: { x: dto.x, y: dto.y, width: dto.width, height: dto.height },
    value,
    required: dto.required,
    readOnly: dto.readOnly,
    fontSize: dtoWithStyle.fontSize ?? DEFAULT_PDF_FIELD_FONT_SIZE_PT,
    textColor: dtoWithStyle.textColor ?? '#000000',
  };
}

export interface PdfQuestionComposerProps {
  open: boolean;
  onClose: () => void;
  exerciseId: number;
  existingDocument?: PdfExerciseDocumentDto | null;
  onSaveDraft: (draft: PdfExerciseDraft) => Promise<void>;
  onSaveExisting?: (documentId: string, fields: PdfExerciseField[], sourcePageIndices: number[] | null) => Promise<void>;
}

export function PdfQuestionComposer({
  open,
  onClose,
  exerciseId,
  existingDocument,
  onSaveDraft,
  onSaveExisting,
}: PdfQuestionComposerProps): React.JSX.Element {
  const {
    pdf,
    fields: initialExtractedFields,
    diagnostics,
    isLoading,
    error,
    numPages,
    loadDocument,
    resetDocument,
  } = usePdfDocument();

  const [fileName, setFileName] = useState<string | null>(null);
  const [currentFields, setCurrentFields] = useState<PdfExerciseField[] | null>(null);
  const [currentSourcePageIndices, setCurrentSourcePageIndices] = useState<number[] | null>(null);
  const [pdfBuffer, setPdfBuffer] = useState<ArrayBuffer | null>(null);
  const [pdfBufferChanged, setPdfBufferChanged] = useState(false);
  const [isLoadingExisting, setIsLoadingExisting] = useState(false);
  const [existingLoadError, setExistingLoadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const headerFileInputRef = useRef<HTMLInputElement>(null);

  const isEditingExisting = existingDocument != null;

  const currentFieldsRef = useRef(currentFields);
  const currentSourceRef = useRef(currentSourcePageIndices);
  useEffect(() => {
    currentFieldsRef.current = currentFields;
  }, [currentFields]);
  useEffect(() => {
    currentSourceRef.current = currentSourcePageIndices;
  }, [currentSourcePageIndices]);

  const wrappedSetCurrentFields = useCallback((nextFields: PdfExerciseField[]) => {
    const prev = currentFieldsRef.current;
    if (prev && arePdfFieldsSemanticallyEqual(prev, nextFields)) return;
    currentFieldsRef.current = nextFields;
    setCurrentFields(nextFields);
  }, []);

  const wrappedSetSourceIndices = useCallback((next: number[] | null) => {
    const prev = currentSourceRef.current;
    if (JSON.stringify(prev) === JSON.stringify(next)) return;
    currentSourceRef.current = next;
    setCurrentSourcePageIndices(next);
  }, []);

  // Load existing document PDF + fields when opening in edit mode
  React.useEffect(() => {
    if (!open || !isEditingExisting || !existingDocument) {
      return;
    }
    if (pdf && currentFields && existingDocument && !isLoadingExisting) {
      const mappedExisting = existingDocument.fields.map(mapDtoToField);
      if (arePdfFieldsSemanticallyEqual(currentFields, mappedExisting)) {
        return;
      }
    }
    if (isLoadingExisting) {
      return;
    }
    const docId = existingDocument.id;
    let cancelled = false;
    (async () => {
      setIsLoadingExisting(true);
      setExistingLoadError(null);
      setSaveError(null);
      try {
        const buffer = await pdfExerciseDocumentApi.downloadFile(exerciseId, docId);
        if (cancelled) return;
        let arrayBuffer: ArrayBuffer;
        const bufUnknown = buffer as unknown;
        if (bufUnknown instanceof ArrayBuffer) {
          arrayBuffer = bufUnknown;
        } else if (bufUnknown instanceof Uint8Array) {
          arrayBuffer = (bufUnknown as Uint8Array).buffer as ArrayBuffer;
        } else if (bufUnknown instanceof Blob) {
          arrayBuffer = await (bufUnknown as Blob).arrayBuffer();
        } else if ((buffer as any)?.data instanceof ArrayBuffer) {
          arrayBuffer = (buffer as any).data;
        } else {
          arrayBuffer = buffer as unknown as ArrayBuffer;
        }
        setPdfBuffer(arrayBuffer);
        setFileName(docId);
        await loadDocument(arrayBuffer);
        if (cancelled) return;
        const mappedFields = (existingDocument.fields ?? []).map(mapDtoToField);
        wrappedSetCurrentFields(mappedFields);
        wrappedSetSourceIndices(existingDocument.sourcePageIndices ?? null);
      } catch (err) {
        if (!cancelled) {
          setExistingLoadError(err instanceof Error ? err.message : 'Failed to load document');
        }
      } finally {
        if (!cancelled) {
          setIsLoadingExisting(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, isEditingExisting, existingDocument?.id, exerciseId, loadDocument]);

  const handleClose = useCallback(() => {
    resetDocument();
    setFileName(null);
    setCurrentFields(null);
    setCurrentSourcePageIndices(null);
    setPdfBufferChanged(false);
    setIsLoadingExisting(false);
    setExistingLoadError(null);
    setSaveError(null);
    setIsSaving(false);
    onClose();
  }, [resetDocument, onClose]);

  const handlePdfBytesChange = useCallback(async (buffer: ArrayBuffer, _pageCount: number) => {
    setPdfBuffer(buffer);
    setPdfBufferChanged(true);
    // Keep fileName if already set, otherwise use generic
    setFileName((prev) => prev ?? 'document.pdf');
    await loadDocument(buffer);
  }, [loadDocument]);

  const handleChangeFile = useCallback(() => {
    resetDocument();
    setFileName(null);
    setCurrentFields(null);
    setCurrentSourcePageIndices(null);
    setPdfBuffer(null);
    setPdfBufferChanged(false);
    requestAnimationFrame(() => {
      const target = headerFileInputRef.current ?? fileInputRef.current;
      target?.click();
    });
  }, [resetDocument]);

  const handleFileSelect = useCallback(
    async (file: File) => {
      setFileName(file.name);
      try {
        const buffer = await file.arrayBuffer();
        setPdfBuffer(buffer);
        await loadDocument(buffer);
      } catch (err) {
        console.error('Failed to read file buffer:', err);
      }
    },
    [loadDocument]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const file = e.dataTransfer.files?.[0];
      if (file && (file.type === 'application/pdf' || file.name.endsWith('.pdf'))) {
        handleFileSelect(file);
      }
    },
    [handleFileSelect]
  );

  const handleSave = useCallback(async () => {
    // Use ref to avoid stale closure when Save clicked immediately after typing
    const fieldsToSave = structuredClone(currentFieldsRef.current ?? currentFields ?? initialExtractedFields);
    console.log('[PDF SAVE VALUES] ' + JSON.stringify({ fieldCount: fieldsToSave.length, textValuesCount: fieldsToSave.filter((f) => f.type === 'TEXT' && typeof f.value === 'string' && f.value.trim() !== '').length, checkedCount: fieldsToSave.filter((f) => f.type === 'CHECKBOX' && f.value === true).length, sample: fieldsToSave[0] ? { id: fieldsToSave[0].id, type: fieldsToSave[0].type, value: fieldsToSave[0].value } : null, sampleWithTest: fieldsToSave.find((f) => f.value === 'Test') ? { id: fieldsToSave.find((f) => f.value === 'Test')!.id, value: 'Test' } : null, isEditingExisting, existingDocumentId: existingDocument?.id ?? null, hasOnSaveExisting: !!onSaveExisting, isSaving, isLoadingExisting }));
    setSaveError(null);

    if (isEditingExisting && existingDocument && onSaveExisting) {
      setIsSaving(true);
      try {
        // If PDF was merged (new pages added), upload new file before saving fields/indices
        if (pdfBufferChanged && pdfBuffer) {
          const file = new File([pdfBuffer], fileName ?? 'document.pdf', { type: 'application/pdf' });
          // pageCount is current effective numPages after merge
          const currentPageCount = numPages;
          await pdfExerciseDocumentApi.updateDocumentFile(
            exerciseId,
            existingDocument.id,
            file,
            currentPageCount,
            currentSourceRef.current ?? currentSourcePageIndices,
          );
        }
        console.log('[PDF SAVE API START] ' + JSON.stringify({ documentId: existingDocument.id, fieldCount: fieldsToSave.length, fieldsWithValue: fieldsToSave.filter((f) => f.value != null && f.value !== '' && f.value !== false).length, sampleValues: fieldsToSave.slice(0, 3).map((f) => ({ id: f.id, value: f.value })) }));
        await onSaveExisting(existingDocument.id, fieldsToSave, currentSourceRef.current ?? currentSourcePageIndices);
        console.log('[PDF SAVE API SUCCESS] ' + JSON.stringify({ documentId: existingDocument.id }));
        handleClose();
      } catch (err) {
        console.log('[PDF SAVE API ERROR] ' + JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
        setSaveError(err instanceof Error ? err.message : 'Ошибка сохранения');
      } finally {
        setIsSaving(false);
      }
      return;
    }

    if (!fileName || !pdfBuffer) return;

    const draft: PdfExerciseDraft = {
      id: crypto.randomUUID(),
      exerciseId,
      fileName,
      pageCount: numPages,
      fields: fieldsToSave,
      sourcePageIndices: currentSourceRef.current ?? currentSourcePageIndices,
      pdfBuffer,
      createdAt: new Date().toISOString(),
    };

    setIsSaving(true);
    try {
      await onSaveDraft(draft);
      handleClose();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Ошибка сохранения PDF');
    } finally {
      setIsSaving(false);
    }
  }, [exerciseId, fileName, numPages, currentFields, initialExtractedFields, currentSourcePageIndices, pdfBuffer, pdfBufferChanged, onSaveDraft, onSaveExisting, isEditingExisting, existingDocument, handleClose]);

  const editorInitialFields = useMemo(() => {
    if (isEditingExisting) {
      return currentFields ?? [];
    }
    return initialExtractedFields;
  }, [isEditingExisting, currentFields, initialExtractedFields]);

  const editorKey = useMemo(() => {
    return isEditingExisting && existingDocument ? `existing_${existingDocument.id}` : (pdf as any)?.fingerprints?.[0] || `pdf_${fileName}`;
  }, [isEditingExisting, existingDocument?.id, pdf, fileName]);

  const effectiveNumPages = pdfBufferChanged ? numPages : (isEditingExisting ? (existingDocument?.pageCount ?? numPages) : numPages);

  return (
    <Dialog fullScreen open={open} onClose={handleClose}>
      <ExerciseComposerHeader
        title={isEditingExisting
          ? `Интерактивный PDF: редактирование`
          : fileName ? `Интерактивный PDF: ${fileName}` : 'Новое интерактивное PDF-задание'}
        onClose={handleClose}
        actions={pdf && (
          <>
            {/* Единый правый край шапки: слева ⋯, справа зелёная «Сохранить».
                «Сменить файл» живёт в ⋯, как в Image-композере. */}
            <ComposerOverflowMenu
              fieldsCount={(currentFields ?? initialExtractedFields)?.length ?? 0}
              onChangeFile={handleChangeFile}
            />
            <Button
              variant="contained"
              color="success"
              size="small"
              onClick={handleSave}
              disabled={isSaving || isLoadingExisting}
            >
              {isSaving ? <CircularProgress size={16} color="inherit" sx={{ mr: 1 }} /> : null}
              {isEditingExisting ? 'Сохранить изменения' : 'Сохранить задание'}
            </Button>
            <input
              ref={headerFileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFileSelect(f);
                e.currentTarget.value = '';
              }}
            />
          </>
        )}
      />

      <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', bgcolor: 'background.default', overflow: 'hidden' }}>
        {(error || existingLoadError || saveError) && (
          <Alert severity="error" sx={{ m: 2 }}>
            {error ?? existingLoadError ?? saveError}
          </Alert>
        )}

        {diagnostics && diagnostics.unsupportedFields.length > 0 && (
          <Alert severity="warning" sx={{ mx: 2, mt: 2 }}>
            Обнаружены неподдерживаемые поля ({diagnostics.unsupportedFields.length}), они были исключены:
            <ul style={{ margin: '4px 0 0', paddingLeft: 20 }}>
              {diagnostics.unsupportedFields.map((u, i) => (
                <li key={i}>
                  Стр. {u.pageIndex + 1}: {u.fieldName || 'Без имени'} ({u.type}) — {u.reason}
                </li>
              ))}
            </ul>
          </Alert>
        )}

        {(isLoading || isLoadingExisting) && (
          <Box data-pdf-debug={isLoadingExisting ? 'LOADER_EXISTING' : 'LOADER_NEW'} sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
            <CircularProgress />
            <Typography variant="body2" color="text.secondary">
              {isLoadingExisting ? 'Загрузка сохранённого документа...' : 'Анализ структуры документа и извлечение полей...'}
            </Typography>
          </Box>
        )}

        {!pdf && !isLoading && !isLoadingExisting && (
          <Box
            data-pdf-debug="EMPTY"
            sx={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              p: 3,
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
          >
            <Paper
              variant="outlined"
              sx={{
                maxWidth: 540,
                width: '100%',
                p: 5,
                textAlign: 'center',
                borderStyle: 'dashed',
                borderWidth: 2,
                borderColor: 'divider',
                bgcolor: 'background.paper',
                borderRadius: 3,
              }}
            >
              <CloudUploadIcon sx={{ fontSize: 64, color: 'text.disabled', mb: 2 }} />
              <Typography variant="h6" fontWeight={600} gutterBottom>
                Загрузите рабочий лист в формате PDF
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                Поддерживаются как документы с готовыми полями AcroForm, так и обычные страницы для разметки мест под ответы.
              </Typography>
              <Button
                variant="contained"
                startIcon={<PictureAsPdfIcon />}
                onClick={() => fileInputRef.current?.click()}
                sx={{ px: 3, py: 1 }}
              >
                Выбрать PDF файл
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileSelect(f);
                }}
              />
            </Paper>
          </Box>
        )}

        {pdf && !isLoading && !isLoadingExisting && (!isEditingExisting || currentFields != null) && (
          <Box data-pdf-debug="EDITOR" sx={{ flex: 1, overflow: 'hidden' }}>
            <PdfFormEditor
              key={editorKey}
              pdf={pdf}
              initialFields={editorInitialFields}
              numPages={effectiveNumPages}
              initialSourcePageIndices={currentSourcePageIndices ?? existingDocument?.sourcePageIndices ?? null}
              onChange={wrappedSetCurrentFields}
              onSourcePageIndicesChange={wrappedSetSourceIndices}
              onPdfBytesChange={handlePdfBytesChange}
            />
          </Box>
        )}
      </Box>
    </Dialog>
  );
}