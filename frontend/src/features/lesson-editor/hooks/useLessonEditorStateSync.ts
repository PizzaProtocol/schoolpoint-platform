import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { lessonEditorStateApi } from '../api/lessonEditorStateApi';
import { lessonEditorStateKeys } from '../api/lessonEditorStateKeys';
import type { LessonEditorStateDto, LessonEditorStateUpdateDto } from '../api/lessonEditorStateDto';
import { usePdfPanelStore } from '../model/pdfPanelStore';
import type { DocumentPanelKind } from '../model/pdfPanelStore';

/**
 * Server sync for the unified document panel (PDF + EPUB, per-user editor state).
 *
 * Source of truth: `lesson_editor_state` on the backend (owned by
 * (user, lesson), readable cross-device). The panel store is the optimistic
 * local mirror — `open()`/`close()`/`setEpubLocation()` apply instantly so
 * the panel moves without waiting for the network.
 *
 * Protocol:
 * - Server → store: the GET value is applied once per lesson, unless the
 *   user already toggled locally (local input is newer than any server
 *   snapshot and always wins). Legacy rows (no kind + pdf id) open as PDF;
 *   EPUB rows open with their kind and saved progress.
 * - Store → server: every structural change (open/close/kind switch) is PUT
 *   immediately through a single promise chain per mount, so rapid toggles
 *   reach the server in order and the final value is always the last
 *   requested one. Responses never write back into the store (local is the
 *   truth while the session lives).
 * - Reading-progress changes (`epubLocation` only) are debounced
 *   (`EPUB_LOCATION_DEBOUNCE_MS`): a `relocated` event fires on every page
 *   turn and must not produce a PUT storm. Structural changes flush any
 *   pending progress PUT first (order preserved).
 * - PDF-only states keep the legacy PUT body (`{ expandedPdfBlockId }` —
 *   byte-identical to the pre-EPUB client, served by the backend legacy
 *   path which also clears the EPUB side). EPUB states use the generalized
 *   body (kind + both ids + progress). Closing from any state sends the
 *   legacy null body (clears both sides server-side).
 * - Failures surface as `syncError` in the panel store (rendered by
 *   `PdfPanelDock`); the next toggle clears it and retries with the latest
 *   value. Nothing here touches `editorStore`: no `revision` bump, no
 *   document autosave, no version churn, no 409 surface.
 *
 * The query never refetches mid-session (`staleTime: Infinity`, no
 * window-focus refetch): another device's newer value must not yank the
 * open panel under the user's hands — it is picked up on the next mount.
 */

/** Debounce for personal EPUB progress PUTs (page turns must not storm). */
export const EPUB_LOCATION_DEBOUNCE_MS = 1500;

interface PanelSnapshot {
  kind: DocumentPanelKind | null;
  pdfId: string | null;
  epubId: string | null;
  location: string | null;
}

function snapshotOf(state: {
  expandedBlockId: string | null;
  expandedBlockKind: DocumentPanelKind | null;
  epubLocation: string | null;
}): PanelSnapshot {
  if (state.expandedBlockId == null) {
    return { kind: null, pdfId: null, epubId: null, location: null };
  }
  if (state.expandedBlockKind === 'EPUB') {
    return { kind: 'EPUB', pdfId: null, epubId: state.expandedBlockId, location: state.epubLocation };
  }
  return { kind: 'PDF', pdfId: state.expandedBlockId, epubId: null, location: null };
}

function snapshotKey(snapshot: PanelSnapshot): string {
  return `${snapshot.kind ?? ''}|${snapshot.pdfId ?? ''}|${snapshot.epubId ?? ''}|${snapshot.location ?? ''}`;
}

function structuralKey(snapshot: PanelSnapshot): string {
  return `${snapshot.kind ?? ''}|${snapshot.pdfId ?? ''}|${snapshot.epubId ?? ''}`;
}

function bodyOf(snapshot: PanelSnapshot): LessonEditorStateUpdateDto {
  if (snapshot.kind === 'EPUB') {
    return {
      expandedPdfBlockId: null,
      expandedBlockKind: 'EPUB',
      expandedEpubBlockId: snapshot.epubId,
      epubLocation: snapshot.location,
    };
  }
  // Legacy body for PDF/closed states (backend legacy path, byte-identical
  // to the pre-EPUB client; also clears the EPUB side server-side).
  return { expandedPdfBlockId: snapshot.pdfId };
}

function snapshotOfDto(dto: LessonEditorStateDto): PanelSnapshot {
  const kind = dto.expandedBlockKind === 'EPUB' || dto.expandedBlockKind === 'PDF' ? dto.expandedBlockKind : null;
  if (kind === 'EPUB' && dto.expandedEpubBlockId != null) {
    return { kind: 'EPUB', pdfId: null, epubId: dto.expandedEpubBlockId, location: dto.epubLocation ?? null };
  }
  // Legacy row (kind null) reads through the pdf column, exactly as before.
  const pdfId = dto.expandedPdfBlockId;
  if (pdfId != null) {
    return { kind: 'PDF', pdfId, epubId: null, location: null };
  }
  return { kind: null, pdfId: null, epubId: null, location: null };
}

export function useLessonEditorStateSync({
  topicId,
  lessonId,
  enabled = true,
}: {
  topicId: number;
  lessonId: number;
  enabled?: boolean;
}): void {
  const ready = enabled && topicId > 0 && lessonId > 0;
  const { data } = useQuery({
    queryKey: lessonEditorStateKeys.state(topicId, lessonId),
    queryFn: () => lessonEditorStateApi.getState(topicId, lessonId),
    enabled: ready,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

  // True once the user toggled the panel this mount: from then on server
  // snapshots (including a slow initial GET resolving after the toggle) must
  // not override the newer local intent.
  const userTouchedRef = useRef(false);
  // Last value known to be accepted for persistence: store changes equal to
  // it need no PUT (covers the server-apply echo and repeat renders).
  const lastPushedRef = useRef<string | undefined>(undefined);
  // Structural part of the last push: location-only changes debounce,
  // structural changes flush + push immediately.
  const lastStructuralRef = useRef<string | undefined>(undefined);
  // Single PUT chain: preserves toggle order across rapid presses.
  const tailRef = useRef<Promise<void>>(Promise.resolve());
  // Pending debounced progress push (cleared on flush/unmount/lesson change).
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // True while the server-apply effect writes the store: subscription PUTs
  // are suppressed (the value just came FROM the server).
  const applyingServerRef = useRef(false);

  // Server → store (once per lesson unless locally touched).
  useEffect(() => {
    if (!ready || data === undefined) return;
    if (userTouchedRef.current) return;
    const snapshot = snapshotOfDto(data);
    const store = usePdfPanelStore.getState();
    applyingServerRef.current = true;
    try {
      if (snapshot.kind === 'EPUB' && snapshot.epubId != null) {
        if (store.expandedBlockId !== snapshot.epubId || store.expandedBlockKind !== 'EPUB') {
          store.open(snapshot.epubId, 'EPUB');
        }
        if (store.epubLocation !== snapshot.location) {
          store.setEpubLocation(snapshot.location);
        }
      } else if (snapshot.kind === 'PDF' && snapshot.pdfId != null) {
        if (store.expandedBlockId !== snapshot.pdfId || store.expandedBlockKind !== 'PDF') {
          store.open(snapshot.pdfId);
        }
      } else if (store.expandedBlockId != null) {
        store.close();
      }
    } finally {
      applyingServerRef.current = false;
    }
    lastPushedRef.current = snapshotKey(snapshot);
    lastStructuralRef.current = structuralKey(snapshot);
  }, [ready, data]);

  // Store → server (chained, last-wins, local is truth).
  useEffect(() => {
    if (!ready) return;
    const flushDebounced = (): void => {
      if (debounceTimerRef.current != null) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
    const enqueuePut = (body: LessonEditorStateUpdateDto): void => {
      usePdfPanelStore.getState().setSyncError(null);
      const run = tailRef.current.then(() =>
        lessonEditorStateApi.saveState(topicId, lessonId, body).then(
          () => undefined,
          () => {
            usePdfPanelStore
              .getState()
              .setSyncError('Не удалось сохранить состояние панели. Будет повторено при следующем изменении.');
          },
        ),
      );
      tailRef.current = run;
    };
    const unsubscribe = usePdfPanelStore.subscribe((state) => {
      if (applyingServerRef.current) return;
      const snapshot = snapshotOf(state);
      const key = snapshotKey(snapshot);
      if (key === lastPushedRef.current) return;
      userTouchedRef.current = true;
      const structural = structuralKey(snapshot);
      if (structural !== lastStructuralRef.current) {
        // Structural change (open/close/kind/document switch): flush any
        // pending progress push (order preserved) and PUT immediately.
        flushDebounced();
        lastPushedRef.current = key;
        lastStructuralRef.current = structural;
        enqueuePut(bodyOf(snapshot));
        return;
      }
      // Location-only change: debounce (page turns must not storm).
      lastPushedRef.current = key;
      flushDebounced();
      const body = bodyOf(snapshot);
      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null;
        enqueuePut(body);
      }, EPUB_LOCATION_DEBOUNCE_MS);
    });
    return () => {
      flushDebounced();
      unsubscribe();
    };
  }, [ready, topicId, lessonId]);
}
