import React, { useReducer, useCallback, useState, useMemo, useEffect, useRef } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { EditorMode, EditorState, PdfExerciseField } from '../model/types';
import type { AnnotationStyle, AnnotationTool, PdfAnnotation } from '../model/annotationTypes';
import { INITIAL_STATE } from '../model/types';
import { editorReducer } from '../model/editorReducer';
import { usePdfHistory } from '../hooks/usePdfHistory';
import { usePdfFormFill } from '../hooks/usePdfFormFill';
import { detectFieldsFromPdfBytes } from '../api/detectorClient';
import { serializePdf, createDownloadBlob } from '../pdf/pdfSerializer';
import { mergePdfBuffersSelected } from '../pdf/pdfMerger';
import { getNextTabTarget } from '../model/tabNavigation';
import { dtoFieldTypeToFormType, formTypeToDtoFieldType } from '../model/pdfFieldDisplay';
import { normalizeTrueFalse } from '../model/trueFalse';
import { PdfToolbar } from './PdfToolbar';
import { PdfViewer } from './PdfViewer';
import type { TextBoxPlacementRequest } from './PdfTextAnnotationLayer';
import { withTextBoxFontSize, withTextBoxColor } from '../model/textBoxLogic';
import { PdfFieldProperties } from './PdfFieldProperties';
import { PdfPreviewDialog } from './PdfPreviewDialog';
import { AddPagesDialog } from './AddPagesDialog';
import { Box, Alert, Snackbar, Typography, IconButton, Paper } from '@mui/material';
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
import { DEFAULT_PDF_FIELD_FONT_SIZE_PT } from '../model/types';

interface InteractivePdfFullscreenEditorProps {
  pdf: PDFDocumentProxy;
  pdfDocument: PdfExerciseDocumentDto;
  exerciseId: number;
  onClose: () => void;
  /** Optional: called when fields persist, to sync parent preview */
  onPersistSuccess?: () => void;
}

function parseCorrectAnswersRaw(raw?: string | null): string[] | undefined {
  if (raw == null || raw.trim() === '') return undefined;
  const trimmed = raw.trim();
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch { /* fallback */ }
  }
  return [trimmed];
}
function serializeCorrectAnswersRaw(answers?: string[] | null): string | null {
  if (!answers || answers.length === 0) return null;
  return JSON.stringify(answers.filter((a) => a != null));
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
  const dtoWithStyle = dto as unknown as { fontSize?: number | null; textColor?: string | null; correctAnswers?: string | null; caseSensitive?: boolean | null; exactMatch?: boolean | null };
  return {
    id: dto.id,
    name: dto.name,
    type,
    pageIndex: dto.pageIndex,
    rect: { x: dto.x, y: dto.y, width: dto.width, height: dto.height },
    value,
    required: dto.required,
    readOnly: dto.readOnly,
    fontSize: (dtoWithStyle.fontSize as number | undefined) ?? 12,
    textColor: (dtoWithStyle.textColor as string | undefined) ?? '#000000',
    correctAnswers: parseCorrectAnswersRaw(dtoWithStyle.correctAnswers ?? null),
    caseSensitive: dtoWithStyle.caseSensitive ?? false,
    exactMatch: dtoWithStyle.exactMatch ?? false,
  };
}

function mapDtoToAnnotation(dto: NonNullable<PdfExerciseDocumentDto['annotations']>[number]): import('../model/annotationTypes').PdfAnnotation {
  const points = dto.points ? (JSON.parse(dto.points as unknown as string) as import('../model/annotationTypes').PdfAnnotation['points']) : undefined;
  const rects = dto.rects ? (JSON.parse(dto.rects as unknown as string) as import('../model/annotationTypes').PdfAnnotation['rects']) : undefined;
  return {
    id: dto.id,
    pageIndex: dto.pageIndex,
    type: dto.type as import('../model/annotationTypes').PdfAnnotation['type'],
    color: dto.color,
    opacity: dto.opacity,
    width: (dto as unknown as { width?: number | null }).width ?? undefined,
    points: points as import('../model/annotationTypes').PdfAnnotation['points'],
    rects: rects as import('../model/annotationTypes').PdfAnnotation['rects'],
    text: dto.textContent ?? undefined,
    fontSize: dto.fontSize ?? undefined,
    sortOrder: dto.sortOrder,
    createdAt: Date.now(),
  };
}
function annotationToDto(a: import('../model/annotationTypes').PdfAnnotation, sortOrder: number): import('../../content-studio/exercises/api/pdfExerciseDocument.api').PdfExerciseAnnotationDto {
  return {
    id: a.id,
    pageIndex: a.pageIndex,
    sortOrder,
    type: a.type,
    color: a.color,
    opacity: a.opacity,
    width: a.width ?? null,
    points: a.points ? JSON.stringify(a.points) : null,
    rects: a.rects ? JSON.stringify(a.rects) : null,
    textContent: a.text ?? null,
    fontSize: a.fontSize ?? null,
  };
}

export function InteractivePdfFullscreenEditor({
  pdf,
  pdfDocument,
  exerciseId,
  onClose,
  onPersistSuccess,
}: InteractivePdfFullscreenEditorProps): React.JSX.Element {
  const initialFields = useMemo(() => (pdfDocument.fields ?? []).map(mapDtoToField), [pdfDocument.fields]);
  const initialAnnotations = useMemo(() => ((pdfDocument as unknown as { annotations?: NonNullable<PdfExerciseDocumentDto['annotations']> }).annotations ?? []).map(mapDtoToAnnotation), [pdfDocument]);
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
  const [isDetecting, setIsDetecting] = useState(false);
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

  // Последний фактически сохранённый снимок sourcePageIndices (не пропсы —
  // пропсы не обновляются после updateSourcePageIndices и давали бы повторные запросы).
  const lastSavedSourcePageIndicesRef = useRef<number[] | null>(
    initialSourcePageIndices ? [...initialSourcePageIndices] : null,
  );

  // Persist fields on change (debounced) — reuse existing replaceFields API
  const persistFields = useCallback(
    async (fields: PdfExerciseField[], sourcePageIndices: number[] | null) => {
      try {
        const fieldDtos = fields.map((f, idx) => ({
          id: f.id,
          pageIndex: f.pageIndex,
          sortOrder: idx,
          x: f.rect.x,
          y: f.rect.y,
          width: f.rect.width,
          height: f.rect.height,
          fieldType: formTypeToDtoFieldType(f.type),
          name: f.name,
          required: f.required,
          readOnly: f.readOnly,
          value: f.value == null || f.value === '' ? null : String(f.value),
          fontSize: f.fontSize ?? DEFAULT_PDF_FIELD_FONT_SIZE_PT,
          textColor: f.textColor ?? '#000000',
          correctAnswers: serializeCorrectAnswersRaw(f.correctAnswers),
          caseSensitive: !!f.caseSensitive,
          exactMatch: !!f.exactMatch,
        }));
        await pdfExerciseDocumentApi.replaceFields(exerciseId, pdfDocument.id, fieldDtos);
        if (sourcePageIndices !== null) {
          if (JSON.stringify(lastSavedSourcePageIndicesRef.current) !== JSON.stringify(sourcePageIndices)) {
            await pdfExerciseDocumentApi.updateSourcePageIndices(exerciseId, pdfDocument.id, sourcePageIndices);
            lastSavedSourcePageIndicesRef.current = [...sourcePageIndices];
          }
        }
        queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.list(exerciseId) });
        queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.detail(exerciseId, pdfDocument.id) });
        setFieldsSaveError(null);
      } catch (err) {
        setFieldsSaveError(err instanceof Error ? err.message : 'Ошибка сохранения полей');
        throw err;
      }
    },
    [exerciseId, pdfDocument.id, queryClient],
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
        await persistFields(fields, indices);
        if (!mountedRef.current) return;
        lastPersistedFieldsKeyRef.current = inFlightFieldsKeyRef.current;
        lastPersistedIndicesKeyRef.current = inFlightIndicesKeyRef.current;
        fieldsRetryCountRef.current = 0;
        onPersistSuccessRef.current?.();
      } catch {
        if (!mountedRef.current) return;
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

  const persistAnnotations = useCallback(async (anns: import('../model/annotationTypes').PdfAnnotation[]) => {
    try {
      const dtos = anns.map((a, idx) => annotationToDto(a, idx));
      await pdfExerciseDocumentApi.replaceAnnotations(exerciseId, pdfDocument.id, dtos);
      queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.list(exerciseId) });
      queryClient.invalidateQueries({ queryKey: pdfDocumentKeys.detail(exerciseId, pdfDocument.id) });
      setAnnotationsSaveError(null);
    } catch (err) {
      setAnnotationsSaveError(err instanceof Error ? err.message : 'Ошибка сохранения аннотаций');
      throw err;
    }
  }, [exerciseId, pdfDocument.id, queryClient]);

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
        await persistAnnotations(anns);
        if (!mountedRef.current) return;
        lastPersistedAnnotationsKeyRef.current = inFlightAnnotationsKeyRef.current;
        annotationsRetryCountRef.current = 0;
        // onPersistSuccess — контракт только сохранения полей, аннотации его не вызывают.
      } catch {
        if (!mountedRef.current) return;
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
  const textBoxNonceRef = useRef(0);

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
    if (tool === 'TEXT_BOX') {
      if (state.mode !== 'DESIGN') return;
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
  }, [state.mode, state.sourcePageIndices, state.totalPages, state.currentPageIndex]);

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

  const handlePageDimensionsChange = useCallback((pageIndex: number, width: number, height: number) => {
    dispatch({ type: 'SET_PAGE_DIMENSIONS', pageIndex, width, height });
  }, []);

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
      const data = await serializePdf(await pdf.getData(), snapshot, 'FILLABLE');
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
      const data = await serializePdf(await pdf.getData(), snapshot, 'FLATTEN');
      createDownloadBlob(data, 'flattened-form.pdf');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Flatten failed';
      setExportError(msg);
    }
  }, [pdf, state.fields, state.sourcePageIndices]);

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
        // Upload merged file to backend
        const file = new File([mergedArrayBuffer], pdfDocument.id + '.pdf', { type: 'application/pdf' });
        await pdfExerciseDocumentApi.updateDocumentFile(exerciseId, pdfDocument.id, file, mergedPageCount, newSourceIndices);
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
  }, [pdf, state.fields, state.sourcePageIndices]);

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
        isDetecting={isDetecting}
        onDetectFields={handleDetectFields}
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
        onAnnotationToolChange={handleAnnotationToolChange}
        annotationStyles={state.annotationStyles}
        onAnnotationStyleChange={handleAnnotationStyleChange}
        eraserRadiusPx={state.eraserRadiusPx}
        onEraserSizeChange={handleEraserSizeChange}
        textBoxFontSize={effectiveTextBoxFontSize}
        onTextBoxFontSizeChange={handleTextBoxFontSizeChange}
        textBoxColor={effectiveTextBoxColor}
        onTextBoxColorChange={handleTextBoxColorChange}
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
            nightMode={pdfNight.enabled}
          />
        </Box>

        {/* Right properties */}
        {state.mode === 'DESIGN' && selectedField && (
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