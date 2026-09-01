import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import type { ReactNode } from 'react';
import { useBlocker, useParams } from 'react-router-dom';
import { Box, Alert, Skeleton } from '@mui/material';
import { TaskEditorContext, type TaskEditorContextValue } from './TaskEditorContext';
import { TaskEditorHeader } from './TaskEditorHeader';
import { TaskEditor } from './TaskEditor';
import { ExplanationSidebar } from './ExplanationSidebar';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';
import { useTaskEditorDocument, useTaskEditorStore } from '../model/editorStore';
import { deserializeContentToDocument } from '../model/contentAdapter';
import { useTaskDocument } from '../hooks/useTaskDocument';
import { useTaskEditorAutosave } from '../hooks/useTaskEditorAutosave';
import { useActivity } from '../../content-studio/activities/hooks/useActivities';
import { useTranslation } from '../../../shared/i18n/useTranslation';

function parseIntParam(value: string | undefined): number | null {
  if (value == null) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export function TaskEditorPage(): ReactNode {
  const { topicId: topicIdRaw, lessonId: lessonIdRaw, activityId: activityIdRaw } =
    useParams<{ topicId: string; lessonId: string; activityId: string }>();

  const topicId = parseIntParam(topicIdRaw);
  const lessonId = parseIntParam(lessonIdRaw);
  const activityId = parseIntParam(activityIdRaw);

  const { data: activity, isLoading: activityLoading } = useActivity(lessonId ?? -1, activityId ?? -1);
  const exerciseId = activity?.exerciseId ?? null;
  const { data: questions, isLoading: questionsLoading } = useTaskDocument(exerciseId ?? -1);
  const { t } = useTranslation();

  const setDocument = useTaskEditorStore((s) => s.setDocument);
  const resetDocument = useTaskEditorStore((s) => s.resetDocument);
  const isDirty = useTaskEditorStore((s) => s.isDirty);
  const taskDocument = useTaskEditorDocument();

  const isLoading = activityLoading || questionsLoading;

  // Autosave — must be declared before the init useEffect so that
  // `hasUnsavedChanges` is available as a dependency.
  const { flush, hasUnsavedChanges, discardChanges } = useTaskEditorAutosave(exerciseId ?? -1, t);

  // Track which question was last hydrated to prevent React Query refetches
  // from destroying the current canvas state.  Backend is source of truth for
  // content/inputs/metadata, but NOT for node positions / viewport / selection.
  const lastHydratedQuestionId = useRef<string | null>(null);

  // Initialize editor from loaded data.
  useEffect(() => {
    if (isLoading) return;
    if (activity == null) return;

    const activityTitle = activity.title ?? 'Задание';

    if (questions == null) return;

    if (questions.length === 0) {
      // Skip reset when user has unsaved edits — a React Query refetch
      // returning [] must not destroy local state.
      if (!isDirty) {
        resetDocument(activityTitle);
        lastHydratedQuestionId.current = null;
      }
      return;
    }

    // Always work with the first question. Multiple questions are a data
    // integrity issue that should not block the editor.
    const question = questions[0];
    const content = question.currentVersion?.content;
    if (!content) {
      // Protect against refetches wiping the canvas while user is editing.
      if (!isDirty) {
        resetDocument(activityTitle);
        lastHydratedQuestionId.current = null;
      }
      return;
    }

    // Skip hydration if this question is already loaded.
    // A React Query refetch (reconnect, mount, invalidation) changes the
    // `questions` reference but the content is the same — calling setDocument()
    // would destroy all node object references, positions, selection and canvas
    // state for no reason.
    if (question.id === lastHydratedQuestionId.current) return;

    // Also guard against the case where the store already holds this question
    // (e.g. after a successful CREATE where updateCreatedQuestion set the ID
    // but lastHydratedQuestionId was still null from the initial empty state).
    if (question.id != null && question.id === taskDocument.questionId) return;

    const doc = deserializeContentToDocument(content, {
      questionId: question.id,
      versionId: question.currentVersion?.id ?? null,
       expectedVersion: question.currentVersion?.version ?? 0,
      title: question.currentVersion?.title ?? activityTitle,
      questionText: question.currentVersion?.questionText ?? '',
      explanation: question.currentVersion?.explanation ?? '',
    });

    lastHydratedQuestionId.current = question.id;
    setDocument(doc);
  }, [isLoading, activity, questions, setDocument, resetDocument, isDirty]);

  // ── Navigation guard: block SPA navigation while there are unsaved
  //    changes. The browser close/reload case is covered by beforeunload
  //    inside useTaskEditorAutosave.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      hasUnsavedChanges && currentLocation.pathname !== nextLocation.pathname,
  );
  const [navBusy, setNavBusy] = useState(false);
  const [navError, setNavError] = useState<string | null>(null);

  const handleSaveAndExit = useCallback(async (): Promise<void> => {
    setNavBusy(true);
    setNavError(null);
    try {
      const ok = await flush();
      if (ok) {
        blocker.proceed?.();
      } else {
        setNavError(
          useTaskEditorStore.getState().lastError ??
            t('questions.taskEditor.errorSaveGeneric'),
        );
      }
    } finally {
      setNavBusy(false);
    }
  }, [flush, blocker, t]);

  const handleDiscardAndExit = useCallback(() => {
    discardChanges();
    blocker.proceed?.();
  }, [discardChanges, blocker]);

  const handleNavCancel = useCallback(() => {
    setNavError(null);
    blocker.reset?.();
  }, [blocker]);

  // Keyboard shortcut: Ctrl/Cmd+S
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        flush();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [flush]);

  const [previewMode, setPreviewMode] = useState(false);

  const setReadOnly = useTaskEditorStore((s) => s.setReadOnly);
  useEffect(() => {
    setReadOnly(previewMode);
  }, [previewMode, setReadOnly]);

  const readOnly = useTaskEditorStore((s) => s.readOnly);

  const contextValue: TaskEditorContextValue | null = useMemo(() => {
    if (topicId == null || lessonId == null || activityId == null) return null;
    return {
      topicId,
      lessonId,
      activityId,
      questionId: taskDocument.questionId,
      readOnly,
      previewMode,
      setPreviewMode,
    };
  }, [topicId, lessonId, activityId, taskDocument.questionId, readOnly, previewMode]);

  if (topicId == null || lessonId == null || activityId == null) {
    return <Alert severity="error">Некорректные параметры маршрута</Alert>;
  }

  if (isLoading) {
    return (
      <Box sx={{ p: 2 }}>
        <Skeleton variant="rounded" height={48} sx={{ mb: 2 }} />
        <Skeleton variant="rounded" height={400} />
      </Box>
    );
  }

  if (activity == null) {
    return <Alert severity="error">Активность не найдена</Alert>;
  }

  if (contextValue == null) return null;

  return (
    <TaskEditorContext.Provider value={contextValue}>
      <Box sx={{ display: 'flex', flexDirection: 'column', height: 'calc(100dvh - 56px)', minHeight: 0 }}>
        <TaskEditorHeader
          topicId={topicId}
          lessonId={lessonId}
          activityTitle={activity.title ?? 'Задание'}
          activityType={activity.activityType}
        />
        <Box sx={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
          <TaskEditor />
          {!previewMode && <ExplanationSidebar />}
        </Box>
        <UnsavedChangesDialog
          open={blocker.state === 'blocked'}
          busy={navBusy}
          error={navError}
          onSaveAndExit={() => void handleSaveAndExit()}
          onDiscardAndExit={handleDiscardAndExit}
          onCancel={handleNavCancel}
        />
      </Box>
    </TaskEditorContext.Provider>
  );
}

export default TaskEditorPage;
