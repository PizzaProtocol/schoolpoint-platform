import { useEffect, useLayoutEffect, useState } from 'react';

/**
 * Stable portal container with a physical DOM transplant.
 *
 * WHY THIS EXISTS (verified against the React reconciler, not assumed from
 * component structure): `ReactChildFiber.updatePortal` reuses the existing
 * `HostPortal` fiber ONLY when the new portal element has the same key AND
 * `current.stateNode.containerInfo === portal.containerInfo` (same for
 * `implementation`). ANY change of the container object — inline anchor ↔
 * dock target, old dock div ↔ new dock div — takes the Insert branch: a
 * fresh `HostPortal` fiber with `Placement`, the old fiber goes to deletions,
 * and the ENTIRE subtree below the portal unmounts and remounts from scratch
 * (reducer discarded, `useState` reset, effects re-run, DOM re-created).
 *
 * Consequences of that rule for `LessonPdfHost`:
 * - `createPortal(viewer, expanded ? panelEl : inlineEl)` remounts
 *   `PdfEditorCore` on EVERY expand/collapse (page/zoom/drafts/history lost,
 *   full re-raster) — no matter that there is textually "one createPortal".
 * - The formulation "one createPortal call = one runtime" is therefore FALSE
 *   and must never be used as a guarantee. The identity that matters is the
 *   `HostPortal` FIBER identity, which requires a referentially STABLE
 *   container, not a single call site.
 *
 * This hook provides exactly that: ONE `div` per component instance,
 * created once (`useState` initializer) and passed as the portal container
 * for the whole lifetime, so the reconciler ALWAYS takes the Update branch.
 * The div itself is NOT rendered by React (React never adds/removes/moves
 * it), so moving it between anchors with `appendChild` is invisible to the
 * reconciler: all of React's child operations (`appendChild`/`insertBefore`/
 * `removeChild`) are scoped to the div's own child list and stay correct
 * wherever the div is attached. Expand/collapse/dock/restore change only
 * the div's DOM parent — zero fiber changes, zero remounts.
 *
 * StrictMode safety: the move is idempotent (`parentNode` check), so
 * double-invoked effects are no-ops; the unmount cleanup detaches the div
 * (React already emptied it by then) so no detached node leaks.
 *
 * @param target Anchor the box should currently live in (`null` = stay
 * detached until a target appears; the portal content mounts into the
 * detached box meanwhile and becomes visible on the first transplant).
 */
export function useStablePortalBox(target: HTMLElement | null): HTMLDivElement {
  const [box] = useState<HTMLDivElement>(() => {
    const el = document.createElement('div');
    el.setAttribute('data-testid', 'lesson-pdf-portal-box');
    // Layout-transparent: the viewer participates in the anchor's layout
    // exactly as if it were the anchor's direct child.
    el.style.display = 'contents';
    return el;
  });

  // Pre-paint move: the viewer never flashes in the wrong anchor.
  useLayoutEffect(() => {
    if (target != null && box.parentNode !== target) {
      target.appendChild(box);
    }
  }, [box, target]);

  useEffect(() => {
    return () => {
      box.remove();
    };
  }, [box]);

  return box;
}
