import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ApiError } from '../../../shared/api/errors/ApiError';
import { lessonDocumentApi } from '../api/lessonDocumentApi';
import { lessonDocumentKeys } from '../api/lessonDocumentKeys';
import { lessonKeys } from '../../content-studio/lessons/hooks/lessonKeys';

export type LessonLifecycleAction = 'publish' | 'unpublish' | 'archive' | 'restore';

export interface LessonPublishingResult {
  published: boolean;
  archived: boolean;
  reason: string; // business validation message (publish refused, 400/422)
  conflicting: boolean;
}

/**
 * Publish / unpublish / archive / restore against the lesson lifecycle API.
 * The backend stays the source of truth: response bodies never carry
 * lesson.status, so the editor holds a session-level pipeline (published/
 * archived) that is corrected by backend rejections (observed dedicated).
 * Archived lessons become read-only via this flag.
 *
 * Lifecycle identity:
 *   Every mutation captures { lessonId, generation } at start and checks it
 *   in onSuccess/onError.  This prevents a stale callback (from 403 gen0)
 *   from corrupting the UI state of a new lifecycle (403 gen2).
 */
export function useLessonPublishing(topicId: number, lessonId: number) {
  const queryClient = useQueryClient();
  const [published, setPublished] = useState(false);
  const [archived, setArchived] = useState(false);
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
    () => ({ topicId, lessonId, generation: lifecycleGenerationRef.current }),
    [topicId, lessonId],
  );

  // Reset publishing state when navigating between lessons.
  useEffect(() => {
    const prev = lessonIdRef.current;
    lessonIdRef.current = lessonId;
    topicIdRef.current = topicId;
    if (prev !== lessonId) {
      lifecycleGenerationRef.current += 1;
      setPublished(false);
      setArchived(false);
      setLastReason(null);
    }
  }, [lessonId, topicId]);

  const publishMutation = useMutation({
    mutationFn: () => lessonDocumentApi.publish(topicId, lessonId),
    onMutate: () => captureLifecycle(),
    onSuccess: async (_result, _vars, context) => {
      const captured = context as { topicId: number; lessonId: number; generation: number } | undefined;
      if (captured && !isCurrentLifecycle(captured)) return;
      setPublished(true);
      setArchived(false);
      setLastReason(null);
      await queryClient.invalidateQueries({ queryKey: lessonKeys.detail(topicId, lessonId) });
      await queryClient.invalidateQueries({ queryKey: lessonDocumentKeys.document(topicId, lessonId) });
    },
    onError: (error: ApiError, _vars, context) => {
      const captured = context as { topicId: number; lessonId: number; generation: number } | undefined;
      if (captured && !isCurrentLifecycle(captured)) return;
      setLastReason(error.message);
    },
  });

  const unpublishMutation = useMutation({
    mutationFn: () => lessonDocumentApi.unpublish(topicId, lessonId),
    onMutate: () => captureLifecycle(),
    onSuccess: async (_result, _vars, context) => {
      const captured = context as { topicId: number; lessonId: number; generation: number } | undefined;
      if (captured && !isCurrentLifecycle(captured)) return;
      setPublished(false);
      setArchived(false);
      setLastReason(null);
      await queryClient.invalidateQueries({ queryKey: lessonKeys.detail(topicId, lessonId) });
      await queryClient.invalidateQueries({ queryKey: lessonDocumentKeys.document(topicId, lessonId) });
    },
    onError: (error: ApiError, _vars, context) => {
      const captured = context as { topicId: number; lessonId: number; generation: number } | undefined;
      if (captured && !isCurrentLifecycle(captured)) return;
      setLastReason(error.message);
    },
  });

  const archiveMutation = useMutation({
    mutationFn: () => lessonDocumentApi.archive(topicId, lessonId),
    onMutate: () => captureLifecycle(),
    onSuccess: async (_result, _vars, context) => {
      const captured = context as { topicId: number; lessonId: number; generation: number } | undefined;
      if (captured && !isCurrentLifecycle(captured)) return;
      setArchived(true);
      setLastReason(null);
      await queryClient.invalidateQueries({ queryKey: lessonKeys.detail(topicId, lessonId) });
      await queryClient.invalidateQueries({ queryKey: lessonDocumentKeys.document(topicId, lessonId) });
    },
    onError: (error: ApiError, _vars, context) => {
      const captured = context as { topicId: number; lessonId: number; generation: number } | undefined;
      if (captured && !isCurrentLifecycle(captured)) return;
      setLastReason(error.message);
    },
  });

  const restoreMutation = useMutation({
    mutationFn: () => lessonDocumentApi.restore(topicId, lessonId),
    onMutate: () => captureLifecycle(),
    onSuccess: async (_result, _vars, context) => {
      const captured = context as { topicId: number; lessonId: number; generation: number } | undefined;
      if (captured && !isCurrentLifecycle(captured)) return;
      setArchived(false);
      setLastReason(null);
      await queryClient.invalidateQueries({ queryKey: lessonKeys.detail(topicId, lessonId) });
      await queryClient.invalidateQueries({ queryKey: lessonDocumentKeys.document(topicId, lessonId) });
    },
    onError: (error: ApiError, _vars, context) => {
      const captured = context as { topicId: number; lessonId: number; generation: number } | undefined;
      if (captured && !isCurrentLifecycle(captured)) return;
      setLastReason(error.message);
    },
  });

  return {
    published,
    archived,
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
