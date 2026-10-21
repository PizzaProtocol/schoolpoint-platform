/**
 * useDocumentExport — hook for loading document data and generating
 * the ExportDocument model from editor state or backend API.
 *
 * Provides two approaches:
 * 1. Client-side mapping (existing): generateFromExercise / generateFromLesson
 * 2. Backend API (new): fetchExerciseFromApi / fetchLessonFromApi
 *
 * The backend API approach is preferred for production use as it
 * enforces server-side authorization and audience filtering.
 *
 * The export-path loaders (`fetchLessonForExport` / `fetchExerciseForExport`)
 * report a failure to the user: without that report the caller sees only
 * `null` and the export ends silently — no file and no explanation.
 */

import { useState, useCallback } from 'react';
import type { ExportDocument, ExportAudience } from '../types/ExportDocument';
import { mapExerciseToExportDocument } from '../mappers/exerciseMapper';
import { mapLessonToExportDocument } from '../mappers/lessonMapper';
import type { Exercise } from '../../content-studio/exercises/types/Exercise';
import type { QuestionResponse } from '../../content-studio/questions/types/Question';
import type { LessonBlock } from '../../lesson-editor/model/types';
import { documentExportApi } from '../api/documentExportApi';
import { useOptionalNotifier } from '@/app/providers/NotifierProvider';
import { reportAsyncFailure } from '@/shared/lib/browser/thirdPartyExtensionErrors';

interface UseDocumentExportOptions {
  kind: 'exercise' | 'lesson';
  audience: ExportAudience;
}

interface UseDocumentExportResult {
  document: ExportDocument | null;
  isGenerating: boolean;
  error: string | null;
  /** Client-side mapping: generate from exercise data (existing behavior) */
  generateFromExercise: (exercise: Exercise, questions: QuestionResponse[]) => void;
  /** Client-side mapping: generate from lesson blocks (existing behavior) */
  generateFromLesson: (title: string, blocks: LessonBlock[]) => Promise<void>;
  /** Backend API: fetch exercise export document with server-side audience filtering */
  fetchExerciseFromApi: (exerciseId: number, questionIds?: string[], targetAudience?: ExportAudience) => Promise<void>;
  /** Backend API: fetch lesson export document */
  fetchLessonFromApi: (lessonId: number, targetAudience?: ExportAudience, topicId?: number) => Promise<void>;
  /** Parameterized fetch: returns ExportDocument directly without updating preview state */
  fetchLessonForExport: (lessonId: number, audience: ExportAudience, topicId?: number) => Promise<ExportDocument | null>;
  /** Parameterized fetch: returns ExportDocument directly without updating preview state */
  fetchExerciseForExport: (exerciseId: number, audience: ExportAudience, questionIds?: string[]) => Promise<ExportDocument | null>;
}

/**
 * Данные документа для экспорта получить не удалось — действие можно повторить.
 *
 * Пользователю показывается только эта строка: причина (HTTP-статус, стек,
 * адрес эндпоинта) остаётся в консоли.
 */
const EXPORT_DOCUMENT_MESSAGE =
  'Не удалось создать PDF: не удалось получить данные документа. Попробуйте ещё раз позже';

export function useDocumentExport(
  options: UseDocumentExportOptions,
): UseDocumentExportResult {
  const { audience } = options;
  const [document, setDocument] = useState<ExportDocument | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Нотификатор опционален: хук используется и вне оболочки приложения
  // (изолированные тесты, предпросмотр) — там сообщение остаётся в `error`.
  const notifier = useOptionalNotifier();

  const generateFromExercise = useCallback(
    (exercise: Exercise, questions: QuestionResponse[]) => {
      setIsGenerating(true);
      setError(null);
      try {
        const doc = mapExerciseToExportDocument(exercise, questions, audience);
        setDocument(doc);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to generate document');
      } finally {
        setIsGenerating(false);
      }
    },
    [audience],
  );

  const generateFromLesson = useCallback(
    async (title: string, blocks: LessonBlock[]) => {
      setIsGenerating(true);
      setError(null);
      try {
        const doc = await mapLessonToExportDocument(title, blocks);
        setDocument(doc);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to generate document');
      } finally {
        setIsGenerating(false);
      }
    },
    [],
  );

  const fetchExerciseFromApi = useCallback(
    async (exerciseId: number, questionIds?: string[], targetAudience?: ExportAudience) => {
      const effectiveAudience = targetAudience ?? audience;
      setIsGenerating(true);
      setError(null);
      try {
        const doc = await documentExportApi.getExerciseExportDocument(exerciseId, effectiveAudience, questionIds);
        setDocument(doc);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch exercise document');
      } finally {
        setIsGenerating(false);
      }
    },
    [audience],
  );

  const fetchLessonFromApi = useCallback(
    async (lessonId: number, targetAudience?: ExportAudience, topicId?: number) => {
      const effectiveAudience = targetAudience ?? audience;
      setIsGenerating(true);
      setError(null);
      try {
        const doc = await documentExportApi.getLessonExportDocument(lessonId, effectiveAudience, topicId);
        setDocument(doc);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch lesson document');
      } finally {
        setIsGenerating(false);
      }
    },
    [audience],
  );

  const fetchLessonForExport = useCallback(
    async (lessonId: number, targetAudience: ExportAudience, topicId?: number): Promise<ExportDocument | null> => {
      setIsGenerating(true);
      setError(null);
      try {
        const doc = await documentExportApi.getLessonExportDocument(lessonId, targetAudience, topicId);
        return doc;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch lesson document');
        // Без этого отчёта экспорт закончился бы молча: вызывающий код видит
        // только `null` — ни файла, ни объяснения.
        reportAsyncFailure('Document export', err);
        notifier?.notifyError(EXPORT_DOCUMENT_MESSAGE);
        return null;
      } finally {
        setIsGenerating(false);
      }
    },
    [notifier],
  );

  const fetchExerciseForExport = useCallback(
    async (exerciseId: number, targetAudience: ExportAudience, questionIds?: string[]): Promise<ExportDocument | null> => {
      setIsGenerating(true);
      setError(null);
      try {
        const doc = await documentExportApi.getExerciseExportDocument(exerciseId, targetAudience, questionIds);
        return doc;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch exercise document');
        reportAsyncFailure('Document export', err);
        notifier?.notifyError(EXPORT_DOCUMENT_MESSAGE);
        return null;
      } finally {
        setIsGenerating(false);
      }
    },
    [notifier],
  );

  return {
    document,
    isGenerating,
    error,
    generateFromExercise,
    generateFromLesson,
    fetchExerciseFromApi,
    fetchLessonFromApi,
    fetchLessonForExport,
    fetchExerciseForExport,
  };
}
