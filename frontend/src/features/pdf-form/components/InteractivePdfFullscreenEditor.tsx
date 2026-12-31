import React, { useReducer, useCallback, useState, useMemo, useEffect, useRef } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { EditorMode, EditorState, PdfExerciseField } from '../model/types';
import type { AnnotationStyle, AnnotationTool, PdfAnnotation, PdfPoint } from '../model/annotationTypes';
import { INITIAL_STATE } from '../model/types';
import { editorReducer } from '../model/editorReducer';
import { usePdfHistory } from '../hooks/usePdfHistory';
import { usePdfFormFill } from '../hooks/usePdfFormFill';
import { usePdfDetectionSuggestions } from '../hooks/usePdfDetectionSuggestions';
import { serializePdf, createDownloadBlob } from '../pdf/pdfSerializer';
import { mergePdfBuffersSelected } from '../pdf/pdfMerger';
import { getNextTabTarget } from '../model/tabNavigation';
import {
  buildFieldSaveDtos,
  buildIdReconciliationMap,
  fromEditorFieldDto,
  remapAnnotationIdsInPlace,
  remapFieldIdsInPlace,
  serverIdSetFromResponse,
} from '../model/pdfFieldMapper';
import { annotationsToDtos, dtoToPdfAnnotations } from '../model/annotationMappers';
import {
  extractPdfPageGeometry,
  extractPdfPageGeometryFromBytes,
  type PdfPageGeometry,
} from '../model/pdfPageGeometry';
import { PdfToolbar } from './PdfToolbar';
import { PdfViewer } from './PdfViewer';
import type { TextBoxPlacementRequest } from './PdfTextAnnotationLayer';
import { withTextBoxFontSize, withTextBoxColor, textBoxFramePdf, textBoxExtentPdf } from '../model/textBoxLogic';
import { clampRectToPage } from '../pdf/pdfCoordinates';
import { PdfFieldProperties } from './PdfFieldProperties';
import { PdfPreviewDialog } from './PdfPreviewDialog';
import { AddPagesDialog } from './AddPagesDialog';
import { PdfSuggestionActionsBar } from './PdfSuggestionOverlay';
import { Box, Alert, Button, Snackbar, Typography, IconButton, Paper } from '@mui/material';
import { ThemeProvider as MuiThemeProvider, useTheme } from '@mui/material/styles';
import { buildPdfShellTheme } from '../model/pdfShellTheme';
import { usePdfTheme } from '../hooks/usePdfTheme';
import { usePdfNightMode } from '../hooks/usePdfNightMode';
import CloseIcon from '@mui/icons-material/Close';
import { ConfirmDialog } from '../../../shared/design-system/components/ConfirmDialog';
import { useQueryClient } from '@tanstack/react-query';
import { pdfExerciseDocumentApi, type PdfExerciseDocumentDto } from '../../content-studio/exercises/api/pdfExerciseDocument.api';
import { EXERCISE_AUDIO_FULLSCREEN_TARGET_ATTR } from '../../content-studio/exercises/components/ExerciseAudioSessionHost';
import { pdfDocumentKeys } from '../../content-studio/exercises/hooks/usePdfExerciseDocuments';
import { StickyAudioHeader } from '../../../shared/audio/StickyAudioHeader';
import { LessonAudioPicker } from '../../lesson-editor/blocks/audio/LessonAudioPicker';
import { DEFAULT_PDF_FIELD_FONT_SIZE_PT } from '../model/types';
import { getPdfSaveErrorMessage, isPdfVersionConflict } from '../model/pdfSaveErrors';

interface InteractivePdfFullscreenEditorProps {
  pdf: PDFDocumentProxy;
  pdfDocument: PdfExerciseDocumentDto;
  exerciseId: number;
  onClose: () => void;
  /** Optional: called when fields persist, to sync parent preview */
  onPersistSuccess?: () => void;
  /** Audio attached to the interactive card (passed through from the card). */
  audioAssetId?: string | null;
  audioTitle?: string | null;
  /** Read-only surface: playback only, no picker/upload/remove controls. */
  readOnly?: boolean;
  lessonId?: number | null;
  /** Called when audio is attached/replaced/removed in edit mode. */
  onAttachAudio?: (result: { audioAssetId?: string; audioTitle?: string }) => void;
}

export function InteractivePdfFullscreenEditor({
  pdf,
  pdfDocument,
  exerciseId,
  onClose,
  onPersistSuccess,
  audioAssetId = null,
  audioTitle = null,
  readOnly = false,
  lessonId = null,
  onAttachAudio,
}: InteractivePdfFullscreenEditorProps): React.JSX.Element {
  // audioAssetId/audioTitle приходят из PdfFullscreenPortal (живые селекторы
  // zustand-стора), поэтому привязка/удаление аудио перерисовывают шапку без
  // переоткрытия полноэкранного режима.

  const initialFields = useMemo(() => (pdfDocument.fields ?? []).map(fromEditorFieldDto), [pdfDocument.fields]);
  const initialAnnotations = useMemo(() => dtoToPdfAnnotations((pdfDocument as unknown as { annotations?: NonNullable<PdfExerciseDocumentDto['annotations']> }).annotations ?? []), [pdfDocument]);
  const initialSourcePageIndices = pdfDocument.sourcePageIndices ?? null;
  const numPages = pdf.numPages;

  const [state, dispatch] = useReducer(editorReducer, {
    ...INITIAL_STATE,
    fields: structuredClone(initialFields),
    annotations: structuredClone(initialAnnotations),
    totalPages: pdfDocument.sourcePageIndices ? pdfDocument.sourcePageIndices.length : numPages,
    sourcePageIndices: initialSourcePageIndices ? [...initialSourcePageIndices] : null,
  } as EditorState);

  const [exportError, setExportError] = useState<string | null>(null);
  const [replaceSuggestionsConfirmOpen, setReplaceSuggestionsConfirmOpen] = useState(false);
  const [deletePageConfirmOpen, setDeletePageConfirmOpen] = useState(false);
  const [pendingDeletePageIndex, setPendingDeletePageIndex] = useState<number | null>(null);
  const [isAddingPages, setIsAddingPages] = useState(false);
  const [addPagesSuccess, setAddPagesSuccess] = useState<string | null>(null);
  const addPagesInputRef = useRef<HTMLInputElement>(null);
  const [addPagesDialogOpen, setAddPagesDialogOpen] = useState(false);
  const [pendingAddPagesBytes, setPendingAddPagesBytes] = useState<ArrayBuffer | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isPreviewGenerating, setIsPreviewGenerating] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [audioPickerOpen, setAudioPickerOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const handleZoomIn = useCallback(() => setZoom((z) => Math.min(2, Math.round((z + 0.1) * 10) / 10)), []);
  const handleZoomOut = useCallback(() => setZoom((z) => Math.max(0.5, Math.round((z - 0.1) * 10) / 10)), []);
  const handleZoomReset = useCallback(() => setZoom(1), []);

  const queryClient = useQueryClient();
  const [fieldsSaveError, setFieldsSaveError] = useState<string | null>(null);
  const [annotationsSaveError, setAnnotationsSaveError] = useState<string | null>(null);
  const saveError = fieldsSaveError ?? annotationsSaveError;
  const clearSaveErrors = useCallback(() => {
    setFieldsSaveError(null);
    setAnnotationsSaveError(null);
  }, []);
  const saveTimeoutRef = useRef<number | null>(null);
  const fieldsRetryTimeoutRef = useRef<number | null>(null);
  const annotationSaveTimeoutRef = useRef<number | null>(null);
  const annotationsRetryTimeoutRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const previewGenerationRef = useRef(0);

  // Live refs — актуальный стейт в реальном времени, без устаревших замыканий.
  // Триггеры сохранения и асинхронные структурные операции читают только их.
  // Синхронизация — строго внутри useEffect (чистота рендеринга, react-hooks/refs).
  const fieldsRef = useRef(state.fields);
  const sourcePageIndicesRef = useRef(state.sourcePageIndices);
  const annotationsRef = useRef(state.annotations);
  const onPersistSuccessRef = useRef(onPersistSuccess);
  const previewUrlRef = useRef<string | null>(null);
  const documentVersionRef = useRef<number>(pdfDocument.version ?? 0);
  const pageGeometryRef = useRef<PdfPageGeometry[] | null>(pdfDocument.pageGeometry ?? null);
  const geometryBackfillDocRef = useRef<string | null>(null);
  // Serialize every versioned mutation (geometry backfill, source pages, fields,
  // annotations) so each request reads the version produced by the previous one.
  const persistQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const enqueuePersist = useCallback(
    <T,>(task: () => Promise<T>): Promise<T> => {
      const run = persistQueueRef.current.catch(() => {}).then(task);
      persistQueueRef.current = run.then(() => undefined, () => undefined);
      return run;
    },
    [],
  );

  useEffect(() => {
    fieldsRef.current = state.fields;
  }, [state.fields]);

  useEffect(() => {
    sourcePageIndicesRef.current = state.sourcePageIndices;
  }, [state.sourcePageIndices]);

  useEffect(() => {
    annotationsRef.current = state.annotations;
  }, [state.annotations]);

  useEffect(() => {
    onPersistSuccessRef.current = onPersistSuccess;
  }, [onPersistSuccess]);

  // Единственное место размонтирования: флаг, все таймеры, поколение превью, Blob URL.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (saveTimeoutRef.current) window.clearTimeout(saveTimeoutRef.current);
      if (fieldsRetryTimeoutRef.current) window.clearTimeout(fieldsRetryTimeoutRef.current);
      if (annotationSaveTimeoutRef.current) window.clearTimeout(annotationSaveTimeoutRef.current);
      if (annotationsRetryTimeoutRef.current) window.clearTimeout(annotationsRetryTimeoutRef.current);
      previewGenerationRef.current += 1;
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    documentVersionRef.current = pdfDocument.version ?? 0;
    pageGeometryRef.current = pdfDocument.pageGeometry ?? null;
  }, [pdfDocument]);

  // E1.2: legacy document (pageGeometry == null) → extract from PDF proxy and backfill.
  useEffect(() => {
    if (pdfDocument.pageGeometry != null) return;
    if (geometryBackfillDocRef.current === pdfDocument.id) return;
    const docId = pdfDocument.id;
    let cancelled = false;
    geometryBackfillDocRef.current = docId;
    (async () => {
      try {
        const geometry = await extractPdfPageGeometry(pdf);
        if (cancelled || !mountedRef.current) return;
        pageGeometryRef.current = geometry;
        const updated = await enqueuePersist(() =>
          pdfExerciseDocumentApi.updatePageGeometry(exerciseId, docId, geometry),
        );
        if (cancelled || !mountedRef.current) return;
        pageGeometryRef.current = updated.pageGeometry ?? geometry;
        documentVersionRef.current = updated.version;
        queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.list(exerciseId) });
        queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.detail(exerciseId, docId) });
      } catch (err) {
        if (cancelled || !mountedRef.current) return;
        if (geometryBackfillDocRef.current === docId) geometryBackfillDocRef.current = null;
        setFieldsSaveError(getPdfSaveErrorMessage(err, 'Ошибка сохранения геометрии страниц'));
      }
    })();
    return () => { cancelled = true; };
  }, [pdf, pdfDocument.id, pdfDocument.pageGeometry, exerciseId, queryClient, enqueuePersist]);

  // Последний фактически сохранённый снимок sourcePageIndices (не пропсы —
  // пропсы не обновляются после updateSourcePageIndices и давали бы повторные запросы).
  const lastSavedSourcePageIndicesRef = useRef<number[] | null>(
    initialSourcePageIndices ? [...initialSourcePageIndices] : null,
  );

  // E1.1: server-known IDs per collection; overwritten (never append-only) after each save response.
  const knownServerFieldIdsRef = useRef<Set<string>>(
    new Set((pdfDocument.fields ?? []).map((f) => f.id)),
  );
  const knownServerAnnotationIdsRef = useRef<Set<string>>(
    new Set((pdfDocument.annotations ?? []).map((a) => a.id)),
  );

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

  // Persist fields on change (debounced) — reuse existing replaceFields API
  const persistFields = useCallback(
    async (fields: PdfExerciseField[], sourcePageIndices: number[] | null): Promise<Record<string, string>> =>
      enqueuePersist(async () => {
        try {
          // Strict order: structural source-page update first; then fields with the
          // version produced by that step (and the latest ETag version when queued).
          if (sourcePageIndices !== null) {
            if (JSON.stringify(lastSavedSourcePageIndicesRef.current) !== JSON.stringify(sourcePageIndices)) {
              const updatedDoc = await pdfExerciseDocumentApi.updateSourcePageIndices(
                exerciseId, pdfDocument.id, sourcePageIndices,
              );
              documentVersionRef.current = updatedDoc.version;
              lastSavedSourcePageIndicesRef.current = [...sourcePageIndices];
            }
          }
          const fieldDtos = buildFieldSaveDtos(fields, knownServerFieldIdsRef.current);
          const { fields: savedFields, version } = await pdfExerciseDocumentApi.replaceFields(
            exerciseId, pdfDocument.id, fieldDtos, documentVersionRef.current,
          );
          if (version != null) documentVersionRef.current = version;
          const fieldIdMap = buildIdReconciliationMap(fieldDtos, savedFields);
          knownServerFieldIdsRef.current = serverIdSetFromResponse(savedFields);
          if (Object.keys(fieldIdMap).length > 0) {
            // Update the live ref synchronously so queued/post-check saves already see
            // server ids (including edits made while the request was in flight).
            fieldsRef.current = remapFieldIdsInPlace(fieldsRef.current, fieldIdMap);
            dispatch({ type: 'RECONCILE_IDS', fieldIdMap });
            reconcileFieldIds(fieldIdMap);
          }
          queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.list(exerciseId) });
          queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.detail(exerciseId, pdfDocument.id) });
          setFieldsSaveError(null);
          return fieldIdMap;
        } catch (err) {
          setFieldsSaveError(getPdfSaveErrorMessage(err, 'Ошибка сохранения полей'));
          throw err;
        }
      }),
    [enqueuePersist, exerciseId, pdfDocument.id, queryClient, reconcileFieldIds],
  );

  // Stable serialization for field change detection — includes ALL persisted properties
  const serializeFieldsForKey = useCallback((fields: PdfExerciseField[]) => {
    return JSON.stringify(
      fields.map((f) => ({
        id: f.id,
        rect: f.rect,
        name: f.name,
        type: f.type,
        pageIndex: f.pageIndex,
        fontSize: f.fontSize ?? DEFAULT_PDF_FIELD_FONT_SIZE_PT,
        textColor: f.textColor ?? '#000000',
        value: f.value ?? '',
        required: f.required,
        readOnly: f.readOnly,
        correctAnswers: f.correctAnswers ?? [],
        caseSensitive: f.caseSensitive ?? false,
        exactMatch: f.exactMatch ?? false,
      }))
    );
  }, []);

  // Debounced autosave on structural changes (fields / sourcePageIndices)
  const prevFieldsKeyRef = useRef<string>('');
  const prevIndicesKeyRef = useRef<string>('');
  const lastPersistedFieldsKeyRef = useRef<string>('');
  const lastPersistedIndicesKeyRef = useRef<string>('');
  const fieldsSaveInFlightRef = useRef(false);
  // Track the keys of the state that was actually sent in the in-flight request
  const inFlightFieldsKeyRef = useRef<string>('');
  const inFlightIndicesKeyRef = useRef<string>('');
  // Retry state — отдельный таймер от debounce, очищается только при размонтировании
  const fieldsRetryCountRef = useRef(0);

  // Retry и пост-проверка перезапускают сохранение. Обращаются к триггеру
  // через ref с последней версией колбэка: прямая рекурсия внутри useCallback
  // — это доступ к переменной до её объявления (react-hooks/immutability).
  const triggerFieldsSaveRef = useRef<() => void>(() => {});

  const triggerFieldsSave = useCallback(() => {
    const fields = fieldsRef.current;
    const indices = sourcePageIndicesRef.current;
    const currentFieldsKey = serializeFieldsForKey(fields);
    const currentIndicesKey = JSON.stringify(indices);
    // Если ничего не изменилось с последнего успешного сохранения — пропуск
    if (currentFieldsKey === lastPersistedFieldsKeyRef.current && currentIndicesKey === lastPersistedIndicesKeyRef.current) {
      return;
    }
    // Одновременно не более одного запроса
    if (fieldsSaveInFlightRef.current) {
      return;
    }
    fieldsSaveInFlightRef.current = true;
    inFlightFieldsKeyRef.current = currentFieldsKey;
    inFlightIndicesKeyRef.current = currentIndicesKey;
    void (async () => {
      try {
        const fieldIdMap = await persistFields(fields, indices);
        if (!mountedRef.current) return;
        const reconciledFields = remapFieldIdsInPlace(fields, fieldIdMap);
        const persistedKey = serializeFieldsForKey(reconciledFields);
        lastPersistedFieldsKeyRef.current = persistedKey;
        prevFieldsKeyRef.current = persistedKey;
        lastPersistedIndicesKeyRef.current = inFlightIndicesKeyRef.current;
        fieldsRetryCountRef.current = 0;
        onPersistSuccessRef.current?.();
      } catch (err) {
        if (!mountedRef.current) return;
        if (isPdfVersionConflict(err)) return;
        // Контролируемый retry: повтор читает свежий стейт из refs в момент выполнения
        const retryDelay = Math.min(800 * Math.pow(2, fieldsRetryCountRef.current), 10000);
        fieldsRetryCountRef.current += 1;
        if (fieldsRetryTimeoutRef.current) window.clearTimeout(fieldsRetryTimeoutRef.current);
        fieldsRetryTimeoutRef.current = window.setTimeout(() => {
          fieldsRetryTimeoutRef.current = null;
          if (mountedRef.current) {
            triggerFieldsSaveRef.current();
          }
        }, retryDelay);
        return;
      } finally {
        // Сначала сброс флага — только после этого допустим повторный запуск
        fieldsSaveInFlightRef.current = false;
      }
      // Пост-проверка после сброса флага: состояние могло измениться во время запроса
      if (!mountedRef.current) return;
      const freshFieldsKey = serializeFieldsForKey(fieldsRef.current);
      const freshIndicesKey = JSON.stringify(sourcePageIndicesRef.current);
      if (freshFieldsKey !== lastPersistedFieldsKeyRef.current || freshIndicesKey !== lastPersistedIndicesKeyRef.current) {
        triggerFieldsSaveRef.current();
      }
    })();
  }, [persistFields, serializeFieldsForKey]);

  // Ref с последней версией триггера. Обновляется до эффекта дебаунса ниже,
  // поэтому и retry, и пост-проверка вызывают актуальный колбэк.
  useEffect(() => {
    triggerFieldsSaveRef.current = triggerFieldsSave;
  }, [triggerFieldsSave]);

  useEffect(() => {
    const fieldsKey = serializeFieldsForKey(state.fields);
    const indicesKey = JSON.stringify(state.sourcePageIndices);
    // Avoid initial save
    if (prevFieldsKeyRef.current === '' && prevIndicesKeyRef.current === '') {
      prevFieldsKeyRef.current = fieldsKey;
      prevIndicesKeyRef.current = indicesKey;
      lastPersistedFieldsKeyRef.current = fieldsKey;
      lastPersistedIndicesKeyRef.current = indicesKey;
      return;
    }
    if (fieldsKey === prevFieldsKeyRef.current && indicesKey === prevIndicesKeyRef.current) return;
    prevFieldsKeyRef.current = fieldsKey;
    prevIndicesKeyRef.current = indicesKey;
    if (saveTimeoutRef.current) window.clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = window.setTimeout(() => {
      saveTimeoutRef.current = null;
      if (mountedRef.current) {
        triggerFieldsSave();
      }
    }, 800);
    // Cleanup сбрасывает ТОЛЬКО debounce-таймер — retry-таймер живёт отдельно
    // и очищается при размонтировании, иначе повторные попытки терялись бы при ререндерах.
    return () => {
      if (saveTimeoutRef.current) window.clearTimeout(saveTimeoutRef.current);
    };
  }, [state.fields, state.sourcePageIndices, triggerFieldsSave, serializeFieldsForKey]);

  // Persist annotations (reuses same debounce window, separate API call)
  const prevAnnotationsKeyRef = useRef<string>('');
  const lastPersistedAnnotationsKeyRef = useRef<string>('');
  const annotationsSaveInFlightRef = useRef(false);
  const inFlightAnnotationsKeyRef = useRef<string>('');
  const annotationsRetryCountRef = useRef(0);

  // См. triggerFieldsSaveRef: retry перезапускает сохранение через ref
  // с последней версией колбэка, без рекурсии внутри useCallback.
  const triggerAnnotationsSaveRef = useRef<() => void>(() => {});

  const persistAnnotations = useCallback(async (anns: import('../model/annotationTypes').PdfAnnotation[]): Promise<Record<string, string>> =>
    enqueuePersist(async () => {
      try {
        const dtos = annotationsToDtos(anns, knownServerAnnotationIdsRef.current);
        const { annotations: savedAnnotations, version } = await pdfExerciseDocumentApi.replaceAnnotations(
          exerciseId, pdfDocument.id, dtos, documentVersionRef.current,
        );
        if (version != null) documentVersionRef.current = version;
        const annotationIdMap = buildIdReconciliationMap(dtos, savedAnnotations);
        knownServerAnnotationIdsRef.current = serverIdSetFromResponse(savedAnnotations);
        if (Object.keys(annotationIdMap).length > 0) {
          annotationsRef.current = remapAnnotationIdsInPlace(annotationsRef.current, annotationIdMap);
          dispatch({ type: 'RECONCILE_IDS', annotationIdMap });
        }
        queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.list(exerciseId) });
        queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.detail(exerciseId, pdfDocument.id) });
        setAnnotationsSaveError(null);
        return annotationIdMap;
      } catch (err) {
        setAnnotationsSaveError(getPdfSaveErrorMessage(err, 'Ошибка сохранения аннотаций'));
        throw err;
      }
    }), [enqueuePersist, exerciseId, pdfDocument.id, queryClient]);

  // Ключ — только persisted-свойства из annotationToDto. createdAt клиентский
  // (Date.now() при маппинге) и на бэкенд не уходит — из ключа исключён,
  // иначе каждая перезагрузка давала бы ложное изменение.
  const serializeAnnotationsForKey = useCallback((annotations: import('../model/annotationTypes').PdfAnnotation[]) => {
    return JSON.stringify(
      annotations.map((a) => ({
        id: a.id,
        pageIndex: a.pageIndex,
        type: a.type,
        color: a.color,
        opacity: a.opacity,
        width: a.width ?? null,
        points: a.points ?? null,
        rects: a.rects ?? null,
        text: a.text ?? null,
        fontSize: a.fontSize ?? null,
        sortOrder: a.sortOrder,
      }))
    );
  }, []);

  const triggerAnnotationsSave = useCallback(() => {
    const anns = annotationsRef.current;
    const currentKey = serializeAnnotationsForKey(anns);
    // Если актуальное состояние уже соответствует последнему сохранённому — пропуск
    if (currentKey === lastPersistedAnnotationsKeyRef.current) {
      return;
    }
    if (annotationsSaveInFlightRef.current) {
      return;
    }
    annotationsSaveInFlightRef.current = true;
    inFlightAnnotationsKeyRef.current = currentKey;
    void (async () => {
      try {
        const annotationIdMap = await persistAnnotations(anns);
        if (!mountedRef.current) return;
        const reconciledAnns = remapAnnotationIdsInPlace(anns, annotationIdMap);
        const persistedKey = serializeAnnotationsForKey(reconciledAnns);
        lastPersistedAnnotationsKeyRef.current = persistedKey;
        prevAnnotationsKeyRef.current = persistedKey;
        annotationsRetryCountRef.current = 0;
        // onPersistSuccess — контракт только сохранения полей, аннотации его не вызывают.
      } catch (err) {
        if (!mountedRef.current) return;
        if (isPdfVersionConflict(err)) return;
        const retryDelay = Math.min(800 * Math.pow(2, annotationsRetryCountRef.current), 10000);
        annotationsRetryCountRef.current += 1;
        if (annotationsRetryTimeoutRef.current) window.clearTimeout(annotationsRetryTimeoutRef.current);
        annotationsRetryTimeoutRef.current = window.setTimeout(() => {
          annotationsRetryTimeoutRef.current = null;
          if (mountedRef.current) {
            triggerAnnotationsSaveRef.current();
          }
        }, retryDelay);
        return;
      } finally {
        // Сначала сброс флага — только после этого допустим повторный запуск
        annotationsSaveInFlightRef.current = false;
      }
      if (!mountedRef.current) return;
      const freshKey = serializeAnnotationsForKey(annotationsRef.current);
      if (freshKey !== lastPersistedAnnotationsKeyRef.current) {
        triggerAnnotationsSaveRef.current();
      }
    })();
  }, [persistAnnotations, serializeAnnotationsForKey]);

  // Ref с последней версией триггера (см. triggerFieldsSaveRef).
  useEffect(() => {
    triggerAnnotationsSaveRef.current = triggerAnnotationsSave;
  }, [triggerAnnotationsSave]);

  useEffect(() => {
    const key = serializeAnnotationsForKey(state.annotations);
    if (prevAnnotationsKeyRef.current === '') {
      prevAnnotationsKeyRef.current = key;
      lastPersistedAnnotationsKeyRef.current = key;
      return;
    }
    if (key === prevAnnotationsKeyRef.current) return;
    prevAnnotationsKeyRef.current = key;
    if (annotationSaveTimeoutRef.current) window.clearTimeout(annotationSaveTimeoutRef.current);
    annotationSaveTimeoutRef.current = window.setTimeout(() => {
      annotationSaveTimeoutRef.current = null;
      if (mountedRef.current) {
        triggerAnnotationsSave();
      }
    }, 800);
    // Cleanup сбрасывает ТОЛЬКО debounce-таймер — retry живёт отдельно до размонтирования.
    return () => {
      if (annotationSaveTimeoutRef.current) window.clearTimeout(annotationSaveTimeoutRef.current);
    };
  }, [state.annotations, triggerAnnotationsSave, serializeAnnotationsForKey]);

  // Also persist value changes without debounce? Handled via same debounced persist; fill mode values also go through UPDATE_FIELD_VALUE

  usePdfHistory({
    dispatch,
    canUndo: state.undoStack.length > 0,
    canRedo: state.redoStack.length > 0,
  });

  const handleFillValueChange = useCallback(
    (fieldId: string, value: string | boolean) => {
      fill.setFieldValue(fieldId, value as unknown as import('../model/fillTypes').FieldValue);
      dispatch({ type: 'UPDATE_FIELD_VALUE', fieldId, value });
    },
    [fill],
  );

  const handleFullscreenAttachAudio = useCallback(
    (result: { assetStorageKey: string; title: string | null; assetUuid: string }): void => {
      onAttachAudio?.({
        audioAssetId: result.assetUuid || result.assetStorageKey || undefined,
        audioTitle: result.title ?? undefined,
      });
      setAudioPickerOpen(false);
    },
    [onAttachAudio],
  );

  const handleModeChange = useCallback((mode: EditorMode) => {
    dispatch({ type: 'SET_MODE', mode });
    dismissApplyNotice();
    if (mode === 'FILL') clearDetectMessage();
  }, [dismissApplyNotice, clearDetectMessage]);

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
    // FILL author resize uses UPDATE_FIELD_RECT; other modes keep RESIZE_FIELD.
    dispatch({ type: state.mode === 'FILL' ? 'UPDATE_FIELD_RECT' : 'RESIZE_FIELD', fieldId, rect });
  }, [state.mode]);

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
  // The tool stays armed like PENCIL/BRUSH; disarm happens on explicit tool
  // switch, last-draft Escape, or mode change, so repeated Тт clicks work.
  const [textBoxRequest, setTextBoxRequest] = useState<TextBoxPlacementRequest | null>(null);
  const [fieldPlacementActive, setFieldPlacementActive] = useState(false);
  const pendingFillFocusRef = useRef<string | null>(null);

  // Selected TEXT_BOX mirrored from the annotation layer (per-page layers
  // report here): the toolbar shows its font size and edits apply to it.
  // Объявлено ДО обработчиков аннотаций — handleAnnotationDelete сбрасывает
  // выделение, а сеттер должен быть уже объявлен (react-hooks/immutability).
  const [selectedTextBoxId, setSelectedTextBoxId] = useState<string | null>(null);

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
    if (state.mode !== 'FILL') return;
    if (tool === 'TEXT_BOX') {
      const nextTool: AnnotationTool = state.annotationTool === 'TEXT_BOX' ? 'SELECT' : 'TEXT_BOX';
      setTextBoxRequest(null);
      setFieldPlacementActive(false);
      dispatch({ type: 'SET_ANNOTATION_TOOL', tool: nextTool });
      return;
    }
    if (tool !== 'SELECT') setTextBoxRequest(null);
    if (tool === 'SELECT') setFieldPlacementActive(false);
    dispatch({ type: 'SET_ANNOTATION_TOOL', tool });
  }, [state.annotationTool, state.mode]);

  const handleTextToolDisarm = useCallback(() => {
    if (state.annotationTool !== 'TEXT_BOX') return;
    setTextBoxRequest(null);
    dispatch({ type: 'SET_ANNOTATION_TOOL', tool: 'SELECT' });
  }, [state.annotationTool]);

  const focusFillField = useCallback((fieldId: string) => {
    fill.setActiveFieldId(fieldId);
    fill.focusField(fieldId);
    const input = document.querySelector<HTMLInputElement>(`input[data-field-id="${fieldId}"], [data-field-id="${fieldId}"] input`);
    if (input && document.activeElement !== input) input.focus();
  }, [fill.setActiveFieldId, fill.focusField]);

  useEffect(() => {
    const id = pendingFillFocusRef.current;
    if (!id || state.mode !== 'FILL') return;
    if (!state.fields.some((f) => f.id === id)) return;
    pendingFillFocusRef.current = null;
    focusFillField(id);
  }, [state.fields, state.mode, focusFillField]);

  const handleFieldPlacementToggle = useCallback(() => {
    if (state.mode !== 'FILL') return;
    if (fieldPlacementActive) {
      setFieldPlacementActive(false);
      return;
    }
    setFieldPlacementActive(true);
    setTextBoxRequest(null);
    if (state.annotationTool !== 'SELECT') {
      dispatch({ type: 'SET_ANNOTATION_TOOL', tool: 'SELECT' });
    }
  }, [fieldPlacementActive, state.annotationTool, state.mode]);

  useEffect(() => {
    if (!fieldPlacementActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFieldPlacementActive(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fieldPlacementActive]);

  // Authoring state is FILL-only: leaving FILL disarms placement and the
  // one-click text tool so FILL/VIEW stay fill/preview-only surfaces.
  useEffect(() => {
    if (state.mode === 'FILL') return;
    if (fieldPlacementActive) setFieldPlacementActive(false);
    if (textBoxRequest) setTextBoxRequest(null);
    if (state.annotationTool !== 'SELECT') {
      dispatch({ type: 'SET_ANNOTATION_TOOL', tool: 'SELECT' });
    }
  }, [state.mode, fieldPlacementActive, textBoxRequest, state.annotationTool]);

  // Escape disarms the armed 1-click text tool when no inline editor owns the key.
  useEffect(() => {
    if (state.annotationTool !== 'TEXT_BOX') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('input, textarea, select, [contenteditable="true"], [data-slate-editor]')) return;
      handleTextToolDisarm();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state.annotationTool, handleTextToolDisarm]);

  const handleFieldPlaceAtPoint = useCallback((pageIndex: number, point: PdfPoint) => {
    if (state.mode !== 'FILL' || !fieldPlacementActive) return;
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
  }, [fieldPlacementActive, state.pageDimensions, state.mode]);

  const handleMakeFieldFromText = useCallback(() => {
    if (state.mode !== 'FILL' || !selectedTextBox) return;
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
  }, [selectedTextBox, state.pageDimensions, state.mode]);

  const handleSuggestionFieldAccept = useCallback((fieldId: string) => {
    acceptField(fieldId);
    if (state.mode === 'FILL') {
      pendingFillFocusRef.current = fieldId;
      focusFillField(fieldId);
    }
  }, [acceptField, state.mode, focusFillField]);

  const handleAnnotationStyleChange = useCallback((tool: Extract<AnnotationTool, 'PENCIL' | 'BRUSH' | 'TEXT_BOX'>, style: Partial<AnnotationStyle>) => {
    dispatch({ type: 'SET_ANNOTATION_STYLE', tool, style });
  }, []);

  const handleEraserSizeChange = useCallback((radiusPx: number) => {
    dispatch({ type: 'SET_ERASER_SIZE', radiusPx });
  }, []);

  const handleTabNavigation = useCallback(
    (currentFieldId: string | null, shiftKey: boolean) => {
      const targetId = getNextTabTarget(state.fields, currentFieldId, shiftKey);
      if (targetId) {
        dispatch({ type: 'SELECT_FIELD', fieldId: targetId });
        requestAnimationFrame(() => {
          const el = globalThis.document.querySelector<HTMLElement>(`[data-field-id="${targetId}"] input`);
          el?.focus();
        });
      }
    },
    [state.fields],
  );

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

  const handleDetectFields = detect;

  const handleSaveFillable = useCallback(async () => {
    try {
      setExportError(null);
      const snapshot = {
        fields: structuredClone(state.fields),
        annotations: structuredClone(state.annotations),
        sourcePageIndices: state.sourcePageIndices,
      };
      const data = await serializePdf(await pdf.getData(), snapshot, 'FILLABLE');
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
      const data = await serializePdf(await pdf.getData(), snapshot, 'FLATTEN');
      createDownloadBlob(data, 'flattened-form.pdf');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Flatten failed';
      setExportError(msg);
    }
  }, [pdf, state.fields, state.annotations, state.sourcePageIndices]);

  const handleDeletePageRequest = useCallback((sourcePageIndex: number) => {
    // Структурный лок: удаление заблокировано на время слияния страниц.
    if (isAddingPages) return;
    setPendingDeletePageIndex(sourcePageIndex);
    setDeletePageConfirmOpen(true);
  }, [isAddingPages]);

  const handleDeletePageConfirm = useCallback(() => {
    // Структурный лок: подтверждение, вооружённое до старта мержа, не должно
    // применяться посреди слияния и быть молча перезаписанным stale-снимком ADD_PAGES.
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

  const handleAddPagesTrigger = useCallback(() => {
    if (isAddingPages || addPagesDialogOpen) return;
    addPagesInputRef.current?.click();
  }, [isAddingPages, addPagesDialogOpen]);

  const handleAddPagesFileSelected = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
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
        setPendingAddPagesBytes(selectedBytes);
        setAddPagesDialogOpen(true);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Не удалось прочитать файл';
        setExportError(msg);
      }
    },
    [isAddingPages],
  );

  const handleAddPagesDialogClose = useCallback(() => {
    if (isAddingPages) return;
    setAddPagesDialogOpen(false);
    setPendingAddPagesBytes(null);
  }, [isAddingPages]);

  const handleAddPagesDialogConfirm = useCallback(
    async (selectedIndices: number[]) => {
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
        // Физическое число страниц стабильно на время мержа (байты меняются
        // только через updateDocumentFile ниже), поэтому остаётся пред-await снимком.
        const oldOriginalCount = pdf.numPages;
        const { mergedBytes, addedPageCount, mergedPageCount } = await mergePdfBuffersSelected(
          currentBytes as unknown as Uint8Array,
          selectedBytes,
          selectedIndices,
        );
        // Актуальный логический маппинг ПОСЛЕ асинхронной части (не замыкание
        // до await): вкупе с локом isAddingPages это defense-in-depth — даже если
        // удаление проскочит посреди мержа, оно сохранится, а не воскреснет.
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
        const mergedArrayBuffer = mergedBytes.buffer.slice(mergedBytes.byteOffset, mergedBytes.byteOffset + mergedBytes.byteLength) as ArrayBuffer;
        // Upload merged file to backend (with extracted page geometry of merged PDF)
        let mergedGeometry: PdfPageGeometry[] | null = null;
        try {
          mergedGeometry = await extractPdfPageGeometryFromBytes(mergedArrayBuffer);
        } catch {
          mergedGeometry = null;
        }
        const file = new File([mergedArrayBuffer], pdfDocument.id + '.pdf', { type: 'application/pdf' });
        const updatedDoc = await pdfExerciseDocumentApi.updateDocumentFile(
          exerciseId,
          pdfDocument.id,
          file,
          mergedPageCount,
          newSourceIndices,
          undefined,
          mergedGeometry,
        );
        documentVersionRef.current = updatedDoc.version;
        pageGeometryRef.current = updatedDoc.pageGeometry ?? mergedGeometry;
        dispatch({ type: 'ADD_PAGES', sourcePageIndices: newSourceIndices, totalPages: newTotalPages });
        // Целевой индекс — динамически от финального маппинга (первая добавленная
        // страница), чтобы параллельное структурное изменение не сдвигало переход.
        const targetIndex = Math.max(0, newTotalPages - addedPageCount);
        dispatch({ type: 'SET_CURRENT_PAGE', pageIndex: targetIndex });
        setAddPagesSuccess(`Добавлено страниц: ${addedPageCount} (всего ${newTotalPages})`);
        setAddPagesDialogOpen(false);
        setPendingAddPagesBytes(null);
        queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.list(exerciseId) });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Не удалось добавить страницы';
        setExportError(msg);
      } finally {
        setIsAddingPages(false);
      }
    },
    [pdf, pendingAddPagesBytes, exerciseId, pdfDocument.id, queryClient],
  );

  const handlePreview = useCallback(async () => {
    const generation = ++previewGenerationRef.current;
    if (!mountedRef.current) return;
    setPreviewOpen(true);
    setIsPreviewGenerating(true);
    setPreviewError(null);
    // Синхронное владение URL: отзыв и обнуление ref — сразу, без отдельного эффекта.
    const prevOwned = previewUrlRef.current;
    if (prevOwned) {
      URL.revokeObjectURL(prevOwned);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);
    try {
      const snapshot = {
        fields: structuredClone(state.fields),
        annotations: structuredClone(state.annotations),
        sourcePageIndices: state.sourcePageIndices,
      };
      const data = await serializePdf(await pdf.getData(), snapshot, 'FLATTEN');
      if (!mountedRef.current || generation !== previewGenerationRef.current) return;
      const blob = new Blob([data as BlobPart], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      if (!mountedRef.current || generation !== previewGenerationRef.current) {
        URL.revokeObjectURL(url);
        return;
      }
      previewUrlRef.current = url;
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
    // Инвалидировать незавершённую генерацию, затем освободить актуальный URL из ref
    previewGenerationRef.current += 1;
    setPreviewOpen(false);
    const url = previewUrlRef.current;
    if (url) {
      URL.revokeObjectURL(url);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);
    setPreviewError(null);
  }, []);

  const handlePreviewDownload = useCallback(() => {
    if (!previewUrl) return;
    const a = globalThis.document.createElement('a');
    a.href = previewUrl;
    a.download = 'preview.pdf';
    a.click();
  }, [previewUrl]);

  const selectedField = useMemo(() => state.fields.find((f) => f.id === state.selectedFieldId) ?? null, [state.fields, state.selectedFieldId]);

  // Scoped PDF shell theme (Phase 1 provider, Phase 2 builder, same contract
  // as PdfEditorCore): always-mounted provider (no remount on switch),
  // `system` passes the live app theme through, forced modes reuse the base
  // theme with the live user accent and ruRU re-applied. Canvas untouched.
  const appTheme = useTheme();
  const pdfTheme = usePdfTheme();
  // Page night mode (Phase 3): independent boolean, canvas-only presentation.
  const pdfNight = usePdfNightMode();
  const scopedPdfTheme = useMemo(
    () => buildPdfShellTheme(pdfTheme.preference, pdfTheme.effective, appTheme),
    [pdfTheme.preference, pdfTheme.effective, appTheme],
  );

  const effectiveSourcePageIndices = state.sourcePageIndices ?? Array.from({ length: pdf.numPages }, (_, i) => i);
  const effectivePageCount = effectiveSourcePageIndices.length;

  return (
    <MuiThemeProvider theme={scopedPdfTheme}>
    <Box data-pdf-theme={pdfTheme.effective} sx={{ display: 'flex', flexDirection: 'column', height: '100vh', bgcolor: 'background.default', overflow: 'hidden' }}>
      {/* Fullscreen header — minimal: only × on right */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 2,
          py: 1.25,
          borderBottom: '1px solid',
          borderColor: 'divider',
          bgcolor: 'background.paper',
          flexShrink: 0,
        }}
      >
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          Интерактивный PDF
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'none', sm: 'block' } }}>
          {effectivePageCount} стр. · {state.fields.length} полей
        </Typography>
        <IconButton size="small" onClick={onClose} aria-label="Закрыть">
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>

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
        isDetecting={state.mode === 'FILL' ? isDetecting : undefined}
        onDetectFields={state.mode === 'FILL' ? handleDetectFields : undefined}
        sourcePageIndices={state.sourcePageIndices}
        onDeletePage={isAddingPages ? undefined : handleDeletePageRequest}
        onAddPages={handleAddPagesTrigger}
        isAddingPages={isAddingPages}
        onPreview={handlePreview}
        zoom={zoom}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onZoomReset={handleZoomReset}
        annotationTool={state.annotationTool}
        onAnnotationToolChange={state.mode === 'FILL' ? handleAnnotationToolChange : undefined}
        annotationStyles={state.annotationStyles}
        onAnnotationStyleChange={handleAnnotationStyleChange}
        eraserRadiusPx={state.eraserRadiusPx}
        onEraserSizeChange={handleEraserSizeChange}
        textBoxFontSize={effectiveTextBoxFontSize}
        onTextBoxFontSizeChange={handleTextBoxFontSizeChange}
        textBoxColor={effectiveTextBoxColor}
        onTextBoxColorChange={handleTextBoxColorChange}
        onFieldPlacementToggle={state.mode === 'FILL' ? handleFieldPlacementToggle : undefined}
        fieldPlacementActive={state.mode === 'FILL' && fieldPlacementActive}
        showTextTool={state.mode === 'FILL'}
        canMakeFieldFromText={state.mode === 'FILL' && selectedTextBox != null}
        onMakeFieldFromText={state.mode === 'FILL' ? handleMakeFieldFromText : undefined}
        hasSelectedTextBox={state.mode === 'FILL' && selectedTextBox != null}
        pdfThemePreference={pdfTheme.preference}
        onPdfThemePreferenceChange={pdfTheme.setPreference}
        pdfNightMode={pdfNight.enabled}
        onPdfNightModeChange={pdfNight.setEnabled}
      />
      <input ref={addPagesInputRef} type="file" accept="application/pdf,.pdf" style={{ display: 'none' }} onChange={handleAddPagesFileSelected} />
      {(exportError || saveError) && (
        <Alert severity={saveError ? 'warning' : 'error'} sx={{ mx: 2, mt: 1 }}>
          {saveError ?? exportError}
        </Alert>
      )}
      {state.mode === 'FILL' && detectMessage && (
        <Alert
          severity="info"
          data-testid="pdf-detect-message"
          onClose={clearDetectMessage}
          sx={{ mx: 2, mt: 1 }}
        >
          {detectMessage}
        </Alert>
      )}
      {state.mode === 'FILL'
        && state.fields.length === 0
        && !hasSuggestions
        && !detectMessage
        && !isDetecting && (
        <Alert severity="info" data-testid="pdf-detect-cta" sx={{ mx: 2, mt: 1 }}>
          В документе нет готовых полей. Нажмите «Найти поля», чтобы обнаружить линии, ячейки таблиц, скобки и точки вставки.
        </Alert>
      )}
      {state.mode === 'FILL' && applyNotice && (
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
      {state.mode === 'FILL' && hasSuggestions && (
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

      {/* Main 3-col layout */}
      {/* Exercise audio transplant target: the owning card's single panel
          instance is moved here while fullscreen is open (no second mount,
          playback and position preserved). Presentation-only — no runtime,
          no data fetching; empty when the exercise has no audio. */}
      <Box
        {...{ [EXERCISE_AUDIO_FULLSCREEN_TARGET_ATTR]: '' }}
        data-testid="exercise-audio-fullscreen-target"
        sx={{ px: 2, pt: 1, bgcolor: 'background.paper', '&:empty': { display: 'none' } }}
      />
      <Box sx={{ flex: 1, display: 'flex', overflow: 'hidden', minHeight: 0 }}>
        {/* Left pages sidebar */}
        <Paper
          variant="outlined"
          sx={{
            width: 160,
            flexShrink: 0,
            display: { xs: 'none', md: 'flex' },
            flexDirection: 'column',
            borderRadius: 0,
            borderLeft: 0,
            borderTop: 0,
            borderBottom: 0,
            overflow: 'hidden',
            bgcolor: 'background.paper',
          }}
        >
          <Box sx={{ px: 1.5, py: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Typography variant="caption" sx={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5, color: 'text.secondary' }}>
              Страницы
            </Typography>
          </Box>
          <Box sx={{ flex: 1, overflowY: 'auto', p: 1, display: 'flex', flexDirection: 'column', gap: 1 }}>
            {effectiveSourcePageIndices.map((srcIdx, relIdx) => {
              const isActive = relIdx === state.currentPageIndex;
              return (
                <Box
                  key={srcIdx}
                  onClick={() => dispatch({ type: 'SET_CURRENT_PAGE', pageIndex: relIdx })}
                  sx={{
                    p: 1,
                    borderRadius: 1,
                    border: '1px solid',
                    borderColor: isActive ? 'primary.main' : 'divider',
                    bgcolor: isActive ? 'primary.50' : 'background.paper',
                    cursor: 'pointer',
                    '&:hover': { borderColor: 'primary.light', bgcolor: 'action.hover' },
                  }}
                >
                  <Typography variant="caption" sx={{ fontWeight: isActive ? 600 : 400, color: isActive ? 'primary.main' : 'text.secondary' }}>
                    Стр. {relIdx + 1}
                  </Typography>
                  <Typography variant="caption" display="block" color="text.disabled" sx={{ fontSize: '0.65rem' }}>
                    src {srcIdx + 1} · {state.fields.filter((f) => f.pageIndex === srcIdx).length} полей
                  </Typography>
                </Box>
              );
            })}
          </Box>
        </Paper>

        {/* Center PDF viewport */}
        <Box
          sx={{
            flex: 1,
            overflow: 'auto',
            bgcolor: '#eef1f5',
            display: 'flex',
            flexDirection: 'column',
            minWidth: 0,
            minHeight: 0,
          }}
        >
          {/* Закреплённая аудио-шапка над областью страниц. Прокрутка страниц
              ведётся внутри этого контейнера, шапка остаётся на месте и не
              перекрывает тулбар и навигацию по страницам. */}
          <StickyAudioHeader
            assetUuid={audioAssetId}
            title={audioTitle}
            readOnly={readOnly}
            onPick={() => setAudioPickerOpen(true)}
            onReplace={() => setAudioPickerOpen(true)}
            onUpload={() => setAudioPickerOpen(true)}
            onRemove={!readOnly ? () => onAttachAudio?.({}) : undefined}
            testId="sticky-audio-header-fullscreen"
          />
          <PdfViewer
            pdf={pdf}
            fields={state.fields}
            annotations={state.annotations}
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
            onTextToolDisarm={handleTextToolDisarm}
            fieldPlacementActive={state.mode === 'FILL' && fieldPlacementActive}
            onFieldPlaceAtPoint={state.mode === 'FILL' ? handleFieldPlaceAtPoint : undefined}
            authorInteractiveFields={state.mode === 'FILL'}
            nightMode={pdfNight.enabled}
            suggestedFields={state.mode === 'FILL' ? suggestedFields : []}
            suggestedLines={state.mode === 'FILL' ? suggestedLines : []}
            onSuggestionFieldAccept={handleSuggestionFieldAccept}
            onSuggestionFieldReject={rejectField}
            onSuggestionLineAccept={acceptLine}
          />
        </Box>

        {/* Right properties */}
        {state.mode === 'FILL' && selectedField && (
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

      {!readOnly && lessonId != null && (
        <LessonAudioPicker
          lessonId={lessonId}
          canEdit={!readOnly}
          open={audioPickerOpen}
          onClose={() => setAudioPickerOpen(false)}
          onAttach={handleFullscreenAttachAudio}
        />
      )}

      {(() => {
        const displayNumber =
          pendingDeletePageIndex != null
            ? state.sourcePageIndices != null
              ? state.sourcePageIndices.indexOf(pendingDeletePageIndex) + 1
              : pendingDeletePageIndex + 1
            : '';
        return (
          <ConfirmDialog
            open={deletePageConfirmOpen}
            title={displayNumber ? `Удалить страницу ${displayNumber}?` : 'Удалить страницу?'}
            message={
              displayNumber
                ? `Страница ${displayNumber} будет удалена из текущего задания. Исходный PDF-файл останется без изменений.`
                : 'Страница будет удалена из текущего задания. Исходный PDF-файл останется без изменений.'
            }
            confirmLabel="Удалить страницу"
            confirmColor="error"
            onConfirm={handleDeletePageConfirm}
            onCancel={handleDeletePageCancel}
          />
        );
      })()}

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
      <PdfPreviewDialog open={previewOpen} onClose={handlePreviewClose} previewUrl={previewUrl} isGenerating={isPreviewGenerating} error={previewError} onDownload={handlePreviewDownload} />
      <AddPagesDialog open={addPagesDialogOpen} onClose={handleAddPagesDialogClose} pdfBytes={pendingAddPagesBytes} onConfirm={handleAddPagesDialogConfirm} isMerging={isAddingPages} />
      <Snackbar
        open={!!addPagesSuccess}
        autoHideDuration={3000}
        onClose={() => setAddPagesSuccess(null)}
        message={addPagesSuccess ?? ''}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
      {saveError && (
        <Snackbar open={!!saveError} autoHideDuration={3000} onClose={clearSaveErrors} message={saveError} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} />
      )}
    </Box>
    </MuiThemeProvider>
  );
}