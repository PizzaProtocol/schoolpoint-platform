import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useStore } from 'zustand';
import { ConflictError } from '../../../shared/api/errors/ConflictError';
import { ApiError } from '../../../shared/api/errors/ApiError';
import { API_ENDPOINTS } from '../../../shared/api/endpoints';
import { API_CONFIG } from '../../../shared/api/client/apiConfig';
import { authStorageService } from '../../../shared/services/auth';
import { useContextStore } from '../../../shared/context/context.store';
import { lessonDocumentApi } from '../api/lessonDocumentApi';
import { lessonDocumentKeys } from '../api/lessonDocumentKeys';
import { documentToPayload } from '../model/adapters';
import { useEditorStore } from '../model/editorStore';

/**
 * Autosave state machine (single writer for documentVersion).
 *
 * Every user mutation (revision bump) schedules a debounced PUT (1200 ms).
 * On success the returned draft version becomes the new `expected`; a 409
 * pauses autosave until the user resolves the conflict (Load server version
 * | Keep my changes — keep-mine only re-arms expected and retries, never
 * overrides silently).
 *
 * Lifecycle identity:
 *   Every async operation captures { lessonId, generation } at start and
 *   checks it after every await.  A stale lifecycle never mutates the
 *   current one.  The generation counter increments on each lesson change,
 *   making identity checks immune to closure staleness.
 *
 * Ownership contract:
 *   This hook owns ONLY the persistence pipeline (debounce → PUT → cache sync).
 *   It does NOT own editorStore lifecycle: no reset(), no hydration, no
 *   document content decisions.  The page component (LessonEditorPage) is
 *   the single owner of editorStore reset, hydration, and appliedRef.
 *
 * Loss protection (single saveDraft path, no parallel writers):
 * - flush() reuses the request in flight instead of sending a second PUT;
 * - edits made while a save is in flight re-arm a follow-up save on success;
 * - SPA navigation is blocked while hasUnsavedChanges (see the page guard);
 * - beforeunload only prevents silent loss; a best-effort keepalive PUT is a
 *   last-resort fallback, autosave remains the primary mechanism.
 */

export type SaveState =
  | 'idle'       // fresh load, nothing to save
  | 'unsaved'    // debounce window
  | 'saving'     // PUT in flight
  | 'saved'      // persisted
  | 'error'      // retryable save failure
  | 'conflict';  // 409 — awaiting user decision

export const AUTOSAVE_DEBOUNCE_MS = 1200;

/** keepalive requests are capped (~64 KiB) — larger payloads stay with autosave. */
const KEEPALIVE_MAX_BODY_BYTES = 60_000;

export interface ConflictInfo {
  /** Server draft version fetched via GET after the 409 (null = unknown). */
  serverDocumentVersion: number | null;
}

export interface LessonAutosaveSavedInfo {
  topicId: number;
  lessonId: number;
  generation: number;
  documentVersion: number | null;
}

export interface UseLessonAutosaveOptions {
  topicId: number;
  lessonId: number;
  /** The current lifecycle generation, owned by the page component.
   *  Autosave uses this for lifecycle identity checks — it does NOT maintain
   *  its own generation counter.  This ensures a single source of truth.
   *  Optional for backwards compatibility with tests; defaults to 0. */
  lifecycleGeneration?: number;
  enabled?: boolean;
  onReloadServer?: () => void;
  /** Fired once per successful PUT (2xx), before the response is written to
   *  the React Query cache.  Lets the page mark the saved version as already
   *  applied, so the hydration effect does not clobber local-only state
   *  (e.g. a fresh IMAGE shell omitted from the payload as backend-invalid)
   *  with the own-save server echo.  Optional; defaults to no-op. */
  onSaved?: (info: LessonAutosaveSavedInfo) => void;
}

export interface UseLessonAutosaveResult {
  saveState: SaveState;
  /** True when the current revision is not yet confirmed by the server. */
  hasUnsavedChanges: boolean;
  lastError: string | null;
  conflict: ConflictInfo | null;
  /** When the latest successful save happened (null before the first save). */
  lastSavedAt: Date | null;
  /** Force an immediate save (publish/header/exit). Resolves true when the
   *  document is persisted through the current revision. */
  flush(): Promise<boolean>;
  retrySave(): void;
  /** User chose "keep my changes": re-arm the save against the server version. */
  resolveKeepMine(): void;
  /** User chose "load server version": swap local doc for server's (page handles it). */
  resolveLoadServer(): void;
  /** Accept externally-programmed expected version (after load).
   *  capturedLifecycle must be the currentLifecycleRef.current at call time —
   *  a stale lifecycle (from a previous lesson or generation) is rejected. */
  setExpectedVersion(version: number | null, capturedLifecycle: { topicId: number; lessonId: number; generation: number }): void;
  /** Version-only synchronization (dirty-skip hydration, Keep Mine recovery).
   *  Installs the server version WITHOUT touching local content, revision,
   *  or the saved baseline: pending local edits stay pending and will be
   *  sent with the installed version. Marks initial hydration complete. */
  syncServerVersion(version: number | null, capturedLifecycle: { topicId: number; lessonId: number; generation: number }): void;  /** Mark the current state as synced without saving (explicit discard). */
  discardChanges(): void;
}

export function useLessonAutosave({ topicId, lessonId, lifecycleGeneration = 0, enabled = true, onReloadServer, onSaved }: UseLessonAutosaveOptions): UseLessonAutosaveResult {
  const queryClient = useQueryClient();
  const revision = useStore(useEditorStore, (s) => s.revision);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<ConflictInfo | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  // Counter bump re-arms the debounce effect after a save completed with
  // newer edits pending (no runSave ⇄ scheduleSave cycle).
  const [followUpSave, setFollowUpSave] = useState(0);

  // ── Lifecycle identity ────────────────────────────────────────────────
  // Atomic lifecycle snapshot — both lessonId and generation are captured
  // together during render.  This prevents stale callbacks from mixing an
  // old closure lessonId with a current-ref generation (false identity).
  // Updated synchronously in the render body (not in any effect) so there
  // is NEVER a window where the snapshot is stale.
  const currentLifecycleRef = useRef<{ topicId: number; lessonId: number; generation: number }>({
    topicId,
    lessonId,
    generation: lifecycleGeneration,
  });
  // eslint-disable-next-line react-hooks/refs -- intentional: sync ref in render to avoid stale closure window
  currentLifecycleRef.current = { topicId, lessonId, generation: lifecycleGeneration };

  // Tracks previous lessonId for lesson-change detection in the effect below.
  const lessonIdRef = useRef(lessonId);
  const expectedVersionRef = useRef<number | null>(null);
  // ── Initial-hydration gate ──────────────────────────────────────────────
  // false until the server version state is known for the current lifecycle:
  // setExpectedVersion / syncServerVersion (hydration, explicit server load,
  // confirmed no-draft) or a successful save flips it. While false, no draft
  // PUT may go out — an edit made before hydration must wait for the version
  // instead of sending expectedDocumentVersion=null against an existing
  // draft (409 root cause). `null` stays valid ONLY as "hydration completed
  // + no draft", never as "hydration pending" — hence an explicit flag
  // rather than a null-check on the ref.
  const hydrationReadyRef = useRef(false);
  const lastSavedRevisionRef = useRef(-1);
  const revisionRef = useRef(revision);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef<{ topicId: number; lessonId: number; generation: number; promise: Promise<boolean> } | null>(null);
  const unmountedRef = useRef(false);
  const onReloadServerRef = useRef(onReloadServer);
  const saveStateRef = useRef<SaveState>(saveState);
  // Ref mirror of `conflict` so stable callbacks (syncServerVersion) can read
  // it without re-creating on every dialog open/close.
  const conflictRef = useRef<ConflictInfo | null>(null);

  // Tracks the currentLifecycleRef.current.generation value from the PREVIOUS render.
  // The debounce effect compares this against the current generation to
  // detect a lesson transition.  This works because currentLifecycleRef
  // is updated DURING the same render, but prevGenerationRef still holds
  // the value from the previous render — so the mismatch is visible.
  const prevGenerationRef = useRef(0);

  /** Check whether a captured lifecycle still matches the current one. */
  const isCurrentLifecycle = useCallback(
    (captured: { topicId: number; lessonId: number; generation: number }) => {
      const current = currentLifecycleRef.current;
      return (
        current.topicId === captured.topicId &&
        current.lessonId === captured.lessonId &&
        current.generation === captured.generation
      );
    },
    [],
  );

  // ── Synchronous ref update ─────────────────────────────────────────────
  // Update onReloadServerRef synchronously in the render body so that
  // resolveLoadServer always sees the latest callback.  Using useEffect
  // creates a window where the ref is stale between render and effect execution.
  // eslint-disable-next-line react-hooks/refs -- intentional: sync ref in render to avoid stale callback window
  onReloadServerRef.current = onReloadServer;

  // Same stale-callback protection for onSaved: runSave may complete long
  // after the render that scheduled it; the ref always holds the latest
  // page handler without changing runSave's identity.
  const onSavedRef = useRef(onSaved);
  // eslint-disable-next-line react-hooks/refs -- intentional: sync ref in render to avoid stale callback window
  onSavedRef.current = onSaved;

  // ── Lesson identity change detection ─────────────────────────────────────
  // When the user navigates between lessons, React reuses the hook instance.
  // Detect the change via a ref and reset ALL autosave state so stale data
  // from the previous lesson never leaks into the new one.
  // NOTE: editorStore.reset() is NOT called here — the page component
  // (LessonEditorPage) owns the store lifecycle: reset, hydration, and
  // appliedRef management.  Autosave only clears its own tracking state.
  // NOTE: currentLifecycleRef is updated synchronously in the render body
  // — no separate bump needed here.
  useEffect(() => {
    const prev = lessonIdRef.current;
    lessonIdRef.current = lessonId;
    if (prev !== lessonId) {
      // Cancel pending debounce timer
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      // Discard in-flight PUT (it belongs to the old lesson)
      inFlightRef.current = null;
      // Reset all version tracking refs
      expectedVersionRef.current = null;
      hydrationReadyRef.current = false;
      lastSavedRevisionRef.current = -1;
      // Reset all UI state
      setSaveState('idle');
      setHasUnsavedChanges(false);
      setLastError(null);
      setConflict(null);
      setLastSavedAt(null);
    }
  }, [lessonId]);

  useEffect(() => {
    revisionRef.current = revision;
  }, [revision]);

  useEffect(() => {
    saveStateRef.current = saveState;
  }, [saveState]);

  useEffect(() => {
    conflictRef.current = conflict;
  }, [conflict]);

  const runSave = useCallback(async (forceLifecycle?: { topicId: number; lessonId: number; generation: number }): Promise<boolean> => {
    if (!enabled || unmountedRef.current) return false;
    // Capture the FULL lifecycle identity atomically.  When called from a
    // timer/flush the caller passes the lifecycle that was captured at
    // scheduling time; otherwise we snapshot the current render's lifecycle.
    // NEVER mix closure-lessonId with ref-generation — that creates a false
    // identity after navigation.
    const capturedLifecycle = forceLifecycle ?? currentLifecycleRef.current;
    // EARLY EXIT: before ANY state access or mutation.
    if (!isCurrentLifecycle(capturedLifecycle)) return false;
    // HYDRATION GATE: before hydration completes the server version state is
    // unknown — sending a PUT now would carry expectedDocumentVersion=null
    // against a possibly existing draft (409). Callers (debounce, flush,
    // unmount, keepalive) simply observe `false`; becoming-ready re-arms
    // through syncServerVersion/setExpectedVersion below.
    if (!hydrationReadyRef.current) return false;
    const state = useEditorStore.getState();
    const document = state.document;
    const capturedRevision = state.revision;

    // Sync revisionRef synchronously so that flush()'s completion check
    // (lastSavedRevisionRef >= revisionRef) uses the same revision that this
    // save captured.  Without this, a debounce-save that completes between
    // two renders leaves revisionRef stale — flush() then sees
    // lastSavedRevisionRef > revisionRef and returns false despite a
    // successful save.
    revisionRef.current = capturedRevision;

    // Already persisted through the latest revision → nothing to send.
    if (lastSavedRevisionRef.current >= capturedRevision) return true;

    // Never auto-create a draft for a document the user has not touched
    // (empty blocks + no server draft yet).
    if (
      document.blocks.length === 0 &&
      expectedVersionRef.current === null &&
      saveStateRef.current !== 'saved'
    ) {
      lastSavedRevisionRef.current = capturedRevision;
      setHasUnsavedChanges(false);
      setSaveState('saved');
      return true;
    }

    // Reuse the request in flight ONLY if it belongs to the SAME lifecycle.
    // A save for lesson 403 generation 1 must never be returned as the result
    // for lesson 404 (or lesson 403 generation 2).
    if (
      inFlightRef.current != null &&
      inFlightRef.current.topicId === capturedLifecycle.topicId &&
      inFlightRef.current.lessonId === capturedLifecycle.lessonId &&
      inFlightRef.current.generation === capturedLifecycle.generation
    ) {
      // When reusing the in-flight promise, catch rejections so that
      // lastError and saveState are updated.  Without this, a failed
      // in-flight save propagates the rejection to flush() without
      // setting lastError — handleSaveAndExit then shows the generic
      // fallback message instead of the actual error.
      return inFlightRef.current.promise.catch((error: unknown) => {
        if (!isCurrentLifecycle(capturedLifecycle)) return false;
        if (error instanceof ConflictError) {
          setSaveState('conflict');
          setConflict({ serverDocumentVersion: null });
          return false;
        }
        const message =
          error instanceof ApiError
            ? error.message
            : 'Не удалось сохранить изменения. Проверьте соединение.';
        setSaveState('error');
        setLastError(message);
        return false;
      });
    }

    const promise = (async (): Promise<boolean> => {
      // Lifecycle check before touching save state.
      if (!isCurrentLifecycle(capturedLifecycle)) return false;
      setSaveState('saving');
      // Lifecycle check before PUT.
      if (!isCurrentLifecycle(capturedLifecycle)) return false;
      try {
        const payload = documentToPayload(document);
        const response = await lessonDocumentApi.saveDraft(capturedLifecycle.topicId, capturedLifecycle.lessonId, {
          expectedDocumentVersion: expectedVersionRef.current,
          content: payload,
        });
        // Lifecycle identity guard: if the user navigated away while the PUT
        // was in flight, discard the result — the new lesson's autosave
        // owns the state now.
        if (!isCurrentLifecycle(capturedLifecycle)) return false;
        expectedVersionRef.current = response.draft?.documentVersion ?? null;
        hydrationReadyRef.current = true;
        lastSavedRevisionRef.current = capturedRevision;
        setLastError(null);
        setConflict(null);
        setLastSavedAt(new Date());
        // Mark the saved version as already applied BEFORE it lands in the
        // query cache: the page hydration effect reacts to the cache change
        // and would otherwise replace the local document with this own-save
        // echo — deleting local-only state the payload legitimately omits
        // (fresh IMAGE shell without assetId, see documentToPayload).
        onSavedRef.current?.({ ...capturedLifecycle, documentVersion: expectedVersionRef.current });
        // CRITICAL: write the PUT response into the React Query cache so that
        // SPA re-entry within staleTime reads the latest persisted document
        // instead of the stale initial GET. Use capturedLifecycle (not the
        // closure lessonId) to avoid stale-closure writes to the wrong key.
        // This is a UI optimization — the authoritative source remains
        // PostgreSQL, and a fresh GET will always return the true state.
        queryClient.setQueryData(lessonDocumentKeys.document(capturedLifecycle.topicId, capturedLifecycle.lessonId), response);
        // Edits that landed while the request was in flight must not be lost:
        // re-arm the debounce effect so they reach the server too.
        const latest = useEditorStore.getState().revision;
        if (latest > capturedRevision) {
          setHasUnsavedChanges(true);
          setSaveState('unsaved');
          setFollowUpSave((n) => n + 1);
        } else {
          setHasUnsavedChanges(false);
          setSaveState('saved');
          // The store content just reached the server — clear the dirty flag
          // so the hydration guard stops treating the own-save echo as a
          // threat. ONLY when the payload covered the whole store document:
          // asset-less IMAGE/AUDIO/PDF shells are legitimately omitted from
          // the wire (documentToPayload) and stay server-unknown, so a doc
          // holding them must remain dirty to keep its passive-hydration
          // protection (and the onSaved/appliedRef echo-skip still guards the
          // own-save case). markClean is a strict no-op when already clean.
          if (payload.blocks.length === document.blocks.length) {
            useEditorStore.getState().markClean();
          }
        }
        return true;
      } catch (error) {
        // Lifecycle identity guard for errors too: a 409 for the old lesson
        // should not put the new lesson into conflict state.
        if (!isCurrentLifecycle(capturedLifecycle)) return false;
        if (error instanceof ConflictError) {
          setSaveState('conflict');
          setConflict({ serverDocumentVersion: null });
          try {
            const server = await lessonDocumentApi.getDocument(capturedLifecycle.topicId, capturedLifecycle.lessonId);
            if (isCurrentLifecycle(capturedLifecycle)) {
              setConflict({ serverDocumentVersion: server.draft?.documentVersion ?? null });
            }
          } catch {
            /* keep unknown-version state */
          }
          return false;
        }
        const message =
          error instanceof ApiError
            ? error.message
            : 'Не удалось сохранить изменения. Проверьте соединение.';
        setSaveState('error');
        setLastError(message);
        return false;
      }
    })();

    inFlightRef.current = { ...capturedLifecycle, promise };
    try {
      return await promise;
    } finally {
      // Only clear inFlightRef if it still belongs to this lifecycle.
      // A new lesson may have already set its own in-flight request.
      if (
        inFlightRef.current != null &&
        inFlightRef.current.topicId === capturedLifecycle.topicId &&
        inFlightRef.current.lessonId === capturedLifecycle.lessonId &&
        inFlightRef.current.generation === capturedLifecycle.generation
      ) {
        inFlightRef.current = null;
      }
    }
  }, [enabled, queryClient, isCurrentLifecycle]);

  const scheduleSave = useCallback(
    (delay: number): void => {
      if (timerRef.current) clearTimeout(timerRef.current);
      // Capture lifecycle atomically at scheduling time.  The timer fires
      // asynchronously — by then currentLifecycleRef may point to a new
      // lesson.  Passing the captured lifecycle to runSave prevents the
      // stale timer from acting on the wrong lesson.
      const capturedLifecycle = currentLifecycleRef.current;
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        void runSave(capturedLifecycle);
      }, delay);
    },
    [runSave],
  );

  // Debounce trigger on user mutations.
  //
  // CRITICAL: lesson transition detection.
  //
  // When the lesson changes, currentLifecycleRef is updated synchronously
  // during render.  On the next render prevGenerationRef still holds the
  // old generation — the debounce effect detects the mismatch and skips
  // scheduling.  On the FOLLOWING render the values match and scheduling
  // proceeds normally (with revision = 0 after the store reset).
  useEffect(() => {
    const justChangedLifecycle = prevGenerationRef.current !== currentLifecycleRef.current.generation;
    if (revision == null || revision < 0) return;
    // Fresh mount with an untouched document (no edits yet): stay idle.
    if (revision === 0) return;
    if (!enabled) return;
    // After a lifecycle change, the revision visible here may belong to the
    // previous lesson before the store reset propagates — skip this render.
    if (justChangedLifecycle) {
      prevGenerationRef.current = currentLifecycleRef.current.generation;
      return;
    }
    if (lastSavedRevisionRef.current >= revision) {
      setSaveState('saved');
      setHasUnsavedChanges(false);
      return;
    }
    if (conflict) return; // paused during conflict
    // HYDRATION GATE: an edit made before the server version state is known
    // is honestly reported as unsaved, but no PUT is scheduled — the pending
    // revision will be picked up once hydration completes (syncServerVersion
    // / setExpectedVersion re-arm below) instead of going out with null.
    if (!hydrationReadyRef.current) {
      setHasUnsavedChanges(true);
      setSaveState('unsaved');
      return;
    }
    setHasUnsavedChanges(true);
    setSaveState('unsaved');
    scheduleSave(AUTOSAVE_DEBOUNCE_MS);
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [revision, conflict, scheduleSave, enabled, followUpSave, lessonId]);

  // (re)mount so React StrictMode's mount → unmount → remount cycle does not
  // permanently disable autosave. runSave is invoked BEFORE unmountedRef is
  // flipped: it serializes the payload synchronously, so the PUT still goes
  // out even though the component is being torn down.
  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      // Lifecycle identity guard: only flush if this is still the current
      // lifecycle.  currentLifecycleRef is read at unmount time — if the
      // user navigated, the page already bumped the generation, and
      // isCurrentLifecycle will return false.
      const lifecycle = currentLifecycleRef.current;
      if (isCurrentLifecycle(lifecycle)) {
        const state = useEditorStore.getState();
        if (state.revision > 0 && lastSavedRevisionRef.current < state.revision) {
          void runSave(lifecycle);
        }
      }
      unmountedRef.current = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount/unmount only
  }, []);

  // Best-effort last snapshot when the tab is closed / reloaded. This is a
  // fallback only: the primary mechanism is autosave + the navigation guard.
  //
  // INVARIANT: lifecycle + document must be captured atomically — from the
  // same Zustand getState() call.  A separate read of lifecycleRef then
  // state could yield lifecycle 404 + document 403 if a store reset
  // happened in between.
  //
  // NOTE: EditorDocument does not carry lessonId (it is content-only).
  // Within a single synchronous block the store cannot change, so the
  // document and lifecycle are consistent by construction.
  const sendBeaconKeepalive = useCallback((): void => {
    const capturedLifecycle = currentLifecycleRef.current;
    const state = useEditorStore.getState();
    const capturedDocument = state.document;
    if (!hydrationReadyRef.current) return;
    if (lastSavedRevisionRef.current >= state.revision) return;
    const body = JSON.stringify({
      expectedDocumentVersion: expectedVersionRef.current,
      content: documentToPayload(capturedDocument),
    });
    if (body.length > KEEPALIVE_MAX_BODY_BYTES) return;
    const token = authStorageService.getAccessToken();
    const schoolId = useContextStore.getState().execution.school?.id;
    try {
      void fetch(`${API_CONFIG.baseURL}${API_ENDPOINTS.content.lessonDocument(capturedLifecycle.topicId, capturedLifecycle.lessonId)}`, {
        method: 'PUT',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(schoolId != null ? { 'X-School-Id': String(schoolId) } : {}),
        },
        body,
      }).catch(() => {
        /* best-effort fallback only */
      });
    } catch {
      /* best-effort fallback only */
    }
  }, []);

  // Browser close / reload: prompt instead of silently losing changes.
  useEffect(() => {
    if (!enabled) return;
    const handler = (event: BeforeUnloadEvent): void => {
      if (lastSavedRevisionRef.current >= useEditorStore.getState().revision) return;
      event.preventDefault();
      event.returnValue = '';
      sendBeaconKeepalive();
    };
    window.addEventListener('beforeunload', handler);
    return () => {
      window.removeEventListener('beforeunload', handler);
    };
  }, [enabled, sendBeaconKeepalive]);

  const retry = useCallback((): void => {
    setLastError(null);
    scheduleSave(0);
  }, [scheduleSave]);

  const flush = useCallback(async (): Promise<boolean> => {
    // Capture lifecycle at call time — flush may be called from a dialog or
    // exit handler; by the time the inner loop resolves, the lesson may
    // have changed.  The captured lifecycle is threaded through every
    // runSave call so stale iterations are rejected immediately.
    const capturedLifecycle = currentLifecycleRef.current;
    const capturedRevision = revisionRef.current;
    // Loop: a save that was already in flight may cover only an older
    // revision; runSave re-arms a follow-up save in that case, so await it
    // too. Edits cannot happen while the caller awaits (dialog blocks UI).
    for (let attempt = 0; attempt < 5; attempt += 1) {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      const ok = await runSave(capturedLifecycle);
      if (!ok) return false;
      if (lastSavedRevisionRef.current >= capturedRevision) return true;
    }
    return false;
  }, [runSave]);

  // Version-only synchronization: installs the server version WITHOUT
  // touching local content, revision, or the saved baseline. Used when the
  // server content must NOT be applied (dirty-skip hydration, Keep Mine
  // recovery): pending local revisions stay pending and the next autosave
  // carries the installed version. Also completes initial hydration.
  const syncServerVersion = useCallback((version: number | null, capturedLifecycle: { topicId: number; lessonId: number; generation: number }): void => {
    if (!isCurrentLifecycle(capturedLifecycle)) return;
    expectedVersionRef.current = version;
    hydrationReadyRef.current = true;
    if (!enabled || conflictRef.current != null) return;
    if (useEditorStore.getState().revision <= lastSavedRevisionRef.current) return;
    setHasUnsavedChanges(true);
    setSaveState('unsaved');
    scheduleSave(AUTOSAVE_DEBOUNCE_MS);
  }, [enabled, isCurrentLifecycle, scheduleSave]);

  const resolveKeepMine = useCallback((): void => {
    // Keep Mine = persist the LOCAL content on top of the CURRENT server
    // version. The ref may hold null (never hydrated) or a stale version —
    // reusing either would 409 again. Fetch the fresh document through the
    // existing GET (no new endpoint), install ONLY its version (never its
    // content over the dirty store), then re-arm the debounce. A GET failure
    // is not a successful sync: the conflict stays open for retry.
    const capturedLifecycle = currentLifecycleRef.current;
    void (async (): Promise<void> => {
      try {
        const server = await lessonDocumentApi.getDocument(capturedLifecycle.topicId, capturedLifecycle.lessonId);
        if (!isCurrentLifecycle(capturedLifecycle)) return;
        syncServerVersion(server.draft?.documentVersion ?? null, capturedLifecycle);
        setConflict(null);
      } catch {
        if (!isCurrentLifecycle(capturedLifecycle)) return;
        setConflict((prev) => prev ?? { serverDocumentVersion: null });
        setSaveState('conflict');
      }
    })();
  }, [isCurrentLifecycle, syncServerVersion]);

  const resolveLoadServer = useCallback((): void => {
    setConflict(null);
    setSaveState('saved');
    onReloadServerRef.current?.();
  }, []);


  const setExpectedVersion = useCallback((version: number | null, capturedLifecycle: { topicId: number; lessonId: number; generation: number }): void => {
    // Lifecycle identity guard: reject calls from a previous lifecycle.
    // Uses the atomic currentLifecycleRef snapshot — both lessonId and
    // generation are checked against the same captured snapshot.
    // NEVER mix closure-lessonId with ref-generation.
    if (!isCurrentLifecycle(capturedLifecycle)) return;
    expectedVersionRef.current = version;
    hydrationReadyRef.current = true;
    // Hydration baseline: the caller has just REPLACED the local document with
    // the server snapshot (applyServerDraft), so the current revision is
    // persisted by construction — there is nothing to re-PUT. Marking it as
    // saved prevents the armed debounce (lastSaved=0 < revision) from sending
    // a redundant PUT of byte-identical content that only churns the server
    // version (633 → 634 → …) and re-triggers the hydration effect.
    // Edits made AFTER this call bump the revision past the baseline and
    // trigger a normal save, so nothing is ever swallowed: the only
    // server-unknown bytes are payload-omitted shells (IMAGE/AUDIO/PDF without
    // assetId), which must never be PUT back. Conflict force-reload is covered
    // by the same reasoning — the user explicitly chose the server version.
    lastSavedRevisionRef.current = useEditorStore.getState().revision;
    setSaveState('saved');
    setHasUnsavedChanges(false);
    setLastError(null);
  }, [isCurrentLifecycle]);

  const discardChanges = useCallback((): void => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    lastSavedRevisionRef.current = revisionRef.current;
    setSaveState('idle');
    setHasUnsavedChanges(false);
    setLastError(null);
    setConflict(null);
  }, []);

  return {
    saveState,
    hasUnsavedChanges,
    lastError,
    conflict,
    lastSavedAt,
    retrySave: retry,
    resolveKeepMine,
    resolveLoadServer,
    setExpectedVersion,
    syncServerVersion,
    discardChanges,
    flush,
  };
}
