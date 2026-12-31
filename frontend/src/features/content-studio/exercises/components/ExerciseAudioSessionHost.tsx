import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ExerciseAudioPlaybackPanel } from './ExerciseAudioPlaybackPanel';

/**
 * Data-attribute of the transplant target rendered by
 * `InteractivePdfFullscreenEditor`. The session box is moved there while the
 * fullscreen dialog of the same exercise document is open.
 */
export const EXERCISE_AUDIO_FULLSCREEN_TARGET_ATTR = 'data-exercise-audio-fullscreen-target';

/**
 * Single long-lived owner of the Exercise audio panel for one interactive-PDF
 * card.
 *
 * Problem: `InteractivePdfCard` (inline/overlay) and
 * `InteractivePdfFullscreenEditor` (MUI fullscreen Dialog) are different
 * mount locations. Mounting players in both would create two active MSE
 * transports per track and remounting on every fullscreen transition would
 * stop playback and lose position.
 *
 * Solution (same transplant precedent as `LessonPdfHost.useStablePortalBox`):
 * exactly ONE panel instance lives in a DOM container created once for the
 * host lifetime (`display: contents`, layout-transparent, never rendered by
 * React itself). Entering fullscreen only `appendChild`-moves that container
 * into the dialog target pre-paint; exiting moves it back to the card anchor.
 * React tree position never changes, so players, transports, playback state,
 * position and buffer survive the transition with zero re-downloads.
 *
 * The card stays mounted while the dialog overlays it, so the host never
 * unmounts across the transition. If the fullscreen target is absent (preview
 * trees without the portal) or occupied by another card of the same document,
 * the box deterministically stays in the card anchor.
 */
export function ExerciseAudioSessionHost({
  exerciseId,
  documentId,
  transplantActive,
}: {
  exerciseId: number;
  /** PDF exercise document shown by the owning card; `null` disables transplant. */
  documentId: string | null;
  /** True while the fullscreen dialog of this exact document is open. */
  transplantActive: boolean;
}): React.JSX.Element {
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  if (boxRef.current == null && typeof document !== 'undefined') {
    const box = document.createElement('div');
    box.setAttribute('data-exercise-audio-session', `${exerciseId}:${documentId ?? 'no-doc'}`);
    box.style.display = 'contents';
    boxRef.current = box;
  }

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;

    const parkInAnchor = () => {
      const anchor = anchorRef.current;
      if (anchor && box.parentNode !== anchor) anchor.appendChild(box);
    };

    const tryTransplant = (): boolean => {
      if (!transplantActive || documentId == null) return false;
      const target = document.querySelector(`[${EXERCISE_AUDIO_FULLSCREEN_TARGET_ATTR}]`);
      if (target && (target.firstChild == null || target.firstChild === box)) {
        if (box.parentNode !== target) target.appendChild(box);
        return true;
      }
      return false;
    };

    if (tryTransplant()) return;

    // Target missing or owned by another card of the same document:
    // stay parked in the card anchor (still mounted, playback continues).
    parkInAnchor();

    if (!transplantActive || documentId == null) return;

    // MUI Dialog may append its portal container after this layout effect runs
    // (the fullscreen target is then not yet in the document). Watch for the
    // target to appear and move the same container once it does — no remount.
    let observer: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
      observer = new MutationObserver(() => {
        if (tryTransplant()) {
          observer?.disconnect();
          observer = null;
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
    return () => {
      observer?.disconnect();
    };
  }, [transplantActive, exerciseId, documentId]);

  useEffect(
    () => () => {
      boxRef.current?.remove();
      boxRef.current = null;
    },
    [],
  );

  return (
    <div ref={anchorRef} data-exercise-audio-anchor={`${exerciseId}:${documentId ?? 'no-doc'}`}>
      {boxRef.current != null
        ? createPortal(<ExerciseAudioPlaybackPanel exerciseId={exerciseId} />, boxRef.current)
        : null}
    </div>
  );
}
