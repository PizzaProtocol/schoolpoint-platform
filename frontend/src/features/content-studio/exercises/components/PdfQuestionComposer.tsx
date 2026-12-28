import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import {
  Dialog,
  Typography,
  Button,
  Box,
  CircularProgress,
  Paper,
  Alert,
  Tabs,
  Tab,
} from '@mui/material';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import GraphicEqIcon from '@mui/icons-material/GraphicEq';

import { usePdfDocument } from '../../../pdf-form/hooks/usePdfDocument';
import { PdfFormEditor } from '../../../pdf-form/components/PdfFormEditor';
import type { PdfExerciseField, PdfIdReconciliationRequest } from '../../../pdf-form/model/types';
import type { PdfAnnotation } from '../../../pdf-form/model/annotationTypes';
import type { PdfPageGeometry } from '../../../pdf-form/model/pdfPageGeometry';
import { arePdfFieldsSemanticallyEqual } from '../../../pdf-form/model/arePdfFieldsEqual';
import { arePdfAnnotationsEqual } from '../../../pdf-form/model/arePdfAnnotationsEqual';
import { getPdfSaveErrorMessage } from '../../../pdf-form/model/pdfSaveErrors';
import { dtoToPdfAnnotations, serializeAnnotationsForComparison } from '../../../pdf-form/model/annotationMappers';
import { ExerciseComposerHeader } from './ExerciseComposerHeader';
import { ComposerOverflowMenu } from './ComposerOverflowMenu';
import {
  pdfExerciseDocumentApi,
  type PdfExerciseAnnotationDto,
  type PdfExerciseDocumentDto,
  type PdfExerciseFieldDto,
} from '../api/pdfExerciseDocument.api';
import {
  fromEditorFieldDto,
  remapAnnotationIdsInPlace,
  remapFieldIdsInPlace,
  serverIdSetFromResponse,
} from '../../../pdf-form/model/pdfFieldMapper';
import { usePermissions, PermissionCode } from '../../../../shared/rbac';
import { ExerciseAudioSection } from './ExerciseAudioSection';
import { PdfComposerAudioStrip } from './PdfComposerAudioStrip';
import { useStudentExerciseAudioDocuments } from '../hooks/useExerciseAudioDocuments';

export interface PdfExerciseDraft {
  id: string;
  exerciseId: number;
  fileName: string;
  pageCount: number;
  fields: PdfExerciseField[];
  /** Source PDF page indices included in this exercise. null = all pages. */
  sourcePageIndices: number[] | null;
  /** Authored annotations (Pencil/Brush/Highlight/TEXT_BOX). */
  annotations: PdfAnnotation[];
  /** Raw PDF binary buffer for upload to backend. */
  pdfBuffer: ArrayBuffer;
  /** Extracted per-page PDF geometry (E1.2); null/undefined legacy fallback. */
  pageGeometry?: PdfPageGeometry[] | null;
  createdAt: string;
}

export interface PdfExistingSaveResult {
  version?: number;
  fieldIdMap?: Record<string, string>;
  annotationIdMap?: Record<string, string>;
  savedFields?: PdfExerciseFieldDto[];
  savedAnnotations?: PdfExerciseAnnotationDto[];
}

export interface PdfQuestionComposerProps {
  open: boolean;
  onClose: () => void;
  exerciseId: number;
  existingDocument?: PdfExerciseDocumentDto | null;
  onSaveDraft: (draft: PdfExerciseDraft) => Promise<void>;
  onSaveExisting?: (
    documentId: string,
    fields: PdfExerciseField[],
    sourcePageIndices: number[] | null,
    expectedVersion?: number | null,
    annotations?: PdfAnnotation[],
  ) => Promise<PdfExistingSaveResult | void>;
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
    extractionError,
    isLoading,
    error,
    numPages,
    pageGeometry,
    loadDocument,
    resetDocument,
  } = usePdfDocument();

  const [fileName, setFileName] = useState<string | null>(null);
  const [currentFields, setCurrentFields] = useState<PdfExerciseField[] | null>(null);
  const [currentAnnotations, setCurrentAnnotations] = useState<PdfAnnotation[] | null>(null);
  const [editorInitialAnnotations, setEditorInitialAnnotations] = useState<PdfAnnotation[]>([]);
  const [currentSourcePageIndices, setCurrentSourcePageIndices] = useState<number[] | null>(null);
  const [pdfBuffer, setPdfBuffer] = useState<ArrayBuffer | null>(null);
  const [pdfBufferChanged, setPdfBufferChanged] = useState(false);
  const [isLoadingExisting, setIsLoadingExisting] = useState(false);
  const [existingLoadError, setExistingLoadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Composer tabs: PDF field editing vs exercise-level audio sidecar. The PDF
  // editor stays mounted while the audio tab is active (hidden via CSS), so
  // its runtime state (selection, history, drafts) survives tab switches and
  // the existing save flow is untouched.
  const [composerTab, setComposerTab] = useState<'pdf' | 'audio'>('pdf');
  const { hasPermission } = usePermissions();
  const canViewAudio = hasPermission(PermissionCode.EXERCISE_VIEW);
  // Общий query key с ExerciseAudioSection и стрипом: кэш shared, лишних
  // запросов нет. Нужно только чтобы показать/скрыть «Управление» в строке
  // вкладок (кнопка видна лишь когда аудио реально есть).
  const { data: composerAudios } = useStudentExerciseAudioDocuments(canViewAudio ? exerciseId : null);
  const hasComposerAudios = Array.isArray(composerAudios) && composerAudios.length > 0;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const headerFileInputRef = useRef<HTMLInputElement>(null);

  const isEditingExisting = existingDocument != null;

  const currentFieldsRef = useRef(currentFields);
  const currentAnnotationsRef = useRef<PdfAnnotation[] | null>(null);
  const currentSourceRef = useRef(currentSourcePageIndices);
  useEffect(() => {
    currentFieldsRef.current = currentFields;
  }, [currentFields]);
  useEffect(() => {
    currentSourceRef.current = currentSourcePageIndices;
  }, [currentSourcePageIndices]);

  const knownServerFieldIdsRef = useRef<Set<string>>(new Set());
  const knownServerAnnotationIdsRef = useRef<Set<string>>(new Set());
  const lastSavedAnnotationsKeyRef = useRef<string | null>(null);
  const reconcileTokenRef = useRef(0);
  const [idReconciliation, setIdReconciliation] = useState<PdfIdReconciliationRequest | null>(null);

  const pageGeometryRef = useRef<PdfPageGeometry[] | null>(pageGeometry ?? null);
  useEffect(() => {
    pageGeometryRef.current = pageGeometry ?? null;
  }, [pageGeometry]);
  const currentVersionRef = useRef<number | null>(existingDocument?.version ?? null);
  useEffect(() => {
    if (existingDocument) currentVersionRef.current = existingDocument.version;
  }, [existingDocument]);
  const geometryBackfillRef = useRef<Promise<void> | null>(null);
  const backfilledDocIdRef = useRef<string | null>(null);

  // E1.2: legacy documents (pageGeometry == null) are backfilled via PUT /page-geometry.
  // Local version is updated from the returned DTO so the next save cannot hit a stale version.
  useEffect(() => {
    if (!open || !isEditingExisting || !existingDocument || existingDocument.isDeleted) return;
    if (existingDocument.pageGeometry != null) return;
    if (!pageGeometry || pageGeometry.length === 0) return;
    if (backfilledDocIdRef.current === existingDocument.id) return;
    const docId = existingDocument.id;
    backfilledDocIdRef.current = docId;
    let cancelled = false;
    const promise = (async () => {
      try {
        const updated = await pdfExerciseDocumentApi.updatePageGeometry(exerciseId, docId, pageGeometry);
        if (cancelled) return;
        currentVersionRef.current = updated.version;
        if (updated.pageGeometry) pageGeometryRef.current = updated.pageGeometry;
      } catch (err) {
        if (!cancelled) {
          if (backfilledDocIdRef.current === docId) backfilledDocIdRef.current = null;
          setSaveError(getPdfSaveErrorMessage(err, 'Ошибка сохранения геометрии страниц'));
        }
      }
    })();
    geometryBackfillRef.current = promise;
    return () => { cancelled = true; };
  }, [open, isEditingExisting, existingDocument, pageGeometry, exerciseId]);

  const wrappedSetCurrentFields = useCallback((nextFields: PdfExerciseField[]) => {
    const prev = currentFieldsRef.current;
    if (prev && arePdfFieldsSemanticallyEqual(prev, nextFields)) return;
    currentFieldsRef.current = nextFields;
    setCurrentFields(nextFields);
  }, []);

  const wrappedSetCurrentAnnotations = useCallback((nextAnnotations: PdfAnnotation[]) => {
    const prev = currentAnnotationsRef.current;
    if (prev && arePdfAnnotationsEqual(prev, nextAnnotations)) return;
    currentAnnotationsRef.current = nextAnnotations;
    setCurrentAnnotations(nextAnnotations);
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
    // If document is soft-deleted, stop any fetch and treat as missing.
    if (existingDocument.isDeleted === true) {
      setIsLoadingExisting(false);
      setExistingLoadError(null);
      return;
    }
    if (pdf && currentFields && existingDocument && !isLoadingExisting) {
      const mappedExisting = existingDocument.fields.map(fromEditorFieldDto);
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
        const mappedFields = (existingDocument.fields ?? []).map(fromEditorFieldDto);
        const mappedAnnotations = dtoToPdfAnnotations(existingDocument.annotations ?? []);
        knownServerFieldIdsRef.current = new Set((existingDocument.fields ?? []).map((f) => f.id));
        knownServerAnnotationIdsRef.current = new Set((existingDocument.annotations ?? []).map((a) => a.id));
        setEditorInitialAnnotations(mappedAnnotations);
        wrappedSetCurrentFields(mappedFields);
        wrappedSetCurrentAnnotations(mappedAnnotations);
        lastSavedAnnotationsKeyRef.current = serializeAnnotationsForComparison(mappedAnnotations);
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
    setCurrentAnnotations(null);
    setEditorInitialAnnotations([]);
    setCurrentSourcePageIndices(null);
    setPdfBufferChanged(false);
    setIsLoadingExisting(false);
    setExistingLoadError(null);
    setSaveError(null);
    setIsSaving(false);
    geometryBackfillRef.current = null;
    backfilledDocIdRef.current = null;
    currentVersionRef.current = null;
    knownServerFieldIdsRef.current = new Set();
    knownServerAnnotationIdsRef.current = new Set();
    lastSavedAnnotationsKeyRef.current = null;
    setIdReconciliation(null);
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
    setCurrentAnnotations(null);
    setEditorInitialAnnotations([]);
    setCurrentSourcePageIndices(null);
    setPdfBuffer(null);
    setPdfBufferChanged(false);
    knownServerFieldIdsRef.current = new Set();
    knownServerAnnotationIdsRef.current = new Set();
    lastSavedAnnotationsKeyRef.current = null;
    setIdReconciliation(null);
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
    const annotationsToSave = structuredClone(
      currentAnnotationsRef.current ?? currentAnnotations ?? editorInitialAnnotations,
    );
    setSaveError(null);

    if (isEditingExisting && existingDocument && onSaveExisting) {
      setIsSaving(true);
      try {
        // Wait for legacy pageGeometry backfill (if it was started) before saving.
        if (geometryBackfillRef.current) {
          await geometryBackfillRef.current.catch(() => undefined);
        }
        // Structural step 1: if PDF was merged (new pages added), upload new file before fields.
        if (pdfBufferChanged && pdfBuffer) {
          const file = new File([pdfBuffer], fileName ?? 'document.pdf', { type: 'application/pdf' });
          // pageCount is current effective numPages after merge
          const currentPageCount = numPages;
          const updatedDoc = await pdfExerciseDocumentApi.updateDocumentFile(
            exerciseId,
            existingDocument.id,
            file,
            currentPageCount,
            currentSourceRef.current ?? currentSourcePageIndices,
            undefined,
            pageGeometryRef.current,
          );
          currentVersionRef.current = updatedDoc.version;
          if (updatedDoc.pageGeometry) pageGeometryRef.current = updatedDoc.pageGeometry;
        }
        const saveResult = await onSaveExisting(
          existingDocument.id,
          fieldsToSave,
          currentSourceRef.current ?? currentSourcePageIndices,
          currentVersionRef.current,
          annotationsToSave,
        );
        if (saveResult) {
          if (saveResult.version != null) currentVersionRef.current = saveResult.version;
          if (saveResult.savedFields) {
            knownServerFieldIdsRef.current = serverIdSetFromResponse(saveResult.savedFields);
          }
          if (saveResult.savedAnnotations) {
            knownServerAnnotationIdsRef.current = serverIdSetFromResponse(saveResult.savedAnnotations);
          }
          const fieldIdMap = saveResult.fieldIdMap ?? {};
          const annotationIdMap = saveResult.annotationIdMap ?? {};
          const hasFieldMap = Object.keys(fieldIdMap).length > 0;
          const hasAnnotationMap = Object.keys(annotationIdMap).length > 0;
          if (hasFieldMap) {
            const mappedFields = remapFieldIdsInPlace(currentFieldsRef.current ?? fieldsToSave, fieldIdMap);
            currentFieldsRef.current = mappedFields;
            setCurrentFields(mappedFields);
          }
          if (hasAnnotationMap) {
            const mappedAnnotations = remapAnnotationIdsInPlace(
              currentAnnotationsRef.current ?? annotationsToSave,
              annotationIdMap,
            );
            currentAnnotationsRef.current = mappedAnnotations;
            setCurrentAnnotations(mappedAnnotations);
          }
          if (hasFieldMap || hasAnnotationMap) {
            reconcileTokenRef.current += 1;
            setIdReconciliation({
              token: reconcileTokenRef.current,
              fieldIdMap: hasFieldMap ? fieldIdMap : undefined,
              annotationIdMap: hasAnnotationMap ? annotationIdMap : undefined,
            });
          }
          const baselineAnnotations = hasAnnotationMap
            ? remapAnnotationIdsInPlace(annotationsToSave, annotationIdMap)
            : annotationsToSave;
          lastSavedAnnotationsKeyRef.current = serializeAnnotationsForComparison(baselineAnnotations);
        } else {
          lastSavedAnnotationsKeyRef.current = serializeAnnotationsForComparison(annotationsToSave);
        }
      } catch (err) {
        const errVersion = err && typeof err === 'object'
          ? (err as { currentVersion?: unknown }).currentVersion
          : undefined;
        if (typeof errVersion === 'number') currentVersionRef.current = errVersion;
        setSaveError(getPdfSaveErrorMessage(err, 'Ошибка сохранения'));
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
      annotations: annotationsToSave,
      sourcePageIndices: currentSourceRef.current ?? currentSourcePageIndices,
      pdfBuffer,
      pageGeometry: pageGeometryRef.current ?? pageGeometry ?? null,
      createdAt: new Date().toISOString(),
    };

    setIsSaving(true);
    try {
      await onSaveDraft(draft);
      handleClose();
    } catch (err) {
      setSaveError(getPdfSaveErrorMessage(err, 'Ошибка сохранения PDF'));
    } finally {
      setIsSaving(false);
    }
  }, [exerciseId, fileName, numPages, currentFields, initialExtractedFields, currentAnnotations, editorInitialAnnotations, currentSourcePageIndices, pdfBuffer, pdfBufferChanged, pageGeometry, onSaveDraft, onSaveExisting, isEditingExisting, existingDocument, handleClose]);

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

        {extractionError && (
          <Alert severity="warning" sx={{ mx: 2, mt: 2 }}>
            Не удалось автоматически извлечь поля AcroForm: {extractionError}.
            Можно создать поля вручную или запустить автодетект.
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

        {!isLoading && !isLoadingExisting && (
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              borderBottom: '1px solid',
              borderColor: 'divider',
              pl: 2,
              pr: 1,
              flexShrink: 0,
            }}
          >
            <Tabs
              value={composerTab}
              onChange={(_e, v: 'pdf' | 'audio') => setComposerTab(v)}
              aria-label="Разделы композера PDF-задания"
              sx={{ flex: 1, minWidth: 0 }}
            >
              <Tab value="pdf" label="Поля PDF" />
              <Tab
                value="audio"
                label="Аудио"
                icon={<GraphicEqIcon fontSize="small" />}
                iconPosition="start"
                data-testid="pdf-composer-audio-tab"
              />
            </Tabs>
            {/* Единственное действие управления аудио: видно только на странице
                PDF и только когда треки реально есть. На вкладке «Аудио» оно
                не нужно — управление уже открыто. */}
            {composerTab === 'pdf' && canViewAudio && hasComposerAudios && (
              <Button
                size="small"
                onClick={() => setComposerTab('audio')}
                aria-label="Управлять аудиоматериалами"
                sx={{ flexShrink: 0, ml: 1 }}
              >
                Управление
              </Button>
            )}
          </Box>
        )}

        {composerTab === 'audio' && !isLoading && !isLoadingExisting && (
          <Box data-pdf-debug="AUDIO" sx={{ flex: 1, overflowY: 'auto', p: 2 }}>
            {/* Exercise-level audio sidecar (same component as the library
                editor page — single CRUD implementation). Audio belongs to the
                exercise as a whole, not to this PDF document; the PDF save
                flow above is unaffected. */}
            <ExerciseAudioSection
              exerciseId={exerciseId}
              canView={hasPermission(PermissionCode.EXERCISE_VIEW)}
              canEdit={hasPermission(PermissionCode.EXERCISE_EDIT)}
            />
          </Box>
        )}

        <Box sx={{ flex: 1, display: composerTab === 'pdf' ? 'flex' : 'none', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Аудио как часть задания: плееры — на странице PDF рядом с контентом,
            прослушивание без перехода во вкладку «Аудио». Управление (CRUD)
            остаётся в ExerciseAudioSection на вкладке «Аудио»; вкладки
            взаимоисключающие, второго экземпляра трека нет. Пусто → null. */}
        {composerTab === 'pdf' && !isLoading && !isLoadingExisting && (
          <PdfComposerAudioStrip
            exerciseId={exerciseId}
            canView={canViewAudio}
          />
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
              initialAnnotations={editorInitialAnnotations}
              numPages={effectiveNumPages}
              initialSourcePageIndices={currentSourcePageIndices ?? existingDocument?.sourcePageIndices ?? null}
              onChange={wrappedSetCurrentFields}
              onAnnotationsChange={wrappedSetCurrentAnnotations}
              onSourcePageIndicesChange={wrappedSetSourceIndices}
              onPdfBytesChange={handlePdfBytesChange}
              idReconciliation={idReconciliation}
            />
          </Box>
        )}
        </Box>
      </Box>
    </Dialog>
  );
}