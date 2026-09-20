import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useBlocker, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Box, Alert, Skeleton } from '@mui/material';
import { useIsAcademicContextReadOnly } from '@/shared/context/academic/useAcademicContext';
import { PermissionCode, usePermissions } from '@/shared/rbac';
import { useLesson } from '../../content-studio/lessons/hooks/useLessons';
import { useLessonDocument } from '../hooks/useLessonDocument';
import { useLessonAutosave } from '../hooks/useLessonAutosave';
import { useLessonTitleAutosave } from '../hooks/useLessonTitleAutosave';
import { useLessonPublishing } from '../hooks/useLessonPublishing';
import { useEditorStore, emptyDocument } from '../model/editorStore';
import { payloadToDocument } from '../model/adapters';
import { lessonDocumentKeys } from '../api/lessonDocumentKeys';
import { LessonEditorContext, type LessonEditorContextValue } from '../components/LessonEditorContext';
import { LessonEditorHeader, UNTITLED_TITLE_PLACEHOLDER, type LifecycleAction } from '../components/LessonEditorHeader';
import { LessonEditor } from '../components/LessonEditor';
import { ConflictDialog } from '../components/ConflictDialog';
import { UnsavedChangesDialog } from '../components/UnsavedChangesDialog';
import { PdfFullscreenPortal } from '../components/PdfFullscreenPortal';

function parseIntParam(value: string | undefined): number | null {
  if (value == null) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Lesson editor page composition:
 * - loads lesson meta (title) + document (draft → editor store)
 * - runs the autosave state machine (debounced PUT, conflict dialog)
 * - lifecycle (publish/unpublish/archive/restore) via publishing hooks
 * - read-only switches when the lesson is archived / permissions are missing
 */
export function LessonEditorPage() {
  const { topicId: topicIdRaw, lessonId: lessonIdRaw } = useParams<{ topicId: string; lessonId: string }>();
  const topicId = parseIntParam(topicIdRaw);
  const lessonId = parseIntParam(lessonIdRaw);

  const academicReadOnly = useIsAcademicContextReadOnly();
  const { hasPermission } = usePermissions();
  const queryClient = useQueryClient();

  const { data: lesson, isLoading: lessonLoading } = useLesson(topicId, lessonId);
  const docQuery = useLessonDocument(topicId, lessonId);
  const document = docQuery.data;

  const publishing = useLessonPublishing(topicId ?? -1, lessonId ?? -1);
  const published = publishing.published;
  const archived = publishing.archived;
  const lifecycleBusy =
    publishing.publishPending ||
    publishing.unpublishPending ||
    publishing.archivePending ||
    publishing.restorePending;

  const canEdit = hasPermission(PermissionCode.LESSON_EDIT) && !academicReadOnly;
  const canPublish = hasPermission(PermissionCode.LESSON_PUBLISH) && !academicReadOnly;
  const canArchive = hasPermission(PermissionCode.LESSON_ARCHIVE) && !academicReadOnly;
  const canRestore = hasPermission(PermissionCode.LESSON_RESTORE) && !academicReadOnly;

  const disabled = archived || !canEdit;
  const editorReadOnly = disabled || lessonId == null;

  // ── Title autosave (debounced PATCH {title}, latest wins) ──────────────
  const titleAutosave = useLessonTitleAutosave({
    topicId: topicId ?? -1,
    lessonId: lessonId ?? -1,
    serverTitle: lesson?.title ?? null,
    enabled: !editorReadOnly,
  });
  const titleDirty = titleAutosave.value.trim() !== (titleAutosave.serverValue ?? '').trim();

  // ── Lifecycle generation: bumps on every lesson change, providing a unique ──
  // identity for async operations.  Owned by the page (hydration owner), not
  // by the autosave hook (persistence owner).
  //
  // CRITICAL: both ref and state are updated SYNCHRONOUSLY in the render
  // body — NOT in useEffect.  This eliminates the intermediate state where
  // lessonId = 404 but generation = 5 (old).  When lessonId changes, the
  // generation is bumped in the SAME render, so the lifecycle snapshot is
  // always atomic:
  //   403 / gen5  →  404 / gen6
  // never:
  //   403 / gen5  →  404 / gen5  →  404 / gen6
  const [lifecycleGeneration, setLifecycleGeneration] = useState(0);
  const lifecycleGenerationRef = useRef(0);
  const lessonIdRef = useRef(lessonId);

  // Synchronous lifecycle identity computation — runs during render, before
  // any effect.  Both ref and state are updated atomically.
  // eslint-disable-next-line react-hooks/refs -- safe: tracking previous prop value for change detection
  const prevLessonId = lessonIdRef.current;
  if (prevLessonId !== lessonId) {
    // eslint-disable-next-line react-hooks/refs -- intentional: atomic lifecycle identity update in render
    lessonIdRef.current = lessonId;
    // eslint-disable-next-line react-hooks/refs -- intentional: atomic lifecycle identity update in render
    lifecycleGenerationRef.current += 1;
    // eslint-disable-next-line react-hooks/refs -- intentional: reading ref updated above for setState
    setLifecycleGeneration(lifecycleGenerationRef.current);
  }

  /** Check whether a captured lifecycle still matches the current one. */
  const isCurrentLifecycle = useCallback(
    (captured: { topicId: number; lessonId: number; generation: number }) =>
      lessonIdRef.current === captured.lessonId &&
      lifecycleGenerationRef.current === captured.generation,
    [],
  );

  // ── Autosave state machine (single instance, owns expectedDocumentVersion) ──
  const autosave = useLessonAutosave({
    topicId: topicId ?? -1,
    lessonId: lessonId ?? -1,
    lifecycleGeneration,
    enabled: !editorReadOnly,
    onReloadServer: () => {
      // Read the CURRENT document from the query cache (not the stale closure).
      // A stale closure may hold data from a previous lesson lifecycle.
      const currentDoc =
        topicId != null && lessonId != null
          ? queryClient.getQueryData<ReturnType<typeof useLessonDocument>['data']>(
              lessonDocumentKeys.document(topicId, lessonId),
            )
          : undefined;
      // Guard: if the query is still loading, document is undefined — do NOT
      // interpret this as "no draft" and wipe the store.
      if (currentDoc === undefined) return;
      // Stale data guard: never apply data from a different lesson.
      if (currentDoc.lessonId !== lessonId) return;
      // CRITICAL: lifecycle check BEFORE any store mutation.
      // This callback may fire from a stale conflict resolution.
      const generation = lifecycleGenerationRef.current;
      const capturedLifecycle = { topicId: topicId!, lessonId: lessonId!, generation };
      if (!isCurrentLifecycle(capturedLifecycle)) return;
      const draft = currentDoc?.draft;
      if (draft != null) {
        applyServerDraftRef.current(draft.documentVersion, draft.content, generation);
      } else {
        // Confirmed: current lesson has no draft — apply empty document.
        useEditorStore.getState().setDocument(emptyDocument());
        autosave.setExpectedVersion(null, capturedLifecycle);
      }
    },
  });
  const { setExpectedVersion, flush: flushDocument } = autosave;

  // Ref to track the latest autosave state values.  handleSaveAndExit is an
  // async function that spans multiple renders — reading autosave.lastError /
  // autosave.saveState from the closure after `await flushDocument()` would
  // use stale values from the render when handleSaveAndExit was created.
  // The ref is updated synchronously on every render, so after the await
  // (when React has committed the state updates from setLastError /
  // setSaveState), autosaveRef.current holds the correct values.
  const autosaveRef = useRef(autosave);
  // eslint-disable-next-line react-hooks/refs -- intentional: sync ref in render to avoid stale closure in async handlers
  autosaveRef.current = autosave;

  // ── Navigation guard: block SPA navigation while there are unsaved
  //    changes (document revision and/or in-flight title edit). The browser
  //    close/reload case is covered by beforeunload inside useLessonAutosave.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      (autosave.hasUnsavedChanges || titleDirty) &&
      currentLocation.pathname !== nextLocation.pathname,
  );
  const [navBusy, setNavBusy] = useState(false);
  const [navError, setNavError] = useState<string | null>(null);

  const handleSaveAndExit = async (): Promise<void> => {
    setNavBusy(true);
    setNavError(null);
    try {
      titleAutosave.flush();
      const ok = await flushDocument();
      if (ok) {
        blocker.proceed?.();
      } else {
        // Read from the ref (not the closure) to get the state values that
        // were committed after setLastError / setSaveState during the await.
        const { saveState, lastError } = autosaveRef.current;
        setNavError(
          saveState === 'conflict'
            ? 'Конфликт версий — разрешите конфликт в диалоге, затем повторите.'
            : lastError ?? 'Не удалось сохранить изменения. Попробуйте ещё раз.',
        );
      }
    } finally {
      setNavBusy(false);
    }
  };

  const handleDiscardAndExit = (): void => {
    titleAutosave.discard();
    autosave.discardChanges();
    blocker.proceed?.();
  };

  const handleNavCancel = (): void => {
    setNavError(null);
    blocker.reset?.();
  };

  // ── Manual save: Ctrl/Cmd+S reuses the same saveDraft path. ──────────────
  useEffect(() => {
    if (editorReadOnly) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void flushDocument();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editorReadOnly, flushDocument]);

  // ── Store wiring: apply the server draft exactly once per lesson+version ──
  const appliedRef = useRef<{ lessonId: number; documentVersion: number | null } | null>(null);

  // Reset the editor store and hydration marker when the lesson changes.
  // This ensures the old lesson's content is never visible as the new lesson's
  // content, even for a single render cycle.
  // CRITICAL: appliedRef MUST be cleared on EVERY lesson change, including
  // returning to a previously visited lesson.  Without this, the hydration
  // effect sees appliedRef.lessonId === lessonId and skips re-applying the
  // document — leaving the store empty (it was reset by the autosave hook).
  // NOTE: lifecycle generation is bumped synchronously in the render body
  // above — NOT here.  This effect only handles store reset and marker cleanup.
  useEffect(() => {
    if (lessonId == null) return;
    if (appliedRef.current != null && appliedRef.current.lessonId !== lessonId) {
      useEditorStore.getState().reset();
    }
    // Always clear the marker so the hydration effect re-applies for the
    // current lesson, even when returning to a previously visited one.
    appliedRef.current = null;
  }, [lessonId]);

  const applyServerDraft = useCallback(
    (documentVersion: number | null, payload: unknown, generation: number): void => {
      // CRITICAL: lifecycle check BEFORE any store mutation.
      // A stale callback from a previous lifecycle must NEVER write to editorStore.
      // Checking after setDocument() is too late — the damage is already done.
      const capturedLifecycle = { topicId: topicId!, lessonId: lessonId!, generation };
      if (!isCurrentLifecycle(capturedLifecycle)) return;
      const parsed = payloadToDocument(payload);
      if (parsed == null) return;
      // Double-check: the lifecycle may have changed during payloadToDocument
      // (which is synchronous, but defensive programming is warranted here).
      if (!isCurrentLifecycle(capturedLifecycle)) return;
      useEditorStore.getState().setDocument(parsed);
      appliedRef.current = { lessonId: lessonId!, documentVersion };
      setExpectedVersion(documentVersion, capturedLifecycle);
    },
    [topicId, lessonId, setExpectedVersion, isCurrentLifecycle],
  );

  // Store applyServerDraft in a ref so that stale callbacks (e.g. onReloadServer)
  // always invoke the LATEST version — which captures the current setExpectedVersion
  // and lessonId.  Without this, a stale onReloadServer from generation 0 could
  // call a stale applyServerDraft that writes to the wrong lesson's store.
  const applyServerDraftRef = useRef(applyServerDraft);
  useLayoutEffect(() => {
    applyServerDraftRef.current = applyServerDraft;
  });

  useEffect(() => {
    if (lessonId == null) return;
    // CRITICAL: verify the document belongs to the CURRENT lessonId before
    // applying. The API response LessonDocumentResponseDto contains lessonId;
    // React Query may briefly hold stale data from a previous queryKey during
    // transitions. Checking document.lessonId prevents applying the wrong
    // lesson's content to the editor store.
    const docLessonId = document?.lessonId;
    if (docLessonId != null && docLessonId !== lessonId) return;

    // CRITICAL: skip while the query is still loading (document === undefined).
    // A missing document during loading must NOT be interpreted as "server has
    // no draft" — that would wipe the editor store with emptyDocument().
    if (document === undefined) return;

    const draft = document?.draft ?? null;

    // Capture the CURRENT lifecycle generation.  If the lesson changes before
    // this effect's async results arrive, the lifecycle check will reject the
    // stale call.
    const capturedLifecycle = { topicId: topicId!, lessonId, generation: lifecycleGenerationRef.current };

    // CRITICAL: lifecycle check BEFORE any store mutation.
    // This effect may fire from a stale React Query cache entry.
    // A stale lifecycle must NEVER write to editorStore.
    if (!isCurrentLifecycle(capturedLifecycle)) return;

    if (draft != null && (appliedRef.current == null || appliedRef.current.lessonId !== lessonId || appliedRef.current.documentVersion !== draft.documentVersion)) {
      applyServerDraft(draft.documentVersion, draft.content, capturedLifecycle.generation);
    } else if (draft == null) {
      // Server confirmed: current lesson has no draft.  Apply empty document
      // only once per lesson (appliedRef prevents re-applying on every render).
      // NOTE: after a lesson change, appliedRef is cleared by the lesson-change
      // effect, so this branch is reachable even when returning to a previously
      // visited lesson.  The guard prevents overwriting if we already applied
      // emptyDocument() for this lesson.
      if (appliedRef.current == null || appliedRef.current.lessonId !== lessonId || appliedRef.current.documentVersion !== null) {
        useEditorStore.getState().setDocument(emptyDocument());
        appliedRef.current = { lessonId, documentVersion: null };
        setExpectedVersion(null, capturedLifecycle);
      }
    }
  }, [document, document?.draft, document?.lessonId, lessonId, applyServerDraft, setExpectedVersion, isCurrentLifecycle]);

  // read-only binding (archived / no edit permission / no lesson)
  useEffect(() => {
    useEditorStore.getState().setReadOnly(editorReadOnly);
  }, [editorReadOnly]);

  // purge editor state when leaving the page
  useEffect(() => {
    return () => {
      useEditorStore.getState().reset();
    };
  }, []);

  const handleLifecycle = async (action: LifecycleAction): Promise<void> => {
    if (lessonId == null || topicId == null) return;
    if (action === 'publish') await publishing.publish();
    else if (action === 'unpublish') await publishing.unpublish();
    else if (action === 'archive') await publishing.archive();
    else await publishing.restore();
    // Note: readonly state is managed by the editorReadOnly useEffect.
    // The mutation's onSuccess handler updates published/archived state,
    // which triggers editorReadOnly recalculation on the next render.
    // A manual setReadOnly here would use a stale closure value.
  };

  const contextValue = useMemo<LessonEditorContextValue>(
    () => ({
      topicId: topicId ?? -1,
      lessonId: lessonId ?? -1,
      lessonTitle: lesson?.title ?? UNTITLED_TITLE_PLACEHOLDER,
      readOnly: editorReadOnly,
      disabled,
      canEdit,
      canPublish,
      canArchive,
      canRestore,
      canUnpublish: canPublish,
    }),
    [topicId, lessonId, lesson?.title, editorReadOnly, disabled, canEdit, canPublish, canArchive, canRestore],
  );

  return (
    <LessonEditorContext.Provider value={contextValue}>
      {/* Height: viewport minus outer chrome (app header 76/72px, bottom
          padding 32px) so the spatial canvas fills the editor area without
          an extra page scrollbar. Rendered outside ContentStudioLayout. */}
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          height: { xs: 'calc(100dvh - 104px)', md: 'calc(100dvh - 108px)' },
          minHeight: 0,
          bgcolor: 'background.default',
        }}
      >
        <LessonEditorHeader
          lessonTitle={lesson?.title ?? null}
          topicTitle={lesson?.topicTitle}
          published={published}
          archived={archived}
          canPublish={canPublish}
          lifecycleBusy={lifecycleBusy}
          saveState={autosave.saveState}
          saveError={autosave.lastError}
          lastSavedAt={autosave.lastSavedAt}
          onRetrySave={autosave.retrySave}
          onFlush={autosave.flush}
          onRunAction={handleLifecycle}
          titleValue={titleAutosave.value}
          onTitleChange={titleAutosave.setValue}
          onTitleCommit={titleAutosave.flush}
          onTitleDiscard={titleAutosave.discard}
          onTitleRetry={titleAutosave.retry}
          titleSaving={titleAutosave.saving}
          titleSaveError={titleAutosave.error}
        />
        {lessonLoading ? (
          <Box sx={{ p: 4 }}>
            <Skeleton variant="rounded" height={320} />
          </Box>
        ) : lesson == null ? (
          <Box sx={{ p: 3 }}>
            <Alert severity="warning">Урок не найден</Alert>
          </Box>
        ) : (
          <LessonEditor />
        )}
        <ConflictDialog
          open={autosave.conflict != null}
          conflict={autosave.conflict}
          onKeepMine={autosave.resolveKeepMine}
          onLoadServer={autosave.resolveLoadServer}
        />
        <UnsavedChangesDialog
          open={blocker.state === 'blocked'}
          busy={navBusy}
          error={navError}
          onSaveAndExit={() => void handleSaveAndExit()}
          onDiscardAndExit={handleDiscardAndExit}
          onCancel={handleNavCancel}
        />
      </Box>
      {/* Isolated fullscreen PDF editor — outside CanvasViewport's ReactFlowProvider to avoid StoreUpdater loop */}
      <PdfFullscreenPortal />
    </LessonEditorContext.Provider>
  );
}
export default LessonEditorPage;
