import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ApiError } from '../../../shared/api/errors/ApiError';
import { useOptionalNotifier } from '../../../app/providers/NotifierProvider';
import { lessonDocumentApi } from '../api/lessonDocumentApi';
import { lessonDocumentKeys } from '../api/lessonDocumentKeys';
import { lessonKeys } from '../../content-studio/lessons/hooks/lessonKeys';
import { invalidateLessonAggregateQueries } from '../../content-studio/lessons/hooks/lessonInvalidation';
import type { LessonStatus } from '../../content-studio/lessons/types/Lesson';

export type LessonLifecycleAction = 'publish' | 'unpublish' | 'archive' | 'restore';

export interface LessonPublishingResult {
  published: boolean;
  archived: boolean;
  reason: string; // business validation message (publish refused, 400/422)
  conflicting: boolean;
}

/**
 * Статус, подтверждённый ответом lifecycle-мутации.
 * <p>
 * Перекрывает значение из React Query cache на время между ответом мутации и
 * подтверждением сервера в кэше. {@code baseline} — серверный статус ДО мутации:
 * он позволяет отличить «устаревший ответ кэша» (= baseline) от «сервер ушёл в
 * другое состояние» и не дать устаревшему значению затереть подтверждённый
 * результат мутации.
 */
interface StatusOverride {
  lessonId: number;
  status: LessonStatus;
  baseline: LessonStatus | null;
}

/** Снимок lifecycle на момент запуска мутации. */
interface LifecycleCapture {
  topicId: number;
  lessonId: number;
  generation: number;
  /** Серверный статус до мутации — база для защиты от устаревшего ответа кэша. */
  baseline: LessonStatus | null;
}

/**
 * Publish / unpublish / archive / restore против lifecycle-API урока.
 * <p>
 * <b>Источник истины — серверный {@code lesson.status}</b> (lifecycle агрегата
 * урока: DRAFT / PUBLISHED / ARCHIVED; backend {@code LessonStatus}). Он приходит
 * из уже существующего запроса {@code useLesson} и не совпадает со статусом
 * документа ({@code lesson_document.status}) или версией документа
 * ({@code lesson_document.document_version}) — это разные сущности.
 * <p>
 * Локальное состояние мутаций — только оптимистичное отражение
 * <i>подтверждённого сервером</i> ответа: ответ lifecycle-эндпоинта содержит
 * {@code LessonResponse.status}, поэтому мутация применяет новый статус сразу,
 * а устаревший ответ кэша не может затереть его (см. {@link StatusOverride}).
 * <p>
 * Пока серверный статус неизвестен ({@code null}), урок <b>не</b> считается
 * черновиком: флаги {@code published}/{@code archived} не подтверждают
 * DRAFT-состояние, а {@code status} остаётся {@code null}.
 * <p>
 * Архивный урок становится read-only через флаг {@code archived}.
 * <p>
 * Lifecycle identity:
 *   Every mutation captures { lessonId, generation } at start and checks it
 *   in onSuccess/onError.  This prevents a stale callback (from 403 gen0)
 *   from corrupting the UI state of a new lifecycle (403 gen2).
 */
export function useLessonPublishing(
  topicId: number,
  lessonId: number,
  serverStatus?: LessonStatus | null,
) {
  const queryClient = useQueryClient();
  const notifier = useOptionalNotifier();
  const [override, setOverride] = useState<StatusOverride | null>(null);
  const [lastReason, setLastReason] = useState<string | null>(null);
  const lessonIdRef = useRef(lessonId);
  const topicIdRef = useRef(topicId);
  const lifecycleGenerationRef = useRef(0);

  /** Check whether a captured lifecycle still matches the current one. */
  const isCurrentLifecycle = useCallback(
    (captured: { topicId: number; lessonId: number; generation: number }) =>
      topicIdRef.current === captured.topicId &&
      lessonIdRef.current === captured.lessonId &&
      lifecycleGenerationRef.current === captured.generation,
    [],
  );

  /** Capture the current lifecycle identity at call time. */
  const captureLifecycle = useCallback(
    (): LifecycleCapture => ({
      topicId,
      lessonId,
      generation: lifecycleGenerationRef.current,
      baseline: serverStatus ?? null,
    }),
    [topicId, lessonId, serverStatus],
  );

  // Reset publishing state when navigating between lessons.
  useEffect(() => {
    const prev = lessonIdRef.current;
    lessonIdRef.current = lessonId;
    topicIdRef.current = topicId;
    if (prev !== lessonId) {
      lifecycleGenerationRef.current += 1;
      setOverride(null);
      setLastReason(null);
    }
  }, [lessonId, topicId]);

  // Override активен только для текущего урока: статус предыдущего урока
  // никогда не переносится в новый (и до сброса в effect — тоже).
  const overrideStatus = override != null && override.lessonId === lessonId ? override.status : null;
  const overrideBaseline = override != null && override.lessonId === lessonId ? override.baseline : null;

  // Синхронизация с серверным статусом.  Override снимается, когда сервер
  // подтвердил результат мутации (serverStatus === overrideStatus) либо когда
  // сервер ушёл в другое состояние (serverStatus !== overrideBaseline).
  // Устаревший ответ кэша (= baseline) подтверждённую мутацию не затирает.
  useEffect(() => {
    if (serverStatus == null || overrideStatus == null) return;
    const serverConfirmed = serverStatus === overrideStatus;
    const serverMovedOn = overrideBaseline != null && serverStatus !== overrideBaseline;
    if (serverConfirmed || serverMovedOn) {
      setOverride(null);
    }
  }, [serverStatus, overrideStatus, overrideBaseline]);

  /** Применить статус, подтверждённый ответом lifecycle-мутации. */
  const applyMutationStatus = useCallback(
    (next: LessonStatus | null | undefined, capture: LifecycleCapture | undefined): void => {
      if (next == null) return; // ответ без статуса — дождёмся значения из кэша
      setOverride({
        lessonId: capture?.lessonId ?? lessonId,
        status: next,
        baseline: capture?.baseline ?? null,
      });
    },
    [lessonId],
  );

  const publishMutation = useMutation({
    mutationFn: () => lessonDocumentApi.publish(topicId, lessonId),
    onMutate: () => captureLifecycle(),
    onSuccess: async (result, _vars, context) => {
      const captured = context as LifecycleCapture | undefined;
      if (captured && !isCurrentLifecycle(captured)) return;
      applyMutationStatus(result?.status, captured);
      setLastReason(null);
      for (const warning of result?.warnings ?? []) {
        notifier?.notify(warning.message, 'warning');
      }
      await queryClient.invalidateQueries({ queryKey: lessonKeys.detail(topicId, lessonId) });
      await queryClient.invalidateQueries({ queryKey: lessonDocumentKeys.document(topicId, lessonId) });
    },
    onError: (error: ApiError, _vars, context) => {
      const captured = context as LifecycleCapture | undefined;
      if (captured && !isCurrentLifecycle(captured)) return;
      setLastReason(error.message);
    },
  });

  const unpublishMutation = useMutation({
    mutationFn: () => lessonDocumentApi.unpublish(topicId, lessonId),
    onMutate: () => captureLifecycle(),
    onSuccess: async (result, _vars, context) => {
      const captured = context as LifecycleCapture | undefined;
      if (captured && !isCurrentLifecycle(captured)) return;
      applyMutationStatus(result?.status, captured);
      setLastReason(null);
      await queryClient.invalidateQueries({ queryKey: lessonKeys.detail(topicId, lessonId) });
      await queryClient.invalidateQueries({ queryKey: lessonDocumentKeys.document(topicId, lessonId) });
    },
    onError: (error: ApiError, _vars, context) => {
      const captured = context as LifecycleCapture | undefined;
      if (captured && !isCurrentLifecycle(captured)) return;
      setLastReason(error.message);
    },
  });

  const archiveMutation = useMutation({
    mutationFn: () => lessonDocumentApi.archive(topicId, lessonId),
    onMutate: () => captureLifecycle(),
    onSuccess: async (result, _vars, context) => {
      const captured = context as LifecycleCapture | undefined;
      if (captured && !isCurrentLifecycle(captured)) return;
      applyMutationStatus(result?.status, captured);
      setLastReason(null);
      await queryClient.invalidateQueries({ queryKey: lessonKeys.detail(topicId, lessonId) });
      await queryClient.invalidateQueries({ queryKey: lessonDocumentKeys.document(topicId, lessonId) });
      // ARCHIVED не учитывается в lessonsActualTotal / topic.lessonCount:
      // после архивации обновляем список уроков и агрегаты Dashboard/программ/тем.
      await queryClient.invalidateQueries({ queryKey: lessonKeys.list(topicId) });
      invalidateLessonAggregateQueries(queryClient);
    },
    onError: (error: ApiError, _vars, context) => {
      const captured = context as LifecycleCapture | undefined;
      if (captured && !isCurrentLifecycle(captured)) return;
      setLastReason(error.message);
    },
  });

  const restoreMutation = useMutation({
    mutationFn: () => lessonDocumentApi.restore(topicId, lessonId),
    onMutate: () => captureLifecycle(),
    onSuccess: async (result, _vars, context) => {
      const captured = context as LifecycleCapture | undefined;
      if (captured && !isCurrentLifecycle(captured)) return;
      applyMutationStatus(result?.status, captured);
      setLastReason(null);
      await queryClient.invalidateQueries({ queryKey: lessonKeys.detail(topicId, lessonId) });
      await queryClient.invalidateQueries({ queryKey: lessonDocumentKeys.document(topicId, lessonId) });
      // После восстановления урок снова учитывается в агрегатах.
      await queryClient.invalidateQueries({ queryKey: lessonKeys.list(topicId) });
      invalidateLessonAggregateQueries(queryClient);
    },
    onError: (error: ApiError, _vars, context) => {
      const captured = context as LifecycleCapture | undefined;
      if (captured && !isCurrentLifecycle(captured)) return;
      setLastReason(error.message);
    },
  });

  // Эффективный lifecycle-статус: серверный lesson.status — источник истины;
  // подтверждённый мутацией статус перекрывает кэш до подтверждения сервером.
  const status: LessonStatus | null = overrideStatus ?? serverStatus ?? null;

  return {
    /** Эффективный lifecycle-статус урока; null — серверный статус ещё неизвестен. */
    status,
    published: status === 'PUBLISHED',
    archived: status === 'ARCHIVED',
    lastReason,
    publish: publishMutation.mutateAsync,
    publishPending: publishMutation.isPending,
    unpublish: unpublishMutation.mutateAsync,
    unpublishPending: unpublishMutation.isPending,
    archive: archiveMutation.mutateAsync,
    archivePending: archiveMutation.isPending,
    restore: restoreMutation.mutateAsync,
    restorePending: restoreMutation.isPending,
  };
}
