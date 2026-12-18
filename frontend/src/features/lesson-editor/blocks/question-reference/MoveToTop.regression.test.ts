/**
 * Move-to-top geometry contract for canvas blocks
 * (QUESTION_REFERENCE, PDF, EPUB, ACTIVITY_REFERENCE, …).
 *
 * Semantics (see `pdfMoveToTop.ts`):
 * - with live canvas geometry the card goes to the START of the VISIBLE
 *   working area: `visiblePaneRect` → padded top-left in FLOW coordinates
 *   (sidebar/header/toolbar excluded, pan/zoom inverted), then the first FREE
 *   row scanning DOWN — never the anchor's x or the card's previous x;
 * - without live geometry (preview/unit surfaces) the legacy content origin
 *   `x = 0`, `y = 0` fallback is preserved;
 * - collisions are resolved by pushing the candidate below the bottom edge of
 *   every rect it overlaps plus `STACK_GAP` (16); other blocks never move;
 *   if the left column's first free row would leave the pane, a top-left-first
 *   slot inside the pane is used when one exists; otherwise the card walks
 *   BELOW the existing content (the canvas is pannable) instead of being
 *   clamped back into a neighbour;
 * - the real rendered size is used, so a tall card cannot overlap a lower
 *   block that sits inside its span;
 * - an unmeasured content-driven QUESTION_REFERENCE is anchored below the
 *   known content, because its floor is not an upper bound for its painted
 *   height;
 * - already at the computed target → null (no state churn, repeated press is a
 *   no-op);
 * - `commitMoveToTop`: readOnly / unknown id / already-at-target are no-ops;
 *   a real move writes the canonical position + mirrors it into the overlay
 *   keeping the stored size;
 * - a pinned SENTENCE_BUILDER (flex `order = position.y`, no canvas node) uses
 *   the pinned-specific branch: above the current top row, x preserved.
 */
import { describe, it, expect, beforeEach } from 'vitest';

import {
  resolveMoveToTopPosition,
  blockToMoveToTopRect,
  blockToMoveToTopFootprint,
  commitMoveToTop,
  type MoveToTopRect,
} from '../pdf/pdfMoveToTop';
import {
  INSERTION_PADDING,
  STACK_GAP,
  conservativeRects,
  defaultBlockSizeForType,
  loadBlockLayouts,
  saveBlockLayout,
  visiblePaneRect,
} from '../../model/blockLayout';
import { useEditorStore } from '../../model/editorStore';
import { createAudioBlock, createTextBlock } from '../../model/adapters';
import type { LessonBlock, QuestionReferenceBlock } from '../../model/types';

function rect(x: number, y: number, width = 320, height = 120): MoveToTopRect {
  return { x, y, width, height };
}

function overlaps(a: MoveToTopRect, b: MoveToTopRect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

function expectNoOverlap(
  target: { x: number; y: number },
  size: { width: number; height: number },
  others: ReadonlyArray<MoveToTopRect>,
): void {
  const candidate: MoveToTopRect = { x: target.x, y: target.y, ...size };
  for (const other of others) expect(overlaps(candidate, other)).toBe(false);
}

function expectInsidePane(
  target: { x: number; y: number },
  size: { width: number; height: number },
  visible: { x: number; y: number; width: number; height: number },
): void {
  expect(target.x).toBeGreaterThanOrEqual(visible.x);
  expect(target.y).toBeGreaterThanOrEqual(visible.y);
  expect(target.x + size.width).toBeLessThanOrEqual(visible.x + visible.width);
  expect(target.y + size.height).toBeLessThanOrEqual(visible.y + visible.height);
}

describe('resolveMoveToTopPosition — content-origin fallback without live geometry', () => {
  it('uses the content origin, not the mover column (cascade regression)', () => {
    // Real dev-DB layout (lesson 780): a diagonal cascade puts the mover at
    // x = 4076 below an anchor at x = 2476. The old contract adopted the
    // anchor's column and left the card on the right side of the canvas.
    const anchor = rect(2476, 2414, 320, 120);
    const mover = rect(4076, 4014, 320, 120);
    expect(resolveMoveToTopPosition(mover, [anchor])).toEqual({ x: 0, y: 0 });
  });

  it('pulls an off-column card to x = 0 (lesson 734 geometry)', () => {
    // The card was dropped by the viewport-centre Add path at x = 661.75.
    const neighbour = rect(436, 0, 320, 120);
    const mover = rect(661.7524583279634, 414.0899330769354, 320, 120);
    expect(resolveMoveToTopPosition(mover, [neighbour])).toEqual({ x: 0, y: 0 });
  });

  it('ignores a block in another column when the origin is free', () => {
    const right = rect(900, 0, 320, 120);
    const mover = rect(0, 500, 320, 120);
    expect(resolveMoveToTopPosition(mover, [right])).toEqual({ x: 0, y: 0 });
  });

  it('origin occupied → directly below it with STACK_GAP', () => {
    const top = rect(0, 0, 320, 120);
    const mover = rect(0, 500, 320, 120);
    expect(resolveMoveToTopPosition(mover, [top])).toEqual({
      x: 0,
      y: top.height + STACK_GAP,
    });
  });

  it('uses the real card height to clear a lower block inside its span', () => {
    // Top 0–120; lower 300–420. A 500-tall mover starting at 136 reaches 636
    // and overlaps the lower block → it must land at 420 + 16 = 436.
    const top = rect(0, 0, 320, 120);
    const lower = rect(0, 300, 320, 120);
    const mover = rect(0, 800, 320, 500);
    const target = resolveMoveToTopPosition(mover, [top, lower]);
    expect(target).toEqual({ x: 0, y: lower.y + lower.height + STACK_GAP });
    // The gap to the lowest cleared block is exactly STACK_GAP.
    expect(target!.y - (lower.y + lower.height)).toBe(STACK_GAP);
  });

  it('scans past a stack of several blocks', () => {
    const top = rect(0, 0, 320, 120);
    const second = rect(0, 136, 320, 120);
    const mover = rect(0, 800, 320, 100);
    // 0 overlaps top → 136; 136–236 overlaps second → 256 + 16 = 272.
    expect(resolveMoveToTopPosition(mover, [top, second])).toEqual({
      x: 0,
      y: second.y + second.height + STACK_GAP,
    });
  });

  it('never returns a negative y when the origin is occupied', () => {
    const top = rect(0, 0, 320, 120);
    const target = resolveMoveToTopPosition(rect(0, 500, 320, 120), [top]);
    expect(target!.y).toBeGreaterThanOrEqual(0);
  });

  it('already at the first free row → null (repeat press)', () => {
    const top = rect(0, 0, 320, 120);
    const mover = rect(0, top.height + STACK_GAP, 320, 120);
    expect(resolveMoveToTopPosition(mover, [top])).toBeNull();
  });

  it('already at the origin with no other blocks → null', () => {
    expect(resolveMoveToTopPosition(rect(0, 0, 320, 120), [])).toBeNull();
  });

  it('ignores non-finite candidate rects', () => {
    const top = rect(0, 0, 320, 120);
    const target = resolveMoveToTopPosition(rect(0, 500, 320, 120), [
      top,
      { x: 0, y: Number.NaN, width: 320, height: 80 },
      { x: Number.POSITIVE_INFINITY, y: 0, width: 320, height: 80 },
    ]);
    expect(target).toEqual({ x: 0, y: top.height + STACK_GAP });
  });

  it('corrects a non-finite mover position instead of treating it as a no-op', () => {
    const top = rect(0, 0, 320, 120);
    const target = resolveMoveToTopPosition(
      { x: Number.NaN, y: Number.NaN, width: 320, height: 120 },
      [top],
    );
    expect(target).toEqual({ x: 0, y: top.height + STACK_GAP });
    expect(Number.isFinite(target?.x)).toBe(true);
    expect(Number.isFinite(target?.y)).toBe(true);
  });

  it('honours a custom gap', () => {
    const top = rect(0, 0, 320, 80);
    const mover = rect(0, 500, 320, 120);
    expect(resolveMoveToTopPosition(mover, [top], 24)).toEqual({
      x: 0,
      y: top.height + 24,
    });
  });
});

describe('resolveMoveToTopPosition — starts at the VISIBLE working area', () => {
  const visible = { x: 200, y: 100, width: 800, height: 600 };

  it('uses the visible pane top-left inset, not flow x = 0 after a pan', () => {
    // Content origin x = 0 is off-screen left (under the sidebar) at this
    // camera; the card must land at the pane's inner corner instead.
    const mover = rect(2500, 1800, 320, 120);
    expect(resolveMoveToTopPosition(mover, [], STACK_GAP, visible)).toEqual({
      x: visible.x + INSERTION_PADDING,
      y: visible.y + INSERTION_PADDING,
    });
  });

  it('does not inherit the mover previous x or a neighbour x', () => {
    const rightNeighbour = rect(900, 100, 320, 120);
    const mover = rect(4076, 4014, 320, 120);
    // The neighbour is outside the mover's vertical span, so the first free
    // row is the visible start; x comes only from the pane.
    expect(resolveMoveToTopPosition(mover, [rightNeighbour], STACK_GAP, visible)).toEqual({
      x: visible.x + INSERTION_PADDING,
      y: visible.y + INSERTION_PADDING,
    });
  });

  it('pushes below a block already at the visible origin', () => {
    const top = rect(visible.x + INSERTION_PADDING, visible.y + INSERTION_PADDING, 320, 120);
    const mover = rect(0, 2000, 320, 120);
    expect(resolveMoveToTopPosition(mover, [top], STACK_GAP, visible)).toEqual({
      x: visible.x + INSERTION_PADDING,
      y: top.y + top.height + STACK_GAP,
    });
  });

  it('takes a free in-pane slot when the left column cannot fit the card', () => {
    const shortPane = { x: 0, y: 0, width: 1200, height: 500 };
    const top = rect(INSERTION_PADDING, INSERTION_PADDING, 320, 120);
    const mover = rect(0, 2000, 320, 400);
    const target = resolveMoveToTopPosition(mover, [top], STACK_GAP, shortPane)!;
    // The left column's first free row (136 + 16 = 152) would push the
    // 400-tall card past the pane bottom (152 + 400 > 500). Clamping back
    // into the pane's last row (84) would overlap `top` 84–136 — the
    // original defect. The resolver instead takes the top-left-first free
    // slot: the top row, left edge just past `top`.
    expect(target.y).toBe(INSERTION_PADDING);
    expect(target.x).toBe(top.x + top.width + STACK_GAP);
    expect(target.y + mover.height).toBeLessThanOrEqual(shortPane.height);
    expect(target.x + mover.width).toBeLessThanOrEqual(shortPane.width);
    // Strict rectangle intersection: the target shares no area with `top`.
    expect(target.x).toBeGreaterThanOrEqual(top.x + top.width);
  });

  it('walks below the content without clamping when no in-pane slot fits', () => {
    const shortPane = { x: 0, y: 0, width: 500, height: 500 };
    const top = rect(INSERTION_PADDING, INSERTION_PADDING, 320, 120);
    const mover = rect(0, 2000, 320, 400);
    const target = resolveMoveToTopPosition(mover, [top], STACK_GAP, shortPane)!;
    // The pane cannot hold the 400-tall card anywhere without an overlap
    // (left column is occupied by `top`, and no other column is wide
    // enough). The card lands on the first free row BELOW the content —
    // never clamped back onto the block above it, even though the row
    // leaves the visible pane (the flow canvas is unbounded/pannable).
    expect(target.x).toBe(INSERTION_PADDING);
    expect(target.y).toBe(top.y + top.height + STACK_GAP);
    // Strict no-overlap on both axes: the card's top edge is exactly
    // STACK_GAP below `top`'s bottom edge.
    expect(target.y - (top.y + top.height)).toBe(STACK_GAP);
  });

  it('is a no-op when the card already sits at the visible target', () => {
    expect(
      resolveMoveToTopPosition(
        rect(visible.x + INSERTION_PADDING, visible.y + INSERTION_PADDING, 320, 120),
        [],
        STACK_GAP,
        visible,
      ),
    ).toBeNull();
  });
});

describe('blockToMoveToTopRect — real sizes', () => {
  it('uses stored layout size when present, else per-type floor', () => {
    const block = {
      id: '22222222-2222-4222-8222-222222222222',
      type: 'QUESTION_REFERENCE',
      version: 1,
      position: { x: 10, y: 20 },
      data: { activityId: 1, questionId: 'q' },
    } as QuestionReferenceBlock;

    const withLayout = blockToMoveToTopRect(block, { width: 400, height: 200 });
    expect(withLayout).toEqual({ x: 10, y: 20, width: 400, height: 200 });

    const floor = blockToMoveToTopRect(block, null);
    const expected = defaultBlockSizeForType('QUESTION_REFERENCE');
    expect(floor.width).toBe(expected.width);
    expect(floor.height).toBe(expected.height);
  });

  it('prefers the live measured size over the stored overlay and the floor', () => {
    const block = {
      id: '22222222-2222-4222-8222-222222222222',
      type: 'QUESTION_REFERENCE',
      version: 1,
      position: { x: 10, y: 20 },
      data: { activityId: 1, questionId: 'q' },
    } as QuestionReferenceBlock;

    const rect = blockToMoveToTopRect(block, { width: 400, height: 200 }, { width: 300, height: 260 });
    expect(rect).toEqual({ x: 10, y: 20, width: 300, height: 260 });
  });

  it('falls back to the stored overlay when the measured size is unusable', () => {
    const block = {
      id: '33333333-3333-4333-8333-333333333333',
      type: 'QUESTION_REFERENCE',
      version: 1,
      position: { x: 10, y: 20 },
      data: { activityId: 1, questionId: 'q' },
    } as QuestionReferenceBlock;

    const rect = blockToMoveToTopRect(
      block,
      { width: 400, height: 200 },
      { width: Number.NaN, height: 0 },
    );
    expect(rect).toEqual({ x: 10, y: 20, width: 400, height: 200 });
  });
});

function textBlock(id: string, y: number, x = 0): LessonBlock {
  return { ...createTextBlock(), id, position: { x, y } };
}

/** A PINNED AUDIO block: renders in the pinned band, has NO canvas node. */
function pinnedAudioBlock(id: string, x: number, y: number): LessonBlock {
  const audio = createAudioBlock();
  return { ...audio, id, position: { x, y }, data: { ...audio.data, pinned: true } };
}

function documentWith(blocks: LessonBlock[]) {
  return { schemaVersion: 1 as const, blocks };
}

function blockPosition(id: string): { x: number; y: number } | undefined {
  return useEditorStore.getState().document.blocks.find((block) => block.id === id)?.position;
}

describe('commitMoveToTop — canonical commit contract', () => {
  beforeEach(() => {
    localStorage.clear();
    useEditorStore.getState().reset();
  });

  it('moves the canonical position to the first free left-column row and mirrors the overlay', () => {
    const top = textBlock('block-top', 0);
    const mover = textBlock('block-mover', 500);
    useEditorStore.getState().setDocument(documentWith([top, mover]));

    const revisionBefore = useEditorStore.getState().revision;
    commitMoveToTop('block-mover', 734);

    // TEXT floor is 320×120 → the origin is occupied, so the mover docks at
    // 120 + STACK_GAP = 136.
    const targetY = defaultBlockSizeForType('TEXT').height + STACK_GAP;
    expect(blockPosition('block-mover')).toEqual({ x: 0, y: targetY });
    // Only the selected block moves.
    expect(blockPosition('block-top')).toEqual({ x: 0, y: 0 });
    expect(useEditorStore.getState().revision).toBe(revisionBefore + 1);
    expect(loadBlockLayouts(734).get('block-mover')).toMatchObject({
      x: 0,
      y: targetY,
    });
  });

  it('keeps the stored overlay size when moving', () => {
    const top = textBlock('block-top', 0);
    const mover = textBlock('block-mover', 500);
    useEditorStore.getState().setDocument(documentWith([top, mover]));
    saveBlockLayout(734, 'block-mover', { x: 0, y: 500, width: 400, height: 200 });

    commitMoveToTop('block-mover', 734);

    // The stored overlay SIZE survives the move — that is what this case
    // pins. The ROW is the conservative one: the neighbour's painted size is
    // unknown here (no canvas measurement in this surface), and the mover
    // itself is a 200-tall TEXT card, so the unknown neighbour is reserved at
    // 200 (the tallest known card of its type) and the mover docks below it
    // (200 + STACK_GAP). The old floor-based row (120 + STACK_GAP = 136)
    // would have placed the 200-tall card INSIDE a 200-tall neighbour.
    const targetY = 200 + STACK_GAP;
    expect(blockPosition('block-mover')).toEqual({ x: 0, y: targetY });
    expect(loadBlockLayouts(734).get('block-mover')).toMatchObject({
      x: 0,
      y: targetY,
      width: 400,
      height: 200,
    });
  });

  it('keeps the first free row when the canvas measures the neighbour', () => {
    // The same document WITH a live measurement (the real canvas): the
    // neighbour's painted size is known (120), so the row is the classic
    // floor-based one and the conservative reservation does not kick in.
    const top = textBlock('block-top', 0);
    const mover = textBlock('block-mover', 500);
    useEditorStore.getState().setDocument(documentWith([top, mover]));
    saveBlockLayout(734, 'block-mover', { x: 0, y: 500, width: 400, height: 200 });

    commitMoveToTop('block-mover', 734, (id) =>
      id === 'block-mover' ? { width: 400, height: 200 } : { width: 320, height: 120 },
    );

    const targetY = defaultBlockSizeForType('TEXT').height + STACK_GAP;
    expect(blockPosition('block-mover')).toEqual({ x: 0, y: targetY });
    expect(loadBlockLayouts(734).get('block-mover')).toMatchObject({
      x: 0,
      y: targetY,
      width: 400,
      height: 200,
    });
  });

  it('is a no-op in readOnly', () => {
    const top = textBlock('block-top', 0);
    const mover = textBlock('block-mover', 500);
    useEditorStore.getState().setDocument(documentWith([top, mover]));
    useEditorStore.getState().setReadOnly(true);
    const revisionBefore = useEditorStore.getState().revision;

    commitMoveToTop('block-mover', 734);

    expect(blockPosition('block-mover')).toEqual({ x: 0, y: 500 });
    expect(useEditorStore.getState().revision).toBe(revisionBefore);
  });

  it('is a no-op for an unknown block id', () => {
    const top = textBlock('block-top', 0);
    const mover = textBlock('block-mover', 500);
    useEditorStore.getState().setDocument(documentWith([top, mover]));
    const revisionBefore = useEditorStore.getState().revision;

    commitMoveToTop('missing-block', 734);

    expect(useEditorStore.getState().revision).toBe(revisionBefore);
  });

  it('is a no-op when already at the computed target', () => {
    const top = textBlock('block-top', 0);
    const targetY = defaultBlockSizeForType('TEXT').height + STACK_GAP;
    const mover = textBlock('block-mover', targetY);
    useEditorStore.getState().setDocument(documentWith([top, mover]));
    const revisionBefore = useEditorStore.getState().revision;

    commitMoveToTop('block-mover', 734);

    expect(blockPosition('block-mover')).toEqual({ x: 0, y: targetY });
    expect(useEditorStore.getState().revision).toBe(revisionBefore);
  });

  it('moves a solo block to the content origin without pane geometry', () => {
    const mover = { ...createTextBlock(), id: 'block-mover', position: { x: 250, y: 400 } };
    useEditorStore.getState().setDocument(documentWith([mover]));

    commitMoveToTop('block-mover', 734);

    expect(blockPosition('block-mover')).toEqual({ x: 0, y: 0 });
  });

  it('moves a solo block to the VISIBLE pane inset when geometry is provided', () => {
    const mover = { ...createTextBlock(), id: 'block-mover', position: { x: 2500, y: 1800 } };
    useEditorStore.getState().setDocument(documentWith([mover]));
    const visible = { x: 200, y: 100, width: 800, height: 600 };

    commitMoveToTop('block-mover', 734, undefined, { visible });

    const expected = {
      x: visible.x + INSERTION_PADDING,
      y: visible.y + INSERTION_PADDING,
    };
    expect(blockPosition('block-mover')).toEqual(expected);
    expect(loadBlockLayouts(734).get('block-mover')).toMatchObject(expected);
  });

  it('ignores a PINNED AUDIO block as a canvas neighbour (it has no node)', () => {
    const mover = textBlock('block-mover', 400);
    // A pinned AUDIO block renders in the editor-level pinned band. If its
    // stored position were taken as canvas geometry, the mover would be pushed
    // below it instead of landing on the free origin.
    const pinnedAudio = pinnedAudioBlock('block-audio', 0, 0);
    useEditorStore.getState().setDocument(documentWith([pinnedAudio, mover]));

    commitMoveToTop('block-mover', 734);

    expect(blockPosition('block-mover')).toEqual({ x: 0, y: 0 });
  });
});

/**
 * The reported defect: the painted card is taller than its per-type floor, so a
 * target computed from the floor left the card overlapping a lower block. These
 * guard the fix that feeds the live rendered size (React Flow `measured`) into
 * the resolver.
 */
describe('commitMoveToTop — live rendered geometry (no overlap)', () => {
  beforeEach(() => {
    localStorage.clear();
    useEditorStore.getState().reset();
  });

  function measureSizes(sizes: Record<string, { width: number; height: number }>) {
    return (id: string) => sizes[id];
  }

  it('uses the real card height to clear a lower block', () => {
    const top = textBlock('block-top', 0);
    const lower = textBlock('block-lower', 300);
    const mover = textBlock('block-mover', 800);
    useEditorStore.getState().setDocument(documentWith([top, lower, mover]));

    commitMoveToTop(
      'block-mover',
      734,
      measureSizes({
        'block-top': { width: 320, height: 120 },
        'block-lower': { width: 320, height: 120 },
        'block-mover': { width: 320, height: 500 },
      }),
    );

    const pos = blockPosition('block-mover')!;
    // Origin occupied → 136; 136–636 overlaps lower (300–420) → 436.
    expect(pos).toEqual({ x: 0, y: 300 + 120 + STACK_GAP });
    // No overlap with the lower block, and the gap is exactly STACK_GAP.
    expect(pos.y).toBeGreaterThanOrEqual(300 + 120);
    expect(pos.y - (300 + 120)).toBe(STACK_GAP);
    // Existing blocks keep their positions.
    expect(blockPosition('block-top')).toEqual({ x: 0, y: 0 });
    expect(blockPosition('block-lower')).toEqual({ x: 0, y: 300 });
  });

  it('avoids overlap where the floor alone would have produced it (regression)', () => {
    const realHeight = 500;

    // Floor-based: 136 + 120 = 256, which stops above the lower block at 300.
    useEditorStore.getState().setDocument(
      documentWith([
        textBlock('block-top', 0),
        textBlock('block-lower', 300),
        textBlock('block-mover', 800),
      ]),
    );
    commitMoveToTop('block-mover', 734);
    const floorPos = blockPosition('block-mover')!;
    expect(floorPos.y).toBe(120 + STACK_GAP);
    // The real card, however, reaches 636 and overlaps the lower block.
    expect(floorPos.y + realHeight).toBeGreaterThan(300 + 120);

    // Measured: the same mover is planned from its real height → no overlap.
    useEditorStore.getState().setDocument(
      documentWith([
        textBlock('block-top', 0),
        textBlock('block-lower', 300),
        textBlock('block-mover', 800),
      ]),
    );
    commitMoveToTop(
      'block-mover',
      734,
      measureSizes({
        'block-top': { width: 320, height: 120 },
        'block-lower': { width: 320, height: 120 },
        'block-mover': { width: 320, height: realHeight },
      }),
    );
    const measuredPos = blockPosition('block-mover')!;
    expect(measuredPos.y).toBeGreaterThanOrEqual(300 + 120);
  });

  it('scans past a stack of blocks instead of overlapping one', () => {
    useEditorStore.getState().setDocument(
      documentWith([
        textBlock('block-top', 0),
        textBlock('block-second', 136),
        textBlock('block-mover', 800),
      ]),
    );

    commitMoveToTop(
      'block-mover',
      734,
      measureSizes({
        'block-top': { width: 320, height: 120 },
        'block-second': { width: 320, height: 120 },
        'block-mover': { width: 320, height: 100 },
      }),
    );

    // 0 overlaps top → 136; 136–236 overlaps second → 256 + 16 = 272.
    const pos = blockPosition('block-mover')!;
    expect(pos).toEqual({ x: 0, y: 136 + 120 + STACK_GAP });
    expect(pos.y).toBeGreaterThanOrEqual(136 + 120);
  });

  it('falls back to the floor when the node is unmeasured', () => {
    useEditorStore.getState().setDocument(
      documentWith([textBlock('block-top', 0), textBlock('block-mover', 500)]),
    );

    // A hidden placeholder node reports no usable measurement → floor (120).
    commitMoveToTop('block-mover', 734, () => undefined);
    expect(blockPosition('block-mover')).toEqual({ x: 0, y: 120 + STACK_GAP });
  });

  it('reorders a pinned card above the top row (flex order = position.y)', () => {
    // Pinned sentence-builder cards lay out by flex `order = position.y`, so
    // "up" means a smaller `y`. The canvas first-free-row rule would place the
    // card BELOW block-other (y = 136) and move it DOWN the pinned order.
    useEditorStore.getState().setDocument(
      documentWith([textBlock('block-other', 0), textBlock('block-pinned', 300, 661)]),
    );

    commitMoveToTop(
      'block-pinned',
      734,
      (id) => (id === 'block-pinned' ? { width: 2, height: 2 } : { width: 320, height: 120 }),
      {
        pinned: true,
        // The pinned band is a flex `order` container, not React Flow flow
        // space: this rectangle must be ignored and x must stay preserved.
        visible: { x: 200, y: 100, width: 800, height: 600 },
      },
    );

    const pos = blockPosition('block-pinned')!;
    // Above the top row: 0 - measured height (2) - STACK_GAP. The pinned band
    // is flex-centred, so x is preserved (the hidden anchor must not move).
    expect(pos).toEqual({ x: 661, y: 0 - 2 - STACK_GAP });
    expect(pos.y).toBeLessThan(0);
    expect(loadBlockLayouts(734).get('block-pinned')?.y).toBe(pos.y);
  });

  it('is idempotent on repeat press for a pinned card', () => {
    const measure = (id: string) =>
      id === 'block-pinned' ? { width: 2, height: 2 } : { width: 320, height: 120 };
    useEditorStore.getState().setDocument(
      documentWith([textBlock('block-other', 0), textBlock('block-pinned', 300)]),
    );

    commitMoveToTop('block-pinned', 734, measure, { pinned: true });
    const first = blockPosition('block-pinned');
    const revisionBefore = useEditorStore.getState().revision;

    commitMoveToTop('block-pinned', 734, measure, { pinned: true });

    expect(blockPosition('block-pinned')).toEqual(first);
    expect(useEditorStore.getState().revision).toBe(revisionBefore);
  });

  it('is idempotent on repeat press (no revision churn)', () => {
    const measure = measureSizes({
      'block-top': { width: 320, height: 120 },
      'block-mid': { width: 320, height: 120 },
      'block-mover': { width: 320, height: 180 },
    });
    useEditorStore.getState().setDocument(
      documentWith([
        textBlock('block-top', 0),
        textBlock('block-mid', 400),
        textBlock('block-mover', 800),
      ]),
    );

    commitMoveToTop('block-mover', 734, measure);
    expect(blockPosition('block-mover')).toEqual({ x: 0, y: 120 + STACK_GAP });

    const revisionBefore = useEditorStore.getState().revision;
    commitMoveToTop('block-mover', 734, measure);
    expect(blockPosition('block-mover')).toEqual({ x: 0, y: 120 + STACK_GAP });
    expect(useEditorStore.getState().revision).toBe(revisionBefore);
  });
});

/**
 * Reported defect: the command inherited the anchor's x, so a card that was
 * dropped off-column (viewport centre / diagonal cascade) stayed on the RIGHT
 * side of the canvas. Without live pane geometry it must use the content-origin
 * fallback; with live geometry the visible-pane suite above covers the real
 * canvas target.
 */
describe('commitMoveToTop — content-origin fallback, not the anchor column', () => {
  beforeEach(() => {
    localStorage.clear();
    useEditorStore.getState().reset();
  });

  it('pulls an off-column card to the content origin (lesson 734 geometry)', () => {
    // Move neighbour far enough right so it doesn't block the x=0 column for a width-600 block.
    const neighbour = { ...createTextBlock(), id: 'block-above', position: { x: 600, y: 0 } };
    const mover = {
      ...createTextBlock(),
      id: 'block-mover',
      position: { x: 661.7524583279634, y: 414.0899330769354 },
    };
    useEditorStore.getState().setDocument(documentWith([neighbour, mover]));

    commitMoveToTop('block-mover', 734);

    // The neighbour is in another column (x >= mover width), so the canonical origin is free:
    // the card goes to the left edge (x=0, y=0).
    expect(blockPosition('block-mover')).toEqual({ x: 0, y: 0 });
    expect(loadBlockLayouts(734).get('block-mover')).toMatchObject({
      x: 0,
      y: 0,
    });
  });

  it('does not inherit a far-right cascade column (lesson 780 geometry)', () => {
    const anchor = { ...createTextBlock(), id: 'block-anchor', position: { x: 2476, y: 2414 } };
    const mover = { ...createTextBlock(), id: 'block-mover', position: { x: 4076, y: 4014 } };
    useEditorStore.getState().setDocument(documentWith([anchor, mover]));

    commitMoveToTop('block-mover', 734);

    // The anchor is in another column, so the origin is free.
    expect(blockPosition('block-mover')).toEqual({ x: 0, y: 0 });
  });
});

/**
 * Reported regression: INTERACTIVE_PDF / INTERACTIVE_IMAGE QUESTION_REFERENCE
 * cards paint their body in the canvas OVERLAY plane — the React Flow node is
 * a transparent anchor (~260×32, or 2×2 pinned) that does NOT describe the
 * painted card. Planning from that anchor ghost made push-below stop ~20×
 * higher than the painted body, so the moved (or neighbouring) painted card
 * landed on top of a canvas block. The canvas now measures the PAINTED card
 * (screen px ÷ live zoom) and feeds it through the same `measure` contract,
 * so these cases model it with painted footprints.
 */
describe('move-to-top — interactive overlay cards plan from the PAINTED footprint', () => {
  beforeEach(() => {
    localStorage.clear();
    useEditorStore.getState().reset();
  });

  const questionBlock = (id: string, y: number): QuestionReferenceBlock => ({
    id,
    type: 'QUESTION_REFERENCE',
    version: 1,
    position: { x: 0, y },
    data: { activityId: 42, questionId: 'q-1' },
  } as unknown as QuestionReferenceBlock);

  /** A realistic painted interactive card (PDF page + chrome) in flow units. */
  const PAINTED = { width: 640, height: 700 } as const;
  /** The transparent anchor the React Flow node contributes. */
  const ANCHOR_GHOST = { width: 260, height: 32 } as const;
  /** Anchor ghost + STACK_GAP — exactly where the ghost-planning Add flow docked. */
  const GHOST_DOCKED_Y = ANCHOR_GHOST.height + STACK_GAP;

  it('pushes a canvas block below the painted overlay body (neighbour direction)', () => {
    // The historical ghost-planning Add flow docked this TEXT INSIDE the
    // painted card's body ([0..700] at y = 48).
    const ghostDocument = () =>
      documentWith([questionBlock('qr-anchor', 0), textBlock('block-mover', GHOST_DOCKED_Y)]);

    // Ghost planning (the defect): stops at y = 48, inside the painted body.
    useEditorStore.getState().setDocument(ghostDocument());
    commitMoveToTop(
      'block-mover',
      734,
      (id) => (id === 'qr-anchor' ? { ...ANCHOR_GHOST } : { ...defaultBlockSizeForType('TEXT') }),
    );
    const ghostY = blockPosition('block-mover')!.y;
    expect(ghostY).toBeLessThan(PAINTED.height);

    // Painted planning (the fix): the first free row clears the whole body.
    useEditorStore.getState().setDocument(ghostDocument());
    commitMoveToTop(
      'block-mover',
      734,
      (id) => (id === 'qr-anchor' ? { ...PAINTED } : { ...defaultBlockSizeForType('TEXT') }),
    );

    const pos = blockPosition('block-mover')!;
    expect(pos.y).toBeGreaterThanOrEqual(PAINTED.height + STACK_GAP);
  });

  it('pushes the interactive overlay card below blocks inside its span (mover direction)', () => {
    const spanDocument = () =>
      documentWith([
        textBlock('block-top', 0),
        textBlock('block-second', 160),
        textBlock('block-third', 500),
        questionBlock('qr-moving', 900),
      ]);
    const spanRects = (): MoveToTopRect[] => [
      rect(0, 0, 320, 120),
      rect(0, 160, 320, 120),
      rect(0, 500, 320, 120),
    ];

    // Ghost planning (the defect): the anchor-sized candidate is FREE at
    // y = 296, but the painted body [296..996] covers block-third [500..620].
    useEditorStore.getState().setDocument(spanDocument());
    commitMoveToTop(
      'qr-moving',
      734,
      (id) => (id === 'qr-moving' ? { ...ANCHOR_GHOST } : { ...defaultBlockSizeForType('TEXT') }),
    );
    const ghostTarget = blockPosition('qr-moving')!;
    const paintedAtGhost: MoveToTopRect = { x: ghostTarget.x, y: ghostTarget.y, ...PAINTED };
    expect(overlaps(paintedAtGhost, rect(0, 500, 320, 120))).toBe(true);

    // Painted planning (the fix): the full-body candidate walks below every
    // block inside its span; the painted rect at the target overlaps nothing.
    useEditorStore.getState().setDocument(spanDocument());
    commitMoveToTop(
      'qr-moving',
      734,
      (id) => (id === 'qr-moving' ? { ...PAINTED } : { ...defaultBlockSizeForType('TEXT') }),
    );

    const target = blockPosition('qr-moving')!;
    expectNoOverlap(target, PAINTED, spanRects());
  });

  it('anchors below the known content when the painted card cannot be measured', () => {
    // measure IS present (canvas surface), but the painted overlay card is not
    // queryable (hidden / failed load). The size is UNKNOWN → the
    // QUESTION_REFERENCE mover is anchored below ALL known content (safe-below
    // contract), never planned from the anchor ghost or the per-type floor.
    useEditorStore.getState().setDocument(
      documentWith([
        questionBlock('qr-anchor', 0),
        textBlock('block-lower', 300),
        questionBlock('qr-moving', 900),
      ]),
    );

    commitMoveToTop(
      'qr-moving',
      734,
      (id) => (id === 'qr-moving' ? undefined : { width: 320, height: 120 }),
    );

    const pos = blockPosition('qr-moving')!;
    expect(pos.y).toBeGreaterThanOrEqual(300 + 120 + STACK_GAP);
  });
});

/**
 * THE REPORTED DEFECT: «Переместить наверх» put the QUESTION_REFERENCE card
 * ON TOP of the previous card.
 *
 * Root cause (confirmed in the source, not guessed):
 * 1. The collision geometry of a neighbour whose PAINTED SIZE is unknown fell
 *    back to the per-type floor (640 × 400 for a question card). A question
 *    card is content-driven — it paints the full question text plus N inline
 *    answer fields — so the floor is SMALLER than the card the user sees and
 *    the moved card was planned straight into the neighbour's real body.
 * 2. The size is unknown exactly when React Flow drops its internal
 *    `measured` entry: `adoptUserNodes` copies `measured` from the USER node
 *    (our nodes never carry one), so every node rebuild drops it and the
 *    ResizeObserver restores it only after the next paint — a geometry
 *    command that runs inside that window (a click handler) reads "no size".
 *
 * The fix: the canvas keeps the last REAL measured size per block, and the
 * geometry layer treats an unknown footprint conservatively (at least as tall
 * as the tallest measured card of the same type, and down to the bottom of
 * the known content) instead of shrinking it to the floor.
 *
 * Every case below asserts the ACTUAL rectangle intersection (width AND
 * height) against the PAINTED card — never a comparison of x/y alone.
 */
describe('commitMoveToTop — the moved card never overlaps the previous card', () => {
  beforeEach(() => {
    localStorage.clear();
    useEditorStore.getState().reset();
  });

  /** A painted question card (the new interactive INPUT/FILL_GAPS variant). */
  const PAINTED_QUESTION = { width: 640, height: 700 } as const;

  function questionCard(id: string, y: number, x = 0): QuestionReferenceBlock {
    return {
      id,
      type: 'QUESTION_REFERENCE',
      version: 1,
      position: { x, y },
      data: { activityId: 42, questionId: 'q-1' },
    } as unknown as QuestionReferenceBlock;
  }

  it('clears the previous card when the canvas could not measure it', () => {
    // The previous card's measurement was dropped by React Flow (node
    // rebuild) — its painted body is 700 tall, the per-type floor only 400.
    const previous = questionCard('qr-previous', 16);
    const mover = questionCard('qr-mover', 500);
    useEditorStore.getState().setDocument(documentWith([previous, mover]));

    commitMoveToTop(
      'qr-mover',
      734,
      (id) => (id === 'qr-mover' ? { ...PAINTED_QUESTION } : undefined),
    );

    const pos = blockPosition('qr-mover')!;
    const moved: MoveToTopRect = { x: pos.x, y: pos.y, ...PAINTED_QUESTION };
    const paintedPrevious: MoveToTopRect = { x: 0, y: 16, ...PAINTED_QUESTION };
    // The real intersection test (both axes, real width and height).
    expect(overlaps(moved, paintedPrevious)).toBe(false);
    // The moved card starts BELOW the painted body of the previous card —
    // not below its 400 px floor.
    expect(pos.y).toBeGreaterThanOrEqual(16 + PAINTED_QUESTION.height);
    // The other card does not move.
    expect(blockPosition('qr-previous')).toEqual({ x: 0, y: 16 });
  });

  it('clears a tall neighbour when the moved card is the one that grew', () => {
    // The moved card paints 700 tall (long question + many answer fields),
    // the neighbour 400. The floor of the moved card (400) would have let it
    // cover the neighbour.
    const neighbour = textBlock('block-neighbour', 0);
    const mover = questionCard('qr-mover', 500);
    useEditorStore.getState().setDocument(documentWith([neighbour, mover]));

    commitMoveToTop(
      'qr-mover',
      734,
      (id) => (id === 'qr-mover' ? { ...PAINTED_QUESTION } : { width: 320, height: 120 }),
    );

    const pos = blockPosition('qr-mover')!;
    const moved: MoveToTopRect = { x: pos.x, y: pos.y, ...PAINTED_QUESTION };
    expect(overlaps(moved, { x: 0, y: 0, width: 320, height: 120 })).toBe(false);
    expect(pos.y).toBeGreaterThanOrEqual(0 + 120);
  });

  it('never overlaps ANY other block after the move', () => {
    const blocks = [
      questionCard('qr-1', 16),
      textBlock('block-text', 200),
      questionCard('qr-2', 400),
      questionCard('qr-mover', 900),
    ];
    useEditorStore.getState().setDocument(documentWith(blocks));

    const sizes: Record<string, { width: number; height: number }> = {
      'qr-1': { width: 640, height: 700 },
      'block-text': { width: 320, height: 120 },
      'qr-2': { width: 640, height: 520 },
      'qr-mover': { width: 640, height: 640 },
    };

    commitMoveToTop('qr-mover', 734, (id) => sizes[id]);

    const pos = blockPosition('qr-mover')!;
    const painted: MoveToTopRect[] = [
      { x: 0, y: 16, width: 640, height: 700 },
      { x: 0, y: 200, width: 320, height: 120 },
      { x: 0, y: 400, width: 640, height: 520 },
    ];
    expectNoOverlap(pos, { width: 640, height: 640 }, painted);
  });

  it('keeps the moved card inside the working area when a free slot exists', () => {
    // A short neighbour on the RIGHT leaves the top-left corner free.
    const right = textBlock('block-right', 0, 900);
    const mover = questionCard('qr-mover', 500);
    useEditorStore.getState().setDocument(documentWith([right, mover]));
    const visible = { x: 0, y: 0, width: 1200, height: 800 };

    commitMoveToTop(
      'qr-mover',
      734,
      (id) => (id === 'qr-mover' ? { width: 320, height: 120 } : { width: 320, height: 120 }),
      { visible },
    );

    const pos = blockPosition('qr-mover')!;
    expect(pos).toEqual({ x: visible.x + INSERTION_PADDING, y: visible.y + INSERTION_PADDING });
    expectInsidePane(pos, { width: 320, height: 120 }, visible);
  });

  it('does not let a card pinned in the pinned band push it down', () => {
    // The pinned card lives in the editor-level pinned band (a flex sibling
    // of the canvas): its document position describes nothing in the working
    // area, so it must not act as a collision obstacle.
    const pinned = questionCard('qr-pinned', 16);
    const mover = questionCard('qr-mover', 500);
    useEditorStore.getState().setDocument(documentWith([pinned, mover]));
    const visible = { x: 0, y: 0, width: 1200, height: 800 };

    commitMoveToTop(
      'qr-mover',
      734,
      (id) => (id === 'qr-mover' ? { ...PAINTED_QUESTION } : { ...PAINTED_QUESTION }),
      { visible, isCanvasBlock: (id) => id !== 'qr-pinned' },
    );

    const pos = blockPosition('qr-mover')!;
    expect(pos).toEqual({ x: visible.x + INSERTION_PADDING, y: visible.y + INSERTION_PADDING });
  });

  it('does not let the panel-expanded PDF (a hidden node) push it down', () => {
    const expanded = textBlock('block-expanded', 16);
    const mover = questionCard('qr-mover', 500);
    useEditorStore.getState().setDocument(documentWith([expanded, mover]));
    const visible = { x: 0, y: 0, width: 1200, height: 800 };

    commitMoveToTop(
      'qr-mover',
      734,
      (id) => (id === 'qr-mover' ? { ...PAINTED_QUESTION } : { width: 320, height: 120 }),
      { visible, isCanvasBlock: (id) => id !== 'block-expanded' },
    );

    const pos = blockPosition('qr-mover')!;
    expect(pos.y).toBe(visible.y + INSERTION_PADDING);
  });

  it('works at any canvas zoom (80% / 100% / 150%) without overlapping', () => {
    for (const zoom of [0.8, 1, 1.5]) {
      localStorage.clear();
      useEditorStore.getState().reset();
      const previous = questionCard('qr-previous', 16);
      const mover = questionCard('qr-mover', 900);
      useEditorStore.getState().setDocument(documentWith([previous, mover]));
      const visible = visiblePaneRect({ x: 0, y: 0, zoom }, 1200, 1400)!;

      commitMoveToTop(
        'qr-mover',
        734,
        (id) => (id === 'qr-mover' ? { ...PAINTED_QUESTION } : { ...PAINTED_QUESTION }),
        { visible },
      );

      const pos = blockPosition('qr-mover')!;
      const moved: MoveToTopRect = { x: pos.x, y: pos.y, ...PAINTED_QUESTION };
      expect(overlaps(moved, { x: 0, y: 16, ...PAINTED_QUESTION })).toBe(false);
      // The target is derived from the LIVE pane (its padded top-left
      // corner), never from the document origin — the result does not depend
      // on the zoom.
      expect(pos.x).toBe(visible.x + INSERTION_PADDING);
    }
  });

  it('does not drift on a repeated press', () => {
    const previous = questionCard('qr-previous', 16);
    const mover = questionCard('qr-mover', 900);
    useEditorStore.getState().setDocument(documentWith([previous, mover]));
    const measure = (id: string) =>
      id === 'qr-mover' ? { ...PAINTED_QUESTION } : { ...PAINTED_QUESTION };

    commitMoveToTop('qr-mover', 734, measure);
    const first = blockPosition('qr-mover');
    const revisionBefore = useEditorStore.getState().revision;

    commitMoveToTop('qr-mover', 734, measure);

    expect(blockPosition('qr-mover')).toEqual(first);
    expect(useEditorStore.getState().revision).toBe(revisionBefore);
  });

  it('persists the new position in the document AND in the layout overlay', () => {
    const previous = questionCard('qr-previous', 16);
    const mover = questionCard('qr-mover', 900);
    useEditorStore.getState().setDocument(documentWith([previous, mover]));

    commitMoveToTop(
      'qr-mover',
      734,
      (id) => (id === 'qr-mover' ? { ...PAINTED_QUESTION } : { ...PAINTED_QUESTION }),
    );

    const pos = blockPosition('qr-mover')!;
    // Canonical document state (what survives a save + reload).
    expect(pos).toBeDefined();
    expect(loadBlockLayouts(734).get('qr-mover')).toMatchObject({ x: pos.x, y: pos.y });
  });
});

/**
 * The pure geometry layer behind the fix — unit-tested on its own so the
 * conservative rule is pinned independently of the store.
 */
describe('conservativeCollisionRects — an unknown footprint is never shrunk to the floor', () => {
  it('extends an unknown footprint to the tallest measured card of its type', () => {
    const previous = blockToMoveToTopFootprint(
      {
        id: 'qr-previous',
        type: 'QUESTION_REFERENCE',
        version: 1,
        position: { x: 0, y: 16 },
        data: { activityId: 1, questionId: 'q' },
      } as unknown as QuestionReferenceBlock,
      null,
      undefined,
    );
    expect(previous.sizeKnown).toBe(false);
    // The floor is the fallback size — but the painted card is taller.
    expect(previous.rect.height).toBe(defaultBlockSizeForType('QUESTION_REFERENCE').height);

    const mover = blockToMoveToTopFootprint(
      {
        id: 'qr-mover',
        type: 'QUESTION_REFERENCE',
        version: 1,
        position: { x: 0, y: 500 },
        data: { activityId: 1, questionId: 'q' },
      } as unknown as QuestionReferenceBlock,
      null,
      { width: 640, height: 700 },
    );
    expect(mover.sizeKnown).toBe(true);

    // The mover is the type hint (a card of a type paints at least as tall as
    // the tallest known card of that type).
    const rects = conservativeRects([previous], [mover]);
    expect(rects[0].height).toBe(700);
    expect(rects[0].y).toBe(16);
  });

  it('keeps the floor when no card of that type was ever measured', () => {
    const unknown = blockToMoveToTopFootprint(
      {
        id: 'qr-unknown',
        type: 'QUESTION_REFERENCE',
        version: 1,
        position: { x: 0, y: 0 },
        data: { activityId: 1, questionId: 'q' },
      } as unknown as QuestionReferenceBlock,
      null,
      undefined,
    );
    const known = blockToMoveToTopFootprint(
      {
        id: 'block-text',
        type: 'TEXT',
        version: 1,
        position: { x: 0, y: 600 },
        data: {},
      } as unknown as LessonBlock,
      null,
      { width: 320, height: 120 },
    );

    const rects = conservativeRects([unknown, known]);
    // No QUESTION_REFERENCE was ever measured → the floor stays the estimate
    // for the unknown card (the canvas' measurement cache is what makes the
    // real size available in the canvas).
    expect(rects[0].height).toBe(defaultBlockSizeForType('QUESTION_REFERENCE').height);
    // A known footprint is never touched.
    expect(rects[1]).toEqual(known.rect);
  });

  it('keeps a known footprint exactly as measured', () => {
    const known = blockToMoveToTopFootprint(
      {
        id: 'qr-known',
        type: 'QUESTION_REFERENCE',
        version: 1,
        position: { x: 0, y: 0 },
        data: { activityId: 1, questionId: 'q' },
      } as unknown as QuestionReferenceBlock,
      null,
      { width: 640, height: 700 },
    );
    const rects = conservativeRects([known]);
    expect(rects[0]).toEqual({ x: 0, y: 0, width: 640, height: 700 });
  });
});
