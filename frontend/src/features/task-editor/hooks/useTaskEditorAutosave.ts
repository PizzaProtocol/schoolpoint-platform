import { useCallback, useEffect, useRef } from 'react';
import { useTaskEditorStore } from '../model/editorStore';
import { useShallow } from 'zustand/react/shallow';
import { serializeDocumentToContent } from '../model/contentAdapter';
import { questionsApi } from '../../content-studio/questions/api/questions.api';
import type { CreateQuestionRequest, UpdateQuestionRequest } from '../../content-studio/questions/types/Question';
import { normalizeQuestionSaveError } from '../model/questionSaveErrorMapper';
import type { TranslationKeys } from '../../../shared/i18n/useTranslation';

const AUTOSAVE_DEBOUNCE_MS = 1200;
const SAVE_TIMEOUT_MS = 30_000;

type SerializedInputContent = ReturnType<typeof serializeDocumentToContent>;

export interface UseTaskEditorAutosaveResult {
  /** Force an immediate save. Resolves to `true` on success, `false` on error. */
  flush: () => Promise<boolean>;
  /** Re-schedule the debounce timer (used externally after manual edits). */
  scheduleSave: () => void;
  /** True when the document has been mutated since the last successful save. */
  hasUnsavedChanges: boolean;
  /** Mark the document as clean without saving (discard flow). */
  discardChanges: () => void;
}

export function useTaskEditorAutosave(
  lessonId: number,
  activityId: number,
  translate?: (key: TranslationKeys) => string,
): UseTaskEditorAutosaveResult {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const creatingRef = useRef(false);
  const mountedRef = useRef(true);

  // Monotonically increasing counter. Each save attempt increments it.
  // Used for: timeout abort check and post-response staleness check.
  const saveAttemptRef = useRef(0);

  // AbortController for the current in-flight HTTP request.
  const abortRef = useRef<AbortController | null>(null);

  // Context generation: incremented when lessonId/activityId change or on mount.
  // Prevents stale responses from a previous context from mutating the current state.
  const contextGenerationRef = useRef(0);

  // Serializes save operations: prevents concurrent doRunSave execution.
  // When a save is in-flight, new calls to doRunSave return false immediately,
  // and the next save is triggered via scheduleSave after the current one completes.
  const savingRef = useRef(false);

  // Deduplication: if a save is already in-flight for the same editor context,
  // we may return its promise instead of starting a new HTTP request.
  //
  // Key addition: `snapshotRevision` tracks which revision was serialized.
  // flush() uses this to determine if the in-flight save is stale
  // (i.e., the document has changed since the snapshot was taken).
  //
  // Lifecycle:
  //   SET   — in runSave(), before doRunSave() starts executing
  //   READ  — in runSave() and flush() for deduplication
  //   CLEARED — in runSave() finally block, AFTER promise resolves
  const inFlightRef = useRef<{
    lessonId: number;
    activityId: number;
    questionId: string | null;
    versionId: string | null;
    snapshotRevision: number;
    promise: Promise<boolean>;
  } | null>(null);

  // Store latest scheduleSave in ref so doRunSave can access it without re-creating.
  const scheduleSaveRef = useRef<() => void>(() => {});

  // Set to true when the user discards. Prevents a stale in-flight save response
  // from re-dirtying the document after markClean.
  const discardedRef = useRef(false);

  // ── Context lifecycle ──────────────────────────────────────────────
  // Increment generation on context change so that in-flight saves from
  // a previous context cannot mutate the current state.
  useEffect(() => {
    contextGenerationRef.current += 1;
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
      if (abortRef.current) abortRef.current.abort();
      creatingRef.current = false;
      savingRef.current = false;
      inFlightRef.current = null;
      const st = useTaskEditorStore.getState();
      if (st.saveState === 'saving' || st.saveState === 'creating') {
        useTaskEditorStore.setState({ saveState: 'idle' });
      }
    };
  }, [lessonId, activityId]);

  const doRunSave = useCallback(async (): Promise<boolean> => {
    if (!mountedRef.current) {
      console.log('[TASK AUTOSAVE] EARLY RETURN', { reason: 'not mounted' });
      return false;
    }

    // Prevent concurrent saves. If a save is already running, the caller
    // should schedule a new save after the current one completes.
    if (savingRef.current) {
      console.log('[TASK AUTOSAVE] EARLY RETURN', { reason: 'savingRef is true (concurrent save)' });
      return false;
    }

    // Reset discard flag at the start of each save attempt.
    discardedRef.current = false;

    // ── Capture snapshot ──────────────────────────────────────────────
    // All serialization and request building must use this snapshot,
    // never re-read from store mid-save.
    const state = useTaskEditorStore.getState();
    const { document: doc, saveState, isDirty } = state;

    console.log('[TASK AUTOSAVE] snapshot document', {
      revision: state.revision,
      saveState,
      isDirty,
      title: doc.title,
      titleLength: doc.title.length,
      questionText: doc.questionText,
      questionTextLength: doc.questionText.length,
      questionId: doc.questionId,
      versionId: doc.versionId,
      expectedVersion: doc.expectedVersion,
      nodes: doc.nodes.map((n) => ({
        id: n.id,
        type: n.type,
        ...(n.type === 'INPUT' ? { inputType: n.data.inputType, correctAnswers: n.data.correctAnswers } : {}),
      })),
    });

    if (saveState === 'saving' || saveState === 'creating') {
      console.log('[TASK AUTOSAVE] EARLY RETURN', { reason: 'saveState is saving/creating', saveState });
      return false;
    }
    if (!isDirty) {
      console.log('[TASK AUTOSAVE] EARLY RETURN', { reason: 'isDirty is false' });
      return true;
    }

    const revisionAtStart = state.revision;
    const questionIdAtStart = doc.questionId;
    const versionIdAtStart = doc.versionId;
    const generationAtStart = contextGenerationRef.current;

    const attemptId = ++saveAttemptRef.current;

    // Abort any previous in-flight request.
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    // Mark that a save is in progress.
    savingRef.current = true;

    // Timeout: abort the HTTP request if it takes too long.
    const timeoutId = setTimeout(() => {
      if (saveAttemptRef.current === attemptId) {
        controller.abort();
      }
    }, SAVE_TIMEOUT_MS);

    try {
      if (doc.questionId == null) {
        // ── CREATE path ────────────────────────────────────────────────
        // Validate everything BEFORE setting creating state so that
        // validation failures never leave saveState='creating' or
        // creatingRef=true.
        const title = doc.title.trim();
        const questionText = doc.questionText.trim();

        console.log('[TASK AUTOSAVE] CREATE path', { title, titleEmpty: !title, questionText, questionTextEmpty: !questionText });

        if (!title || !questionText) {
          const reason = !title ? 'title is empty' : 'questionText is empty';
          console.log('[TASK AUTOSAVE] EARLY RETURN', { reason, title, questionText });
          useTaskEditorStore.getState().setSaveState('unsaved');
          useTaskEditorStore.getState().setLastError(
            !title ? 'Укажите название вопроса.' : 'Введите текст задания в настройках вопроса.',
          );
          return false;
        }

        if (creatingRef.current) {
          console.log('[TASK AUTOSAVE] EARLY RETURN', { reason: 'creatingRef is true' });
          return false;
        }

        const content = serializeDocumentToContent(doc);

        // Validate: all inputs must have at least one correct answer
        const hasEmptyCorrectAnswers = content.inputs.some(
          (input) =>
            !input.correctAnswers ||
            input.correctAnswers.length === 0 ||
            input.correctAnswers.every((ans) => !ans || !ans.trim()),
        );
        if (hasEmptyCorrectAnswers) {
          useTaskEditorStore.getState().setSaveState('unsaved');
          useTaskEditorStore.getState().setLastError(
            'Для поля ответа не указан правильный ответ. Укажите правильный ответ в панели справа и повторите сохранение.',
          );
          return false;
        }

        console.log('[TASK AUTOSAVE] serialized content (CREATE)', {
          contentElements: content.content.length,
          inputs: content.inputs.map((inp) => ({
            id: inp.id,
            inputType: inp.inputType,
            correctAnswers: inp.correctAnswers,
          })),
        });

        // All validation passed — now commit to creating state.
        creatingRef.current = true;
        useTaskEditorStore.getState().setLastError(null);
        useTaskEditorStore.getState().setSaveState('creating');

        try {
          const request: CreateQuestionRequest = {
            title,
            questionText,
            explanation: doc.explanation || undefined,
            questionType: 'INPUT',
            difficultyLevel: 2,
            points: 10,
            activityId,
            options: [],
            content,
          };

          console.log('[TASK AUTOSAVE] request', {
            mode: 'CREATE',
            questionId: null,
            versionId: null,
            payload: { inputs: content.inputs, title: request.title, questionText: request.questionText },
          });

          const response = await questionsApi.create(lessonId, activityId, request, {
            signal: controller.signal,
          });

          console.log('[TASK AUTOSAVE] response OK', { mode: 'CREATE', questionId: response.id, versionId: response.currentVersion?.id ?? null });

          // Stale response: a newer save attempt has started. Silently discard.
          if (saveAttemptRef.current !== attemptId) return false;
          if (!mountedRef.current) return false;

          // Context generation check: if the context changed during POST,
          // this response is for a stale editor context.
          if (contextGenerationRef.current !== generationAtStart) {
            creatingRef.current = false;
            useTaskEditorStore.getState().setSaveState('idle');
            return false;
          }

          // Context check: editor must still be on the same question.
          const currentAfterCreate = useTaskEditorStore.getState();
          if (currentAfterCreate.document.questionId !== questionIdAtStart) {
            creatingRef.current = false;
            useTaskEditorStore.getState().setSaveState('idle');
            return false;
          }

          // Revision check: if revision changed during POST, new edits arrived
          // that weren't included in this save.
          const changedDuringSave = currentAfterCreate.revision !== revisionAtStart;

          useTaskEditorStore.getState().updateCreatedQuestion(
            response.id,
            response.currentVersion?.id ?? null,
            response.currentVersion?.version ?? response.version,
          );

          if (changedDuringSave && !discardedRef.current) {
            // Document was mutated while POST was in-flight. The created question
            // exists on backend, but the current document has newer changes.
            useTaskEditorStore.getState().setDirty();
            useTaskEditorStore.getState().setSaveState('unsaved');
            scheduleSaveRef.current();
          } else if (!discardedRef.current) {
            useTaskEditorStore.getState().setSaveState('saved');
          }
          // If discardedRef.current is true: user discarded during POST.
          // markClean already set isDirty=false, saveState='idle'.
          // Don't overwrite that — the stale response is silently ignored.

          creatingRef.current = false;
          return true;
        } catch (err) {
          creatingRef.current = false;

          if (saveAttemptRef.current !== attemptId) return false;
          if (!mountedRef.current) return false;

          if (controller.signal.aborted && err instanceof DOMException && err.name === 'AbortError') {
            // Abort (timeout or discard) is not an error — set idle so the
            // next user edit can re-trigger autosave via the isDirty effect.
            useTaskEditorStore.getState().setSaveState('idle');
            return false;
          }

          useTaskEditorStore.getState().setSaveState('error');
          const errorKey = normalizeQuestionSaveError(err);
          const errorMessage = translate ? translate(errorKey) : err instanceof Error ? err.message : 'Save failed';
          console.log('[TASK AUTOSAVE] SAVE ERROR', {
            mode: 'CREATE',
            errorKey,
            errorMessage,
            rawError: err instanceof Error ? { name: err.name, message: err.message } : String(err),
          });
          useTaskEditorStore.getState().setLastError(errorMessage);
          return false;
        }
      } else {
        // ── UPDATE path ────────────────────────────────────────────────
        if (!doc.versionId) {
          console.log('[TASK AUTOSAVE] EARLY RETURN', { reason: 'UPDATE path: versionId is null' });
          return false;
        }

        // Validate BEFORE setting saving state.
        const content = serializeDocumentToContent(doc);

        // Validate: all inputs must have at least one correct answer
        const hasEmptyCorrectAnswers = content.inputs.some(
          (input) =>
            !input.correctAnswers ||
            input.correctAnswers.length === 0 ||
            input.correctAnswers.every((ans) => !ans || !ans.trim()),
        );
        if (hasEmptyCorrectAnswers) {
          useTaskEditorStore.getState().setSaveState('unsaved');
          useTaskEditorStore.getState().setLastError(
            'Для поля ответа не указан правильный ответ. Укажите правильный ответ в панели справа и повторите сохранение.',
          );
          return false;
        }

        console.log('[TASK AUTOSAVE] serialized content', {
          contentElements: content.content.length,
          inputs: content.inputs.map((inp) => ({
            id: inp.id,
            inputType: inp.inputType,
            correctAnswers: inp.correctAnswers,
          })),
        });

        // All validation passed — now commit to saving state.
        useTaskEditorStore.getState().setSaveState('saving');
        useTaskEditorStore.getState().setLastError(null);

        try {
          const request: UpdateQuestionRequest = {
            title: doc.title.trim(),
            questionText: doc.questionText.trim(),
            explanation: doc.explanation || undefined,
            questionType: 'INPUT',
            difficultyLevel: 2,
            points: 10,
            options: [],
            content,
            expectedVersion: doc.expectedVersion,
          };

          console.log('[TASK AUTOSAVE] request', {
            mode: 'UPDATE',
            questionId: doc.questionId,
            versionId: doc.versionId,
            payload: { inputs: content.inputs, title: request.title, questionText: request.questionText },
          });

          const response = await questionsApi.updateVersion(doc.questionId, doc.versionId, request, {
            signal: controller.signal,
          });

          console.log('[TASK AUTOSAVE] response OK', { mode: 'UPDATE', questionId: doc.questionId, versionId: doc.versionId });

          // Stale response: a newer save attempt has started. Silently discard.
          if (saveAttemptRef.current !== attemptId) return false;
          if (!mountedRef.current) return false;

          // Context generation check: if the context changed during PUT,
          // this response is for a stale editor context.
          if (contextGenerationRef.current !== generationAtStart) {
            useTaskEditorStore.getState().setSaveState('idle');
            return false;
          }

          // Context check: question must not have changed during save.
          const currentAfterPut = useTaskEditorStore.getState();
          if (currentAfterPut.document.questionId !== questionIdAtStart) {
            useTaskEditorStore.getState().setSaveState('idle');
            return false;
          }
          if (currentAfterPut.document.versionId !== versionIdAtStart) {
            useTaskEditorStore.getState().setSaveState('idle');
            return false;
          }

          // Revision check: if revision changed during PUT, new edits arrived
          // that weren't included in this save.
          const changedDuringSave = currentAfterPut.revision !== revisionAtStart;

          useTaskEditorStore.getState().updateExpectedVersion(
            response.currentVersion?.version ?? response.version,
          );

          if (changedDuringSave && !discardedRef.current) {
            // Document was mutated while PUT was in-flight. Don't clear dirty,
            // don't reset revision, schedule a new save for the current state.
            useTaskEditorStore.getState().setDirty();
            useTaskEditorStore.getState().setSaveState('unsaved');
            scheduleSaveRef.current();
          } else if (!discardedRef.current) {
            useTaskEditorStore.getState().setSaveState('saved');
          }
          // If discardedRef.current is true: user discarded during PUT.
          // markClean already set isDirty=false, saveState='idle'.
          // Don't overwrite that — the stale response is silently ignored.

          return true;
        } catch (err) {
          if (saveAttemptRef.current !== attemptId) return false;
          if (!mountedRef.current) return false;

          if (controller.signal.aborted && err instanceof DOMException && err.name === 'AbortError') {
            // Abort (timeout or discard) is not an error — set idle so the
            // next user edit can re-trigger autosave via the isDirty effect.
            useTaskEditorStore.getState().setSaveState('idle');
            return false;
          }

          useTaskEditorStore.getState().setSaveState('error');
          const errorKey = normalizeQuestionSaveError(err);
          const errorMessage = translate ? translate(errorKey) : err instanceof Error ? err.message : 'Save failed';
          console.log('[TASK AUTOSAVE] SAVE ERROR', {
            mode: 'UPDATE',
            errorKey,
            errorMessage,
            rawError: err instanceof Error ? { name: err.name, message: err.message } : String(err),
          });
          useTaskEditorStore.getState().setLastError(errorMessage);
          return false;
        }
      }
    } finally {
      clearTimeout(timeoutId);
      // Only reset savingRef if no newer save has started.
      // If discardChanges was called and a new save already incremented
      // saveAttemptRef, the new save owns savingRef — do not overwrite it.
      if (saveAttemptRef.current === attemptId) {
        savingRef.current = false;
      }
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  }, [lessonId, activityId, translate]);

  const runSave = useCallback(async (): Promise<boolean> => {
    // Deduplication: if a save is already in-flight for the same editor context
    // AND the same revision, return its promise instead of starting a new HTTP request.
    const currentContext = useTaskEditorStore.getState().document;
    const currentRevision = useTaskEditorStore.getState().revision;
    console.log('[TASK AUTOSAVE] runSave called', {
      revision: currentRevision,
      questionId: currentContext.questionId,
      inFlight: inFlightRef.current != null,
    });
    if (inFlightRef.current) {
      if (
        inFlightRef.current.lessonId === lessonId &&
        inFlightRef.current.activityId === activityId &&
        inFlightRef.current.questionId === currentContext.questionId &&
        inFlightRef.current.versionId === currentContext.versionId &&
        inFlightRef.current.snapshotRevision === currentRevision
      ) {
        console.log('[TASK AUTOSAVE] runSave DEDUP — reusing in-flight promise', {
          inFlightRevision: inFlightRef.current.snapshotRevision,
          currentRevision,
        });
        return inFlightRef.current.promise;
      }
      // Different editor context or different revision — discard stale in-flight reference.
      inFlightRef.current = null;
    }

    // Track whether savingRef was already true before calling doRunSave().
    // If it was, doRunSave() will return early (guard) and we must NOT
    // create an inFlightRef entry for a promise that didn't start an HTTP request.
    const wasSaving = savingRef.current;
    const promise = doRunSave();

    // Only create an inFlightRef entry if doRunSave() actually started a real save.
    // After doRunSave() returns (synchronously up to its first await):
    //   - If savingRef changed from false → true: a real HTTP request was started.
    //   - If savingRef stayed false: doRunSave() returned early (guard/validation).
    //   - If savingRef was already true: doRunSave() returned early (guard).
    const isNowSaving = savingRef.current;
    if (isNowSaving && !wasSaving) {
      inFlightRef.current = {
        lessonId,
        activityId,
        questionId: currentContext.questionId,
        versionId: currentContext.versionId,
        snapshotRevision: currentRevision,
        promise,
      };
    }

    try {
      return await promise;
    } finally {
      // Clear inFlightRef ONLY after the promise resolves (= after HTTP response
      // is received and processed) AND it still belongs to this specific promise.
      // Identity check prevents one save from clearing another's entry.
      if (inFlightRef.current?.promise === promise) {
        inFlightRef.current = null;
      }
    }
  }, [doRunSave, lessonId, activityId]);

  const scheduleSave = useCallback(() => {
    console.log('[TASK AUTOSAVE] scheduleSave called');
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      console.log('[TASK AUTOSAVE] debounce fired → runSave');
      runSave();
    }, AUTOSAVE_DEBOUNCE_MS);
  }, [runSave]);

  useEffect(() => {
    scheduleSaveRef.current = scheduleSave;
  }, [scheduleSave]);

  const flush = useCallback(async (): Promise<boolean> => {
    // Cancel any pending debounce timer.
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const currentContext = useTaskEditorStore.getState().document;
    const currentRevision = useTaskEditorStore.getState().revision;

    // Check if there's an in-flight save for the same editor context.
    if (inFlightRef.current) {
      const sameContext =
        inFlightRef.current.lessonId === lessonId &&
        inFlightRef.current.activityId === activityId &&
        inFlightRef.current.questionId === currentContext.questionId &&
        inFlightRef.current.versionId === currentContext.versionId;

      if (sameContext) {
        // If the in-flight save is for the SAME revision, its result is
        // equivalent to saving the current state — return its promise.
        if (inFlightRef.current.snapshotRevision === currentRevision) {
          return inFlightRef.current.promise;
        }

        // The in-flight save is for a STALE revision (document changed since
        // the snapshot was taken). We must wait for it to complete, then
        // save the current state.
        await inFlightRef.current.promise;

        // After the old save completes, save the current state.
        // runSave() will create a new inFlightRef entry if needed.
        return runSave();
      }

      // Different editor context — discard stale in-flight reference.
      inFlightRef.current = null;
    }

    return runSave();
  }, [runSave, lessonId, activityId]);

  const discardChanges = useCallback(() => {
    // 1. Cancel pending debounce timer so it doesn't send a stale snapshot.
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    // 2. Abort any in-flight HTTP request.
    //    The AbortError catch path returns false without mutating store state.
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }

    // 3. Clear deduplication reference so a subsequent save isn't deduplicated
    //    against this now-stale request.
    inFlightRef.current = null;

    // 4. Clear creating flag if a CREATE was in progress.
    creatingRef.current = false;

    // NOTE: Do NOT set savingRef.current = false here. The old doRunSave's
    // finally block owns savingRef reset (guarded by saveAttemptRef check).
    // Setting it here creates a window where a new doRunSave could start
    // while the old doRunSave's catch/finally is still executing, leading to
    // the old finally overwriting the new save's savingRef=true.

    // 5. Signal to the success path that discard happened, so it doesn't
    //    re-dirty the document when the (now-aborted) response arrives.
    discardedRef.current = true;

    // 6. Reset store to clean idle state.
    useTaskEditorStore.getState().markClean();
  }, []);

  const { isDirty, saveState, revision } = useTaskEditorStore(
    useShallow((s) => ({ isDirty: s.isDirty, saveState: s.saveState, revision: s.revision })),
  );

  // DEBUG: log when isDirty transitions false→true to identify the triggering action.
  const prevDirtyRef = useRef(isDirty);
  useEffect(() => {
    if (isDirty && !prevDirtyRef.current) {
      const st = useTaskEditorStore.getState();
      const inputs = st.document.inputs;
      console.log('[QG DEBUG] isDirty became TRUE', {
        revision: st.revision,
        selectedNodeIds: st.selectedNodeIds,
        focusedNodeId: st.focusedNodeId,
        inputs: inputs.map((inp) => ({
          id: inp.id,
          inputType: inp.inputType,
          correctAnswers: inp.correctAnswers,
        })),
      });
    }
    prevDirtyRef.current = isDirty;
  }, [isDirty]);

  const hasUnsavedChanges = isDirty && saveState !== 'saving' && saveState !== 'creating' && saveState !== 'saved';

  // Trigger autosave when document becomes dirty or content changes.
  // Depends on `revision` so that new edits after a failed save re-trigger
  // autosave even when `isDirty` was already true.
  // Does NOT depend on `saveState` to prevent automatic retry loops after errors.
  useEffect(() => {
    console.log('[TASK AUTOSAVE] effect fired', { isDirty, revision, saveState });
    if (isDirty) {
      const current = useTaskEditorStore.getState().saveState;
      if (current !== 'saving' && current !== 'creating') {
        console.log('[TASK AUTOSAVE] scheduling save', { saveState: current, revision });
        useTaskEditorStore.getState().setSaveState('unsaved');
        scheduleSave();
      } else {
        console.log('[TASK AUTOSAVE] skipped — save already in progress', { saveState: current });
      }
    }
  }, [isDirty, revision, scheduleSave]);

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      const state = useTaskEditorStore.getState();
      // Warn if there are unsaved changes OR an in-flight HTTP request.
      // Closing during 'saving'/'creating' would abort the request and lose data.
      if (state.isDirty || state.saveState === 'saving' || state.saveState === 'creating') {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, []);

  return { flush, scheduleSave, hasUnsavedChanges, discardChanges };
}
