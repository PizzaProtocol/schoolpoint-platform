import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { detectFieldsWithMetaFromPdfBytes } from '../api/detectorClient';
import type {
  EditorAction,
  PdfExerciseField,
  PdfSuggestedLine,
} from '../model/types';
import {
  createFieldFromDetectedLine,
  filterMissedLineSuggestions,
  filterNewFieldSuggestions,
} from '../model/detectionSuggestions';

interface Params {
  pdf: PDFDocumentProxy;
  existingFields: PdfExerciseField[];
  dispatch: Dispatch<EditorAction>;
  onError?: (message: string | null) => void;
}

export interface PdfDetectionSuggestionsState {
  isDetecting: boolean;
  suggestedFields: PdfExerciseField[];
  suggestedLines: PdfSuggestedLine[];
  detectMessage: string | null;
  applyNotice: boolean;
  hasSuggestions: boolean;
  detect: () => Promise<void>;
  acceptField: (fieldId: string) => void;
  rejectField: (fieldId: string) => void;
  acceptAll: () => void;
  acceptPage: (pageIndex: number) => void;
  acceptLine: (lineId: string) => void;
  clearSuggestions: () => void;
  replaceNonAcroForm: () => void;
  dismissApplyNotice: () => void;
  clearDetectMessage: () => void;
}

/**
 * E5.1 — transient detection suggestions shared by PdfEditorCore and
 * InteractivePdfFullscreenEditor. Nothing here is persisted until the user
 * explicitly accepts one/a batch of suggestions; acceptance dispatches the
 * undoable MERGE_DETECTED_FIELDS action.
 */
export function usePdfDetectionSuggestions({
  pdf,
  existingFields,
  dispatch,
  onError,
}: Params): PdfDetectionSuggestionsState {
  const [isDetecting, setIsDetecting] = useState(false);
  const [suggestedFields, setSuggestedFields] = useState<PdfExerciseField[]>([]);
  const [suggestedLines, setSuggestedLines] = useState<PdfSuggestedLine[]>([]);
  const [detectMessage, setDetectMessage] = useState<string | null>(null);
  const [applyNotice, setApplyNotice] = useState(false);

  const existingFieldsRef = useRef(existingFields);
  useEffect(() => {
    existingFieldsRef.current = existingFields;
  }, [existingFields]);
  const suggestedFieldsRef = useRef(suggestedFields);
  useEffect(() => {
    suggestedFieldsRef.current = suggestedFields;
  }, [suggestedFields]);
  const suggestedLinesRef = useRef(suggestedLines);
  useEffect(() => {
    suggestedLinesRef.current = suggestedLines;
  }, [suggestedLines]);

  const isDetectingRef = useRef(false);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  const detect = useCallback(async () => {
    if (isDetectingRef.current) return;
    isDetectingRef.current = true;
    setIsDetecting(true);
    setDetectMessage(null);
    try {
      onErrorRef.current?.(null);
      const pdfBytes = await pdf.getData();
      const result = await detectFieldsWithMetaFromPdfBytes(pdfBytes);
      const existing = existingFieldsRef.current;
      const freshFields = filterNewFieldSuggestions(result.fields ?? [], existing);
      const freshLines = filterMissedLineSuggestions(result.lines, existing, freshFields);
      if (freshFields.length === 0 && freshLines.length === 0) {
        setSuggestedFields([]);
        setSuggestedLines([]);
        setApplyNotice(false);
        setDetectMessage('Поля не найдены. Можно создать поля вручную.');
        return;
      }
      setSuggestedFields(freshFields);
      setSuggestedLines(freshLines);
      setApplyNotice(false);
    } catch (err) {
      setSuggestedFields([]);
      setSuggestedLines([]);
      setApplyNotice(false);
      onErrorRef.current?.(err instanceof Error ? err.message : 'Detection failed');
    } finally {
      isDetectingRef.current = false;
      setIsDetecting(false);
    }
  }, [pdf]);

  const acceptField = useCallback((fieldId: string) => {
    const target = suggestedFieldsRef.current.find((f) => f.id === fieldId);
    if (!target) return;
    dispatch({ type: 'MERGE_DETECTED_FIELDS', fields: [target] });
    setSuggestedFields((prev) => prev.filter((f) => f.id !== fieldId));
    setSuggestedLines((lines) => filterMissedLineSuggestions(lines, [target]));
    setApplyNotice(true);
  }, [dispatch]);

  const rejectField = useCallback((fieldId: string) => {
    setSuggestedFields((prev) => prev.filter((f) => f.id !== fieldId));
  }, []);

  const acceptAll = useCallback(() => {
    const batch = suggestedFieldsRef.current;
    if (batch.length === 0) return;
    dispatch({ type: 'MERGE_DETECTED_FIELDS', fields: batch });
    setSuggestedFields([]);
    setSuggestedLines((lines) => filterMissedLineSuggestions(lines, batch));
    setApplyNotice(true);
  }, [dispatch]);

  const acceptPage = useCallback((pageIndex: number) => {
    const pageFields = suggestedFieldsRef.current.filter((f) => f.pageIndex === pageIndex);
    const lineFields = suggestedLinesRef.current
      .filter((line) => line.page === pageIndex)
      .map((line) => createFieldFromDetectedLine(line));
    const batch = [...pageFields, ...lineFields];
    if (batch.length === 0) return;
    dispatch({ type: 'MERGE_DETECTED_FIELDS', fields: batch });
    setSuggestedFields((prev) => prev.filter((f) => f.pageIndex !== pageIndex));
    setSuggestedLines((prev) => prev.filter((line) => line.page !== pageIndex));
    setApplyNotice(true);
  }, [dispatch]);

  const acceptLine = useCallback((lineId: string) => {
    const target = suggestedLinesRef.current.find((line) => line.id === lineId);
    if (!target) return;
    const field = createFieldFromDetectedLine(target);
    dispatch({ type: 'MERGE_DETECTED_FIELDS', fields: [field] });
    setSuggestedLines((prev) => prev.filter((line) => line.id !== lineId));
    setApplyNotice(true);
  }, [dispatch]);

  const clearSuggestions = useCallback(() => {
    setSuggestedFields([]);
    setSuggestedLines([]);
    setApplyNotice(false);
  }, []);

  const replaceNonAcroForm = useCallback(() => {
    const batch = suggestedFieldsRef.current;
    if (batch.length === 0) return;
    dispatch({ type: 'MERGE_DETECTED_FIELDS', fields: batch, replaceNonAcroForm: true });
    setSuggestedFields([]);
    setSuggestedLines((lines) => filterMissedLineSuggestions(lines, batch));
    setApplyNotice(true);
  }, [dispatch]);

  const dismissApplyNotice = useCallback(() => setApplyNotice(false), []);
  const clearDetectMessage = useCallback(() => setDetectMessage(null), []);

  return {
    isDetecting,
    suggestedFields,
    suggestedLines,
    detectMessage,
    applyNotice,
    hasSuggestions: suggestedFields.length > 0 || suggestedLines.length > 0,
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
  };
}
