import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useBlocker, useParams, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Box, Alert, Skeleton } from '@mui/material';
import { useIsAcademicContextReadOnly } from '@/shared/context/academic/useAcademicContext';
import { PermissionCode, usePermissions } from '@/shared/rbac';
import { useLesson } from '../../content-studio/lessons/hooks/useLessons';
import { useLessonDocument } from '../hooks/useLessonDocument';
import { useLessonAutosave, type LessonAutosaveSavedInfo } from '../hooks/useLessonAutosave';
import { useLessonTitleAutosave } from '../hooks/useLessonTitleAutosave';
import { useLessonPublishing } from '../hooks/useLessonPublishing';
import { useEditorStore, emptyDocument } from '../model/editorStore';
import { requestCanvasViewportReset } from '../model/canvasTool';
import { payloadToDocument } from '../model/adapters';
import { lessonDocumentKeys } from '../api/lessonDocumentKeys';
import { LessonEditorContext, type LessonEditorContextValue } from '../components/LessonEditorContext';
import { LessonEditorHeader, UNTITLED_TITLE_PLACEHOLDER, type LifecycleAction } from '../components/LessonEditorHeader';
import { LessonEditor } from '../components/LessonEditor';
import { ConflictDialog } from '../components/ConflictDialog';
import { UnsavedChangesDialog } from '../components/UnsavedChangesDialog';
import { PdfFullscreenPortal } from '../components/PdfFullscreenPortal';
import {
  useRetellModeActive,
  useRetellModeStore,
} from '../model/retellModeStore';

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
  const retellActive = useRetellModeActive();

  const { data: lesson, isLoading: lessonLoading } = useLesson(topicId, lessonId);
  const docQuery = useLessonDocument(topicId, lessonId);
  const document = docQuery.data;

  // Remount guard (no globals, no query/refetch changes): once a lesson has
  // been observed for the current lessonId, a transient loading/empty query
  // state (background refetch) must not destroy the already-mounted editor
  // for the SAME lesson — that remount would restart CanvasViewport
  // hydration and the PDF download pipeline. A genuinely different lessonId
  // starts unseen and follows the normal Skeleton → editor path; the keyed
  // LessonEditor below then remounts exactly once for the new lesson, so no
  // PDF state leaks across lessons.
  const seenLessonIdsRef = useRef<Set<number>>(new Set());
  if (lesson != null && lessonId != null) {
    // eslint-disable-next-line react-hooks/refs -- intentional: ref set mutation during render, never read by effects
    seenLessonIdsRef.current.add(lessonId);
  }
  // eslint-disable-next-line react-hooks/refs -- intentional: render-time read of the observed-lesson set
  const hasSeenLesson = lessonId != null && seenLessonIdsRef.current.has(lessonId);

  // Lifecycle-статус урока берётся из уже существующего запроса useLesson
  // (lesson.status) — это источник истины.  Локальное состояние мутаций его
  // не подменяет: урок, архивированный в другой сессии, открывается сразу в
  // read-only, а не как «Черновик».
  const publishing = useLessonPublishing(topicId ?? -1, lessonId ?? -1, lesson?.status);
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

  // DEV OVERRIDE: allow editing archived lessons while working on the canvas
  // via /edit. The archived status feeds `disabled`, which propagates to
  // `editorReadOnly` → `setReadOnly` → `commitMoveToTop`/`setBlockPositions`
  // guards, which silently no-op document mutations (e.g. «Переместить наверх»).
  // TODO(remove): drop this flag once archived-lesson editing is enabled in prod.
  const devAllowArchivedEdit = true;

  // FAIL CLOSED: пока lifecycle-статус не подтверждён сервером, урок НЕ
  // считается редактируемым — он может оказаться архивным (статус ещё не
  // загружен / запрос не завершён). Отсутствие статуса не равно DRAFT, поэтому
  // опасные действия (правка документа, ввод в поля вопроса, локальные
  // lifecycle-операции) остаются закрытыыми до прихода `lesson.status`.
  const lifecycleStatusUnknown = publishing.status == null;
  const disabled = (archived && !devAllowArchivedEdit) || lifecycleStatusUnknown || !canEdit;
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

  // ── Hydration marker: which server draft version the store already holds.
  // Declared before the autosave hook so the own-save handler below can sync
  // it (marking the just-saved version applied BEFORE its echo lands in the
  // query cache).  Mutation sites stay inside deferred callbacks only.
  const appliedRef = useRef<{ lessonId: number; documentVersion: number | null } | null>(null);

  // FIX (StrictMode remount guard, corrected): per-lesson hydration marker.
  // FIX: unlike a never-reset boolean, this is keyed by lessonId and cleared
  // FIX: in LESSON_CHANGE_EFFECT together with appliedRef — otherwise SPA
  // FIX: navigation 403 → 404 (same mounted instance, only params change)
  // FIX: would never hydrate the second lesson. Refs already survive StrictMode
  // FIX: mount → unmount → remount (same fiber), so no extra machinery is needed
  // FIX: for replay stability; the lesson key is what makes the guard correct.
  const hydratedRef = useRef<{ lessonId: number } | null>(null);

  // FIX (dead-component guard): tracks real mount state.
  // FIX: setup MUST set true — a cleanup-only effect would leave the flag false
  // FIX: forever after StrictMode's simulated unmount (setup re-runs on remount,
  // FIX: so the flag recovers to true). Declared before all passive effects so
  // FIX: its setup runs before LOAD_EFFECT on every pass.
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // NOTE (no currentGenerationRef by design): generation staleness is already
  // covered, more correctly, by lifecycleGenerationRef (bumped synchronously in
  // the render body, lines above) + isCurrentLifecycle(). An async-synced
  // duplicate ref would always equal the render-scope value within the same
  // commit, making its check a tautology — so it is intentionally not added.

  // Own PUT succeeded: the server echo about to land in the query cache
  // carries nothing the store does not already have, so mark it applied.
  // Without this, the hydration effect mistakes the echo for a new server
  // version and replaces the local document — wiping local-only state such
  // as a fresh IMAGE shell (omitted from the payload as backend-invalid
  // until its upload commits an assetId).  Refs only: no stale closures.
  const handleAutosaveSaved = useCallback(
    ({ lessonId: savedLessonId, generation, documentVersion }: LessonAutosaveSavedInfo): void => {
      if (savedLessonId === lessonIdRef.current && generation === lifecycleGenerationRef.current) {
        appliedRef.current = { lessonId: savedLessonId, documentVersion };
        // FIX: own-save echo carries nothing new — keep the per-lesson hydrated marker in sync.
        hydratedRef.current = { lessonId: savedLessonId };
      }
    },
    [],
  );

  // ── Autosave state machine (single instance, owns expectedDocumentVersion) ──
  const autosave = useLessonAutosave({
    topicId: topicId ?? -1,
    lessonId: lessonId ?? -1,
    lifecycleGeneration,
    enabled: !editorReadOnly,
    onSaved: handleAutosaveSaved,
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
        // FIX: explicit user decision ("load server version") — force the
        // apply unconditionally so even byte-identical content replaces the
        // local document reference (the passive apply is content-aware and
        // would otherwise no-op on identical documents).
        applyServerDraftRef.current(draft.documentVersion, draft.content, generation, { force: true });
      } else {
        // Confirmed: current lesson has no draft — explicit "load server
        // version" must replace even a dirty local document.
        useEditorStore.getState().setDocument(emptyDocument(), { force: true });
        autosave.setExpectedVersion(null, capturedLifecycle);
      }
    },
  });
  const { setExpectedVersion, flush: flushDocument, syncServerVersion } = autosave;

  // Ref to track the latest autosave state values.  handleSaveAndExit is an
  // async function that spans multiple renders — reading autosave.lastError /
  // autosave.saveState from the closure after `await flushDocument()` would
  // use stale values from the render when handleSaveAndExit was created.
  // The ref is updated synchronously on every render, so after the await
  // (when React has committed the state updates from setLastError /
  // setSaveState), autosaveRef.current holds the correct values.
  const autosaveRef = useRef(autosave);
  // eslint-disable-next-line react-hooks/refs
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
  // (appliedRef itself is declared above the autosave hook so the own-save
  // handler can sync it; see there.)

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
    if (lessonId == null) {
      return;
    }
    if (appliedRef.current != null && appliedRef.current.lessonId !== lessonId) {
      useEditorStore.getState().reset();
    }
    // Invalidate the markers ONLY on a real lesson change (same criterion as
    // the reset() path above): a StrictMode replay for the same lesson must
    // preserve an already-established marker so LOAD_EFFECT takes the
    // version-match skip branch instead of re-applying. Fresh mounts start
    // with null markers (useRef initial), so first hydration is unaffected.
    if (appliedRef.current?.lessonId !== lessonId) {
      appliedRef.current = null;
      // FIX: clear the per-lesson hydrated marker in the same place — the next
      // FIX: lesson must hydrate from scratch in this instance.
      hydratedRef.current = null;
    }
  }, [lessonId]);

  const applyServerDraft = useCallback(
    (documentVersion: number | null, payload: unknown, generation: number, options?: { force?: boolean }): void => {
      // CRITICAL: lifecycle check BEFORE any store mutation.
      // A stale callback from a previous lifecycle must NEVER write to editorStore.
      // Checking after setDocument() is too late — the damage is already done.
      const capturedLifecycle = { topicId: topicId!, lessonId: lessonId!, generation };
      if (!isCurrentLifecycle(capturedLifecycle)) {
        return;
      }
      const parsed = payloadToDocument(payload);
      if (parsed == null) {
        return;
      }
      // Double-check: the lifecycle may have changed during payloadToDocument
      // (which is synchronous, but defensive programming is warranted here).
      if (!isCurrentLifecycle(capturedLifecycle)) {
        return;
      }
      // Idempotency guard: this exact server version is already applied —
      // re-applying would only rewrite the same refs and re-arm persistence
      // tracking (lastSaved reset) for zero new content. Explicit user loads
      // (conflict resolution, force:true) always go through, even when the
      // server document is content-identical to the current store.
      if (
        options?.force !== true &&
        appliedRef.current?.lessonId === lessonId &&
        appliedRef.current?.documentVersion === documentVersion
      ) {
        return;
      }
      useEditorStore.getState().setDocument(parsed, options?.force === true ? { force: true } : undefined);
      appliedRef.current = { lessonId: lessonId!, documentVersion };
      // FIX: record that this lesson hydrated in this instance (StrictMode-guard fast-path reads it).
      hydratedRef.current = { lessonId: lessonId! };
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
    if (lessonId == null) {
      return;
    }
    // CRITICAL: verify the document belongs to the CURRENT lessonId before
    // applying. The API response LessonDocumentResponseDto contains lessonId;
    // React Query may briefly hold stale data from a previous queryKey during
    // transitions. Checking document.lessonId prevents applying the wrong
    // lesson's content to the editor store.
    const docLessonId = document?.lessonId;
    if (docLessonId != null && docLessonId !== lessonId) {
      return;
    }

    // CRITICAL: skip while the query is still loading (document === undefined).
    // A missing document during loading must NOT be interpreted as "server has
    // no draft" — that would wipe the editor store with emptyDocument().
    if (document === undefined) {
      return;
    }

    const draft = document?.draft ?? null;

    // Capture the CURRENT lifecycle generation.  If the lesson changes before
    // this effect's async results arrive, the lifecycle check will reject the
    // stale call.
    const capturedLifecycle = { topicId: topicId!, lessonId, generation: lifecycleGenerationRef.current };

    // CRITICAL: lifecycle check BEFORE any store mutation.
    // This effect may fire from a stale React Query cache entry.
    // A stale lifecycle must NEVER write to editorStore.
    if (!isCurrentLifecycle(capturedLifecycle)) {
      return;
    }

    // FIX (dead-component guard): never touch the store from an effect whose
    // FIX: instance already started unmounting (late React Query echo racing
    // FIX: a route departure).
    if (!isMountedRef.current) {
      return;
    }

    // FIX: dirty check — never clobber unsaved local edits with a passive server echo.
    // FIX: a background refetch (or a StrictMode replay) may deliver a stale/empty draft
    // FIX: AFTER the user already inserted a block (e.g. a PDF shell: insertBlockAt bumps
    // FIX: revision and sets isDirty). Applying setDocument here would wipe those blocks and
    // FIX: CanvasViewport would then prune their layouts as orphans. Explicit server loads
    // FIX: (conflict resolution via onReloadServer → applyServerDraftRef) bypass this effect
    // FIX: entirely, so an explicit user decision to load the server version still works.
    // FIX: version guard — ignore a server draft that is not newer than what was applied.
    // FIX: both values are read via getState()/ref (no subscription), so no new effect deps
    // FIX: are introduced and no extra re-renders are caused; the dep array stays unchanged.
    const localStore = useEditorStore.getState();
    const localDirty = localStore.isDirty;
    const serverVersion = draft?.documentVersion ?? null;
    const appliedForLesson = appliedRef.current?.lessonId === lessonId ? appliedRef.current : null;
    const appliedVersion = appliedForLesson?.documentVersion ?? null;
    const serverIsStale =
      appliedForLesson != null && serverVersion != null && appliedVersion != null && serverVersion <= appliedVersion;
    // FIX (StrictMode replay fast-path): this lesson already hydrated in this
    // FIX: instance AND the server state still equals what was applied (version
    // FIX: equality required — a genuinely newer draft falls through and applies
    // FIX: normally). This is a strict subset of cases the old version-match
    // FIX: branches already skipped, so behavior is preserved by construction;
    // FIX: replays just exit earlier.
    if (
      hydratedRef.current?.lessonId === lessonId &&
      appliedForLesson != null &&
      serverVersion === appliedVersion &&
      !localDirty
    ) {
      return;
    }
    if (localDirty || serverIsStale) {
      // Version/content split (409 root-cause fix): a stale server echo
      // carries nothing new — skip entirely. A dirty store MUST keep its
      // local content, but the server version is still installed so the
      // pending autosave carries a real expectedDocumentVersion instead of
      // the pre-hydration null. Content, revision and dirty flag untouched.
      if (!serverIsStale) {
        syncServerVersion(serverVersion, capturedLifecycle);
      }
      return;
    }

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
        // FIX: an applied empty document also counts as hydrated for this lesson.
        hydratedRef.current = { lessonId };
        setExpectedVersion(null, capturedLifecycle);
      }
    } else {
      // Own-save echo already applied: nothing to do.
    }
  }, [document, document?.draft, document?.lessonId, lessonId, applyServerDraft, setExpectedVersion, syncServerVersion, isCurrentLifecycle]);

  // read-only binding (archived / no edit permission / no lesson / retell)
  // Retell mode is a presentation on the canvas: while it is active the editor
  // is read-only so hidden blocks render the opaque placeholder and editing
  // interactions (typing, drag, delete, history) are disabled. Exiting restores
  // the canonical editor readonly state.
  useEffect(() => {
    useEditorStore.getState().setReadOnly(editorReadOnly || retellActive);
  }, [editorReadOnly, retellActive]);

  // Retell presentation state is global/transient: leave it when the lesson
  // changes or the editor page unmounts so the next lesson never opens in a
  // stale presentation mode.
  useEffect(() => {
    useRetellModeStore.getState().exit();
  }, [lessonId]);
  useEffect(
    () => () => {
      useRetellModeStore.getState().exit();
    },
    [],
  );

  // purge editor state when leaving the editor context
  // Architecture: do NOT rely on React effect cleanup (StrictMode double-invoke).
  // Instead, reset when we actually leave the editor route or when lesson changes.
  // Lesson change is already handled above; route departure handled here.
  const location = useLocation();
  const prevPathRef = useRef(location.pathname);
  useEffect(() => {
    const prev = prevPathRef.current;
    const curr = location.pathname;
    prevPathRef.current = curr;
    // If we left the lesson edit route for this lesson/topic, reset store
    const isEditorPath = (p: string) => p.includes('/lessons/') && p.endsWith('/edit');
    if (isEditorPath(prev) && !isEditorPath(curr)) {
      useEditorStore.getState().reset();
    }
  }, [location.pathname]);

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
      // In retell presentation mode the canvas is a read-only lesson view.
      readOnly: editorReadOnly || retellActive,
      disabled,
      canEdit,
      canPublish,
      canArchive,
      canRestore,
      canUnpublish: canPublish,
    }),
    [topicId, lessonId, lesson?.title, editorReadOnly, retellActive, disabled, canEdit, canPublish, canArchive, canRestore],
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
          status={publishing.status}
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
          onResetView={requestCanvasViewportReset}
        />
        {/* FIX (remount-loop): the editor surface stays mounted unconditionally —
            Skeleton / not-found are overlays on top. The previous ternary
            (Skeleton ↔ Alert ↔ LessonEditor) unmounted the whole editor
            subtree (CanvasContent, PdfCardState, all nodes incl.
            LessonPdfHost → PDF re-download) on every loading-flag flap. */}
        <Box sx={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          <LessonEditor key={lessonId ?? 'lesson'} />
          {lessonLoading && !hasSeenLesson && (
            <Box
              sx={{ position: 'absolute', inset: 0, p: 4, zIndex: 10, bgcolor: 'background.default' }}
            >
              <Skeleton variant="rounded" height={320} />
            </Box>
          )}
          {!lessonLoading && !hasSeenLesson && lesson == null && (
            <Box
              sx={{ position: 'absolute', inset: 0, p: 3, zIndex: 10, bgcolor: 'background.default' }}
            >
              <Alert severity="warning">Урок не найден</Alert>
            </Box>
          )}
        </Box>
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
