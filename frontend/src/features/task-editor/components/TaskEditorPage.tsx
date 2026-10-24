import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import type { ReactNode } from 'react';
import { useBlocker, useParams } from 'react-router-dom';
import { Box, Alert, Skeleton, Button, Typography } from '@mui/material';
import { TaskEditorContext, type TaskEditorContextValue } from './TaskEditorContext';
import { TaskEditorHeader } from './TaskEditorHeader';
import { TaskEditor } from './TaskEditor';
import { ActivityQuestionsPanel, UnsupportedQuestionDetail } from './ActivityQuestionsPanel';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';
import { useTaskEditorDocument, useTaskEditorStore } from '../model/editorStore';
import { deserializeContentToDocument } from '../model/contentAdapter';
import { useTaskDocument, canHydrateInTaskEditor, resolveHydrationQuestion } from '../hooks/useTaskDocument';
import { useTaskEditorAutosave } from '../hooks/useTaskEditorAutosave';
import { useActivity } from '../../content-studio/activities/hooks/useActivities';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { reportAsyncFailure } from '../../../shared/lib/browser/thirdPartyExtensionErrors';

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
  const { data: questions, isLoading: questionsLoading, isError: questionsError } = useTaskDocument(exerciseId ?? -1);
  // TaskEditor can only hydrate questions that carry canvas content (or
  // SENTENCE_BUILDER tokens). INTERACTIVE_PDF/IMAGE, MATCHING, ORDERING have
  // no `content` — treating them as "empty exercise" was the bug: the canvas
  // showed «В упражнении пока нет вопросов» / «Добавить вопрос» for an
  // activity that already had questions.
  const allQuestions = questions ?? [];
  const editableQuestions = allQuestions.filter(canHydrateInTaskEditor);
  // All questions of the exercise, in source order — never only questions[0].
  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(null);
  const selectedQuestion =
    allQuestions.find((q) => q.id === selectedQuestionId) ?? null;
  const selectedIsEditable = selectedQuestion != null && canHydrateInTaskEditor(selectedQuestion);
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

    // Explicit selection only: opening the activity shows the list and a
    // neutral prompt. Auto-hydrating questions[0]/editableQuestions[0] was
    // the unwanted auto-open of the first question.
    const question = resolveHydrationQuestion(allQuestions, selectedQuestionId);
    if (selectedQuestionId == null) {
      if (!isDirty && taskDocument.questionId != null) {
        resetDocument(activityTitle);
        lastHydratedQuestionId.current = null;
      }
      return;
    }
    if (question == null) {
      // Selection stale (deleted elsewhere) — fall back to list-only state.
      setSelectedQuestionId(null);
      return;
    }
    const version = question.currentVersion;
    if (!version) {
      if (!isDirty) {
        resetDocument(activityTitle);
        lastHydratedQuestionId.current = null;
      }
      return;
    }

    // SENTENCE_BUILDER — SSOT is sentenceBuilderContent.tokens, not content.
    // For this type, version.content is always null, so the generic !content check would
    // incorrectly treat the question as empty and reset to stale state.
    if (version.questionType === 'SENTENCE_BUILDER') {
      const tokens = version.sentenceBuilderContent?.tokens ?? [];
      if (tokens.length === 0) {
        if (!isDirty) {
          resetDocument(activityTitle);
          lastHydratedQuestionId.current = null;
        }
        return;
      }
      if (question.id === lastHydratedQuestionId.current) return;
      if (question.id != null && question.id === taskDocument.questionId) {
        // Ensure explanation is not stale even when early-returning — if the stored
        // explanation differs from the server's, we must update it. The guard
        // above would otherwise leave the old "2x+5=17" visible.
        if ((taskDocument.explanation ?? '') !== (version.explanation ?? '')) {
          // Force update of explanation without destroying nodes (nodes are empty for this type)
          // We do a minimal setDocument to sync metadata.
          const doc = {
            questionId: question.id,
            versionId: version.id ?? null,
            expectedVersion: version.version ?? 0,
            title: version.title ?? activityTitle,
            questionText: version.questionText ?? '',
            explanation: version.explanation ?? '',
            nodes: [],
            inputs: [],
          } as any;
          lastHydratedQuestionId.current = question.id;
          setDocument(doc);
        }
        return;
      }
      const doc = {
        questionId: question.id,
        versionId: version.id ?? null,
        expectedVersion: version.version ?? 0,
        title: version.title ?? activityTitle,
        questionText: version.questionText ?? '',
        explanation: version.explanation ?? '',
        nodes: [],
        inputs: [],
      } as any;
      lastHydratedQuestionId.current = question.id;
      setDocument(doc);
      return;
    }

    const content = version.content;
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
    // NOTE: deps intentionally use taskDocument.questionId / .explanation —
    // the only document fields read above — instead of the whole taskDocument
    // object. resetDocument()/setDocument() always create a new object
    // identity, so depending on the whole document re-fired this effect from
    // its own state update: for an activity without questions/content the
    // reset branch ran again on every pass (isDirty stays false after reset)
    // and React bailed out with "Maximum update depth exceeded".
  }, [isLoading, activity, questions, allQuestions, editableQuestions, selectedQuestionId, setDocument, resetDocument, isDirty, taskDocument.questionId, taskDocument.explanation]);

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
    } catch (err) {
      // Without this the rejection escaped into the click handler below as
      // "Uncaught (in promise)" and the exit dialog was left busy forever.
      reportAsyncFailure('TASK_EDITOR save-and-exit', err);
      setNavError(
        useTaskEditorStore.getState().lastError ??
          t('questions.taskEditor.errorSaveGeneric'),
      );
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
        // Fire-and-forget: the dialog-based exit path reports failures itself,
        // the shortcut has no UI, so the rejection must be consumed here.
        flush().catch((err: unknown) => {
          reportAsyncFailure('TASK_EDITOR save-shortcut', err);
        });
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

  const handleBackToList = () => {
    // Unsaved edits: let the existing blocker/dialog path own the decision.
    if (hasUnsavedChanges) {
      void flush();
    }
    setSelectedQuestionId(null);
  };

  if (contextValue == null) return null;

  return (
    <TaskEditorContext.Provider value={contextValue}>
      <Box sx={{ display: 'flex', flexDirection: 'column', height: 'calc(100dvh - 56px)', minHeight: 0 }}>
        <TaskEditorHeader
          topicId={topicId}
          lessonId={lessonId}
          activity={activity}
        />
        <Box sx={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
          {/* Full exercise question list — always all questions, source order. */}
          <Box
            sx={{
              width: 320,
              flexShrink: 0,
              overflow: 'auto',
              borderRight: '1px solid',
              borderColor: 'divider',
            }}
          >
            <ActivityQuestionsPanel
              questions={allQuestions}
              isError={questionsError}
              exerciseId={exerciseId}
              selectedQuestionId={selectedQuestionId ?? taskDocument.questionId}
              onSelectQuestion={(questionId) => {
                setSelectedQuestionId(questionId);
              }}
            />
          </Box>
          <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            {selectedQuestion != null && (
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1,
                  px: 2,
                  py: 1,
                  borderBottom: '1px solid',
                  borderColor: 'divider',
                  flexShrink: 0,
                }}
              >
                <Button size="small" onClick={handleBackToList}>
                  Назад к списку
                </Button>
              </Box>
            )}
            <Box sx={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
              {selectedQuestion == null ? (
                // No selection ≠ empty exercise.
                // Truly empty exercise keeps TaskEditor empty state («Добавить вопрос»).
                allQuestions.length === 0 ? (
                  <>
                    <TaskEditor />
                  </>
                ) : (
                  <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', p: 3 }}>
                    <Typography variant="body1" color="text.secondary">
                      Выберите вопрос из списка, чтобы просмотреть задание
                    </Typography>
                  </Box>
                )
              ) : selectedIsEditable ? (
                <>
                  <TaskEditor />
                </>
              ) : (
                <Box sx={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
                  <UnsupportedQuestionDetail question={selectedQuestion} />
                </Box>
              )}
            </Box>
          </Box>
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
