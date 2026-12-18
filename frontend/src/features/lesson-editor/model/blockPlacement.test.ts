import { beforeEach, describe, expect, it } from 'vitest';
import {
  CONTENT_ORIGIN_POSITION,
  DEFAULT_BLOCK_POSITION,
  INSERTION_PADDING,
  PLACEMENT_STEP,
  STACK_GAP,
  audioInitialBase,
  blockFootprints,
  blockToRect,
  computeAppendedBlockPlacement,
  computeCenteredBlockPlacement,
  computeNewBlockPlacement,
  conservativeRects,
  defaultBlockSizeForType,
  documentBlocksToRects,
  findAnchorBlock,
  findFreeAudioRectPlacement,
  findFreeRectPlacement,
  fitBaseInVisiblePane,
  footprintForNewBlock,
  measuredToFlowSize,
  placeBelowRect,
  placementFootprintForType,
  rectsOverlap,
  viewportTopLeftCorner,
  visiblePaneRect,
  type BlockRect,
} from './blockLayout';
import { resolveMoveToTopPosition } from '../blocks/pdf/pdfMoveToTop';
import { documentToPayload, payloadToDocument } from './adapters';
import { useEditorStore } from './editorStore';

function noOverlap(a: BlockRect, b: BlockRect): boolean {
  return !rectsOverlap(a, b);
}

beforeEach(() => {
  useEditorStore.getState().reset();
});

describe('blockPlacement — measuredToFlowSize (screen px → flow)', () => {
  it('divides DOM pixels by the live zoom (transform never changes layout size)', () => {
    expect(measuredToFlowSize({ width: 952, height: 126 }, 1)).toEqual({ width: 952, height: 126 });
    expect(measuredToFlowSize({ width: 952, height: 126 }, 1.2)).toEqual({
      width: 952 / 1.2,
      height: 126 / 1.2,
    });
    expect(measuredToFlowSize({ width: 480, height: 700 }, 0.5)).toEqual({ width: 960, height: 1400 });
  });

  it('returns null for unusable input (caller falls back to overlay/floor)', () => {
    expect(measuredToFlowSize(null, 1)).toBeNull();
    expect(measuredToFlowSize(undefined, 1)).toBeNull();
    expect(measuredToFlowSize({ width: 100, height: 100 }, 0)).toBeNull();
    expect(measuredToFlowSize({ width: 100, height: 100 }, -1)).toBeNull();
    expect(measuredToFlowSize({ width: 100, height: 100 }, null)).toBeNull();
    expect(measuredToFlowSize({ width: NaN, height: 100 }, 1)).toBeNull();
    expect(measuredToFlowSize({ width: 100, height: -5 }, 1)).toBeNull();
    expect(measuredToFlowSize({}, 1)).toBeNull();
  });
});

describe('blockPlacement — rectsOverlap (geometric primitive)', () => {
  it('detects a real area overlap', () => {
    expect(rectsOverlap({ x: 0, y: 0, width: 100, height: 100 }, { x: 50, y: 50, width: 100, height: 100 })).toBe(true);
  });

  it('treats edge-touching rectangles as FREE (no shared area)', () => {
    expect(rectsOverlap({ x: 0, y: 0, width: 100, height: 100 }, { x: 100, y: 0, width: 50, height: 50 })).toBe(false);
    expect(rectsOverlap({ x: 0, y: 0, width: 100, height: 100 }, { x: 0, y: 100, width: 50, height: 50 })).toBe(false);
  });

  it('detects containment and disjoint rectangles', () => {
    expect(rectsOverlap({ x: 0, y: 0, width: 500, height: 500 }, { x: 10, y: 10, width: 20, height: 20 })).toBe(true);
    expect(rectsOverlap({ x: 0, y: 0, width: 100, height: 100 }, { x: 400, y: 300, width: 100, height: 100 })).toBe(false);
  });
});

describe('blockPlacement — placementFootprintForType (real IMAGE footprint)', () => {
  it('returns the real 760x580 IMAGE footprint and keeps other types on their floor', () => {
    expect(placementFootprintForType('IMAGE', null)).toEqual({ width: 760, height: 580 });
    expect(placementFootprintForType('PDF', null)).toEqual(defaultBlockSizeForType('PDF'));
    expect(placementFootprintForType('TEXT', null)).toEqual(defaultBlockSizeForType('TEXT'));
  });

  it('keeps the IMAGE footprint inside a pane with padding when the pane is large enough', () => {
    expect(placementFootprintForType('IMAGE', { x: 0, y: 0, width: 1000, height: 800 })).toEqual({
      width: 760,
      height: 580,
    });
  });

  it('clamps the IMAGE footprint per axis to a smaller visible pane', () => {
    expect(placementFootprintForType('IMAGE', { x: 10, y: 20, width: 700, height: 500 })).toEqual({
      width: 668,
      height: 468,
    });
  });

  it('centres the real IMAGE footprint wholly inside a 1000x800 pane', () => {
    const visible = { x: 0, y: 0, width: 1000, height: 800 };
    const size = placementFootprintForType('IMAGE', visible);
    const position = computeCenteredBlockPlacement(
      'IMAGE',
      { x: visible.width / 2, y: visible.height / 2 },
      [],
      size,
      visible,
    );
    expect(position).toEqual({ x: 120, y: 110 });
    expect(position.x + size.width).toBeLessThanOrEqual(visible.x + visible.width);
    expect(position.y + size.height).toBeLessThanOrEqual(visible.y + visible.height);
  });
});

describe('blockPlacement — computeCenteredBlockPlacement (visible pane centre)', () => {
  it('centres the block on BOTH axes inside the visible pane', () => {
    const visible = { x: 0, y: 0, width: 1000, height: 800 };
    const size = defaultBlockSizeForType('IMAGE');
    const position = computeCenteredBlockPlacement(
      'IMAGE',
      { x: 500, y: 400 },
      [],
      size,
      visible,
    );
    expect(position).toEqual({
      x: (visible.width - size.width) / 2,
      y: (visible.height - size.height) / 2,
    });
  });

  it('computes Y from the centring formula, not from the visible top edge', () => {
    const visible = { x: -120, y: 40, width: 900, height: 640 };
    const size = { width: 320, height: 240 };
    const center = { x: visible.x + 700, y: visible.y + 700 };
    const clamp = (value: number, min: number, max: number): number =>
      Math.min(Math.max(value, min), max);
    const expectedX = clamp(center.x - size.width / 2, visible.x, visible.x + visible.width - size.width);
    const expectedY = clamp(center.y - size.height / 2, visible.y, visible.y + visible.height - size.height);

    const position = computeCenteredBlockPlacement('IMAGE', center, [], size, visible);
    expect(position).toEqual({ x: expectedX, y: expectedY });
    expect(position.y).toBe(visible.y + visible.height - size.height);
    expect(position.y).not.toBe(visible.y);
  });

  it('clamps the whole footprint inside a panned/zoomed visible pane', () => {
    const visible = { x: -400, y: -250, width: 1000, height: 800 };
    const size = defaultBlockSizeForType('IMAGE');
    const position = computeCenteredBlockPlacement(
      'IMAGE',
      { x: visible.x + visible.width / 2, y: visible.y + visible.height / 2 },
      [],
      size,
      visible,
    );
    expect(position.x).toBeGreaterThanOrEqual(visible.x);
    expect(position.y).toBeGreaterThanOrEqual(visible.y);
    expect(position.x + size.width).toBeLessThanOrEqual(visible.x + visible.width);
    expect(position.y + size.height).toBeLessThanOrEqual(visible.y + visible.height);
    expect(position).toEqual({ x: -60, y: 30 });
  });

  it('clamps a footprint larger than the pane to the visible origin (header stays reachable)', () => {
    const visible = { x: 50, y: 70, width: 200, height: 150 };
    const size = defaultBlockSizeForType('IMAGE');
    const position = computeCenteredBlockPlacement('IMAGE', { x: 150, y: 145 }, [], size, visible);
    expect(position).toEqual({ x: visible.x, y: visible.y });
  });

  it('escapes an occupied centred slot without overlapping and keeps the block in the pane', () => {
    const visible = { x: 0, y: 0, width: 1000, height: 800 };
    const size = defaultBlockSizeForType('IMAGE');
    const occupied: BlockRect = { x: 300, y: 240, width: 480, height: 300 };
    const position = computeCenteredBlockPlacement(
      'IMAGE',
      { x: 500, y: 400 },
      [occupied],
      size,
      visible,
    );
    const rect: BlockRect = { ...position, ...size };
    expect(rectsOverlap(rect, occupied)).toBe(false);
    expect(position.x).toBeGreaterThanOrEqual(visible.x);
    expect(position.y).toBeGreaterThanOrEqual(visible.y);
    expect(position.x + size.width).toBeLessThanOrEqual(visible.x + visible.width);
    expect(position.y + size.height).toBeLessThanOrEqual(visible.y + visible.height);
  });

  it('falls back to the legacy base/cascade when the visible pane is unavailable', () => {
    const size = defaultBlockSizeForType('IMAGE');
    const expected = computeNewBlockPlacement('IMAGE', { x: 500, y: 300 }, [], size, null);
    expect(computeCenteredBlockPlacement('IMAGE', { x: 500, y: 300 }, [], size, null)).toEqual(expected);
    expect(computeCenteredBlockPlacement('IMAGE', { x: 500, y: 300 }, [], size, undefined)).toEqual(expected);
  });
});

describe('blockPlacement — AUDIO → PDF (reported regression)', () => {
  it('palette path: a PDF after an AUDIO never shares its rectangle', () => {
    // Palette AUDIO anchors at the content origin, palette PDF at the default
    // position. Before the fix both kept the factory default (160,120) —
    // exact stacking. Now the PDF cascades until its rect is free.
    const audioSize = defaultBlockSizeForType('AUDIO');
    const audioPos = audioInitialBase(null);
    const audioRect: BlockRect = { ...audioPos, ...audioSize };
    const pdfSize = defaultBlockSizeForType('PDF');
    const pdfPos = findFreeRectPlacement([audioRect], { ...DEFAULT_BLOCK_POSITION }, pdfSize);
    const pdfRect: BlockRect = { ...pdfPos, ...pdfSize };
    expect(noOverlap(audioRect, pdfRect)).toBe(true);
  });

  it('canvas path: a viewport-center PDF inside a full-width AUDIO rect cascades out', () => {
    // The old point-equality cascade called this base "free" (no exact-point
    // match) and stacked the PDF visually on top of the AUDIO. Live AUDIO
    // width is the derived full-pane width (pane 1000 px @ zoom 1).
    const existing: BlockRect[] = [{ x: 0, y: 0, width: 1000, height: 150 }];
    const pdfSize = defaultBlockSizeForType('PDF');
    const placed = findFreeRectPlacement(existing, { x: 500, y: 120 }, pdfSize);
    expect(noOverlap({ ...placed, ...pdfSize }, existing[0])).toBe(true);
    // Deterministic diagonal strategy with the existing step contract.
    expect((placed.x - 500) / PLACEMENT_STEP).toBe((placed.y - 120) / PLACEMENT_STEP);
  });

  it('unpinned AUDIO participates exactly like any other canvas block', () => {
    const store = useEditorStore.getState();
    const audioId = store.insertBlockAt('AUDIO', 0);
    expect(audioId).not.toBeNull();
    useEditorStore.getState().setBlockPositions([{ id: audioId!, x: 0, y: 0 }]);
    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks.find((b) => b.id === audioId!)?.data).not.toHaveProperty('pinned');
    const rects = documentBlocksToRects(blocks, new Map(), { liveAudioWidth: 1000 });
    expect(rects).toHaveLength(1);
    const pdfSize = defaultBlockSizeForType('PDF');
    const placed = findFreeRectPlacement(rects, { x: 500, y: 120 }, pdfSize);
    expect(noOverlap({ ...placed, ...pdfSize }, rects[0])).toBe(true);
  });

  it('pinned AUDIO reserves no canvas rect (its card renders outside the canvas)', () => {
    const store = useEditorStore.getState();
    const audioId = store.insertBlockAt('AUDIO', 0);
    expect(audioId).not.toBeNull();
    useEditorStore.getState().setBlockPositions([{ id: audioId!, x: 0, y: 0 }]);
    useEditorStore.getState().setAudioPinned(audioId!, true);
    const blocks = useEditorStore.getState().document.blocks;
    // Pinning is presentation-only: canonical position untouched.
    expect(blocks.find((b) => b.id === audioId!)?.position).toEqual({ x: 0, y: 0 });
    // …but the card renders in the editor-level pinned band ABOVE the canvas,
    // so the block must NOT reserve a canvas rectangle: its stored position
    // would otherwise block free space that nothing actually occupies.
    const rects = documentBlocksToRects(blocks, new Map(), { liveAudioWidth: 1000 });
    expect(rects).toHaveLength(0);
    // A new block therefore lands exactly at its base — no phantom cascade.
    const pdfSize = defaultBlockSizeForType('PDF');
    const placed = findFreeRectPlacement(rects, { x: 500, y: 120 }, pdfSize);
    expect(placed).toEqual({ x: 500, y: 120 });
  });

  it('only the pinned AUDIO is skipped: an unpinned AUDIO and a PDF still occupy rects', () => {
    const store = useEditorStore.getState();
    const pinnedId = store.insertBlockAt('AUDIO', 0);
    const liveId = store.insertBlockAt('AUDIO', 1);
    const pdfId = store.insertBlockAt('PDF', 2);
    expect(pinnedId).not.toBeNull();
    expect(liveId).not.toBeNull();
    expect(pdfId).not.toBeNull();
    useEditorStore.getState().setBlockPositions([
      { id: pinnedId!, x: 0, y: 0 },
      { id: liveId!, x: 0, y: 400 },
      { id: pdfId!, x: 800, y: 0 },
    ]);
    useEditorStore.getState().setAudioPinned(pinnedId!, true);
    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks.find((b) => b.id === pinnedId!)?.data).toMatchObject({ pinned: true });
    expect(blocks.find((b) => b.id === liveId!)?.data).not.toHaveProperty('pinned');
    const rects = documentBlocksToRects(blocks, new Map(), { liveAudioWidth: 1000 });
    // Exactly the two canvas blocks — the pinned one contributes nothing.
    expect(rects).toHaveLength(2);
    expect(rects).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ x: 0, y: 400, width: 1000 }),
        expect.objectContaining({ x: 800, y: 0 }),
      ]),
    );
  });
});

describe('blockPlacement — reverse and sequential scenarios', () => {
  it('PDF → AUDIO: a new AUDIO cascades straight down (x fixed, left-flush)', () => {
    const pdfSize = defaultBlockSizeForType('PDF');
    const existing: BlockRect[] = [{ x: 0, y: 0, width: pdfSize.width, height: pdfSize.height }];
    const audioSize = defaultBlockSizeForType('AUDIO');
    const placed = findFreeAudioRectPlacement(existing, { x: 0, y: 0 }, audioSize);
    expect(placed.x).toBe(0);
    expect(noOverlap({ ...placed, ...audioSize }, existing[0])).toBe(true);
  });

  it('several sequential adds of different types stay pairwise free', () => {
    const placed: BlockRect[] = [];
    const plan: Array<{ base: { x: number; y: number }; size: { width: number; height: number }; audio: boolean }> = [
      { base: { x: 0, y: 0 }, size: defaultBlockSizeForType('AUDIO'), audio: true },
      { base: { x: 500, y: 300 }, size: defaultBlockSizeForType('PDF'), audio: false },
      { base: { x: 500, y: 300 }, size: defaultBlockSizeForType('IMAGE'), audio: false },
      { base: { x: 500, y: 300 }, size: defaultBlockSizeForType('TEXT'), audio: false },
      { base: { x: 0, y: 0 }, size: defaultBlockSizeForType('AUDIO'), audio: true },
    ];
    for (const item of plan) {
      const pos = item.audio
        ? findFreeAudioRectPlacement(placed, item.base, item.size)
        : findFreeRectPlacement(placed, item.base, item.size);
      const rect: BlockRect = { ...pos, ...item.size };
      for (const prev of placed) expect(noOverlap(rect, prev)).toBe(true);
      placed.push(rect);
    }
    expect(placed).toHaveLength(5);
  });

  it('ordinary TEXT / IMAGE / MATH / PDF land exactly at a free base (no behavior change)', () => {
    for (const type of ['TEXT', 'IMAGE', 'MATH', 'PDF']) {
      const size = defaultBlockSizeForType(type);
      expect(findFreeRectPlacement([], { x: 500, y: 300 }, size)).toEqual({ x: 500, y: 300 });
    }
    const audioSize = defaultBlockSizeForType('AUDIO');
    expect(findFreeAudioRectPlacement([], { x: 0, y: 0 }, audioSize)).toEqual({ x: 0, y: 0 });
  });
});

describe('blockPlacement — insert-after-selection (second AUDIO strictly below PDF)', () => {
  // Exact anchor placement: NO collision-escape search on the anchor path.
  // A non-expanded PDF renders as its compact strip (48px); AUDIO docks
  // tighter (16px), so the player lands right below the strip — never
  // (0, 424), never diagonal.
  it('a new AUDIO with the PDF selected docks exactly at prev bottom + GAP, same column', () => {
    const store = useEditorStore.getState();
    const pdfId = store.insertBlockAt('PDF', 0)!;
    useEditorStore.getState().setBlockPositions([{ id: pdfId, x: 0, y: 200 }]);
    useEditorStore.getState().selectBlock(pdfId);
    // Geometry snapshot BEFORE the insert (the Add-flow contract).
    const prevBlocks = useEditorStore.getState().document.blocks;
    const prevLayouts = new Map();
    const selected = prevBlocks.find((b) => b.id === pdfId)!;
    // Non-expanded PDF → compact strip height (no stored size, no live
    // measurement in this path): anchor is exactly (0, 200 + 48 + 16).
    expect(STACK_GAP).toBe(16);
    const anchorRect = blockToRect(selected.position, selected.type, prevLayouts.get(selected.id), {
      collapsed: true,
    });
    expect(anchorRect.height).toBe(48);
    const entry = placeBelowRect(anchorRect, STACK_GAP);
    expect(entry).toEqual({ x: 0, y: 200 + 48 + 16 });
    const audioId = useEditorStore.getState().insertBlockAt('AUDIO', 1)!;
    useEditorStore.getState().setBlockPositions([{ id: audioId, x: entry.x, y: entry.y }]);
    // Exact formula, no escape: canvas node, same column x = 0.
    const audio = useEditorStore.getState().document.blocks.find((b) => b.id === audioId)!;
    expect(audio.position).toEqual({ x: 0, y: 200 + 48 + 16 });
    expect(audio.data).not.toHaveProperty('pinned');
  });

  it('with the selection cleared the LAST block becomes the anchor (same column, same gap)', () => {
    // Acceptance: click released from the PDF must not drop the new AUDIO
    // at the viewport center with a diagonal offset.
    const store = useEditorStore.getState();
    const pdfId = store.insertBlockAt('PDF', 0)!;
    useEditorStore.getState().setBlockPositions([{ id: pdfId, x: 0, y: 200 }]);
    useEditorStore.getState().clearSelection();
    const prevBlocks = useEditorStore.getState().document.blocks;
    const anchor = findAnchorBlock(prevBlocks, useEditorStore.getState().selectedBlockId);
    expect(anchor?.id).toBe(pdfId);
    const prevLayouts = new Map();
    const entry = placeBelowRect(
      blockToRect(anchor!.position, anchor!.type, prevLayouts.get(anchor!.id), { collapsed: true }),
      STACK_GAP,
    );
    const audioId = useEditorStore.getState().insertBlockAt('AUDIO', 1)!;
    useEditorStore.getState().setBlockPositions([{ id: audioId, x: entry.x, y: entry.y }]);
    const audio = useEditorStore.getState().document.blocks.find((b) => b.id === audioId)!;
    expect(audio.position).toEqual({ x: 0, y: 200 + 48 + 16 });
  });
});

describe('blockPlacement — viewport, zoom and pan', () => {
  it('placement is zoom/pan-independent: same flow geometry gives same flow position', () => {
    // Panned + zoomed camera: the AUDIO corner inverts to flow (293.333, 183).
    const corner = viewportTopLeftCorner({ x: -440, y: -274.5, zoom: 1.5 })!;
    const liveWidth = 1280 / 1.5;
    const existing: BlockRect[] = [{ ...corner, width: liveWidth, height: 150 }];
    // A PDF base inside that AUDIO rect escapes; the computation only ever
    // sees flow coordinates, so pan/zoom cannot corrupt it.
    const pdfSize = defaultBlockSizeForType('PDF');
    const inside = { x: corner.x + 100, y: corner.y + 50 };
    const placed = findFreeRectPlacement(existing, inside, pdfSize);
    expect(noOverlap({ ...placed, ...pdfSize }, existing[0])).toBe(true);
    expect(Number.isFinite(placed.x) && Number.isFinite(placed.y)).toBe(true);
  });

  it('non-zero viewport offsets still invert to a finite corner', () => {
    const corner = viewportTopLeftCorner({ x: 123.5, y: -456.25, zoom: 0.75 })!;
    const placed = findFreeRectPlacement([], corner, defaultBlockSizeForType('PDF'));
    expect(placed).toEqual({ x: corner.x, y: corner.y });
  });
});

describe('blockPlacement — overlay gaps and legacy documents', () => {
  it('missing overlay entries fall back to the per-type floor from document positions', () => {
    const store = useEditorStore.getState();
    const audioId = store.insertBlockAt('AUDIO', 0);
    useEditorStore.getState().setBlockPositions([{ id: audioId!, x: 0, y: 0 }]);
    // No overlay at all (fresh lesson, legacy doc, cleared storage).
    const rects = documentBlocksToRects(useEditorStore.getState().document.blocks, new Map());
    expect(rects).toHaveLength(1);
    expect(rects[0]).toMatchObject({ x: 0, y: 0, width: 260, height: 72 });
  });

  it('malformed overlay sizes are ignored in favor of the type floor', () => {
    expect(blockToRect({ x: 5, y: 5 }, 'PDF', { width: NaN, height: -10 })).toEqual({
      x: 5, y: 5, width: 480, height: 200,
    });
    expect(blockToRect({ x: 5, y: 5 }, 'TEXT', null)).toEqual({ x: 5, y: 5, width: 600, height: 120 });
  });

  it('stored overlay sizes win over the floor (manual resize is exact)', () => {
    expect(blockToRect({ x: 5, y: 5 }, 'TEXT', { width: 640, height: 300 })).toEqual({
      x: 5, y: 5, width: 640, height: 300,
    });
  });

  it('live-measured node sizes win over stored sizes and floors (render truth)', () => {
    // A rendered PDF page (~480×700) dwarfs its 480×200 floor; a TEXT edited
    // longer than its stored size reports its real footprint. Placement must
    // see the screen truth, otherwise the cascade stops inside the real rect.
    const rects = documentBlocksToRects(
      [
        { id: 'pdf', type: 'PDF', position: { x: 476, y: 413 } },
        { id: 'text', type: 'TEXT', position: { x: 10, y: 20 } },
      ],
      new Map([
        ['pdf', { x: 476, y: 413 }],
        ['text', { x: 10, y: 20, width: 320, height: 120 }],
      ]),
      {
        measuredSizes: new Map([
          ['pdf', { width: 496, height: 712 }],
          ['text', { width: 320, height: 400 }],
        ]),
      },
    );
    expect(rects).toEqual([
      { x: 476, y: 413, width: 496, height: 712 },
      { x: 10, y: 20, width: 320, height: 400 },
    ]);
    // …and the cascade escapes the REAL rect, not the floor.
    const placed = findFreeRectPlacement(rects, { x: 500, y: 300 }, defaultBlockSizeForType('TEXT'));
    expect(rectsOverlap({ ...placed, width: 320, height: 120 }, rects[0]!)).toBe(false);
  });

  it('garbage measured sizes fall back to overlay, then floor', () => {
    const rects = documentBlocksToRects(
      [{ id: 'a', type: 'TEXT', position: { x: 1, y: 2 } }],
      new Map([['a', { x: 1, y: 2, width: 640, height: 300 }]]),
      { measuredSizes: new Map([['a', { width: NaN, height: -5 }]]) },
    );
    expect(rects).toEqual([{ x: 1, y: 2, width: 640, height: 300 }]);
  });

  it('legacy AUDIO without `pinned` is treated as an ordinary canvas block', () => {
    const rects = documentBlocksToRects(
      [{ id: 'legacy-audio', type: 'AUDIO', position: { x: 0, y: 0 } }],
      new Map(),
    );
    expect(rects).toHaveLength(1);
    const pdfSize = defaultBlockSizeForType('PDF');
    // (160,120) with floors: audio (0,0,260,72) vs pdf (160,120,480,200) —
    // y bands do not intersect, so the default spot stays (no gratuitous shift).
    const placed = findFreeRectPlacement(rects, { ...DEFAULT_BLOCK_POSITION }, pdfSize);
    expect(placed).toEqual({ ...DEFAULT_BLOCK_POSITION });
  });
});

describe('blockPlacement — document persistence and hydration', () => {
  it('the chosen position is committed to document.blocks (autosave/reload source)', () => {
    const store = useEditorStore.getState();
    const audioId = store.insertBlockAt('AUDIO', 0);
    useEditorStore.getState().setBlockPositions([{ id: audioId!, x: 0, y: 0 }]);
    const pdfId = useEditorStore.getState().insertBlockAt('PDF', 1);
    const before = useEditorStore.getState().document.blocks;
    // Measured AUDIO footprint from the transient overlay (full-pane width ×
    // rendered height); the new PDF shell itself is excluded by construction.
    const layouts = new Map([[audioId!, { x: 0, y: 0, width: 1000, height: 150 }]]);
    const rects = documentBlocksToRects(before, layouts, { excludeId: pdfId! });
    const placed = findFreeRectPlacement(rects, { x: 500, y: 120 }, defaultBlockSizeForType('PDF'));
    useEditorStore.getState().setBlockPositions([{ id: pdfId!, x: placed.x, y: placed.y }]);
    const after = useEditorStore.getState().document.blocks;
    const audio = after.find((b) => b.id === audioId!)!;
    const pdf = after.find((b) => b.id === pdfId!)!;
    expect(audio.position).toEqual({ x: 0, y: 0 });
    expect(pdf.position).toEqual({ x: placed.x, y: placed.y });
    const pdfSize = defaultBlockSizeForType('PDF');
    expect(noOverlap({ ...pdf.position, ...pdfSize }, { x: 0, y: 0, width: 1000, height: 150 })).toBe(true);
  });

  it('positions and `pinned` survive a payload round-trip (reload/hydration)', () => {
    const store = useEditorStore.getState();
    const audioId = store.insertBlockAt('AUDIO', 0);
    // A committed asset: asset-less shells are local-only by design (omitted
    // from the wire until the upload commits — see isLocalOnlyBlock), so the
    // round-trip fixture uses a persisted block.
    useEditorStore.getState().updateBlockData(audioId!, {
      assetId: '123e4567-e89b-12d3-a456-426614174000',
    });
    useEditorStore.getState().setBlockPositions([{ id: audioId!, x: 10, y: 20 }]);
    useEditorStore.getState().setAudioPinned(audioId!, true);
    const doc = useEditorStore.getState().document;
    const restored = payloadToDocument(documentToPayload(doc));
    expect(restored).not.toBeNull();
    const audio = restored!.blocks.find((b) => b.id === audioId!)!;
    expect(audio.position).toEqual({ x: 10, y: 20 });
    expect(audio.type).toBe('AUDIO');
    if (audio.type === 'AUDIO') expect(audio.data.pinned).toBe(true);
  });

  it('pin/unpin never moves the block and unpin removes the key (legacy shape)', () => {
    const store = useEditorStore.getState();
    const audioId = store.insertBlockAt('AUDIO', 0);
    useEditorStore.getState().setBlockPositions([{ id: audioId!, x: 120, y: 80 }]);
    useEditorStore.getState().setAudioPinned(audioId!, true);
    expect(useEditorStore.getState().document.blocks.find((b) => b.id === audioId!)?.position).toEqual({
      x: 120, y: 80,
    });
    useEditorStore.getState().setAudioPinned(audioId!, false);
    const audio = useEditorStore.getState().document.blocks.find((b) => b.id === audioId!)!;
    expect(audio.position).toEqual({ x: 120, y: 80 });
    if (audio.type === 'AUDIO') expect('pinned' in audio.data).toBe(false);
  });
});

describe('blockPlacement — purity (no drag/resize/layout regressions)', () => {
  it('never mutates the inputs (existing blocks keep exact positions)', () => {
    const existing: BlockRect[] = [{ x: 0, y: 0, width: 1000, height: 150 }];
    const snapshot = JSON.parse(JSON.stringify(existing));
    const base = { x: 500, y: 120 };
    findFreeRectPlacement(existing, base, defaultBlockSizeForType('PDF'));
    findFreeAudioRectPlacement(existing, { x: 0, y: 0 }, defaultBlockSizeForType('AUDIO'));
    expect(existing).toEqual(snapshot);
    expect(base).toEqual({ x: 500, y: 120 });
  });

  it('returns fresh objects (no shared references between placements)', () => {
    const first = findFreeRectPlacement([], { x: 1, y: 2 }, defaultBlockSizeForType('TEXT'));
    const second = findFreeRectPlacement([], { x: 1, y: 2 }, defaultBlockSizeForType('TEXT'));
    expect(first).toEqual(second);
    expect(first).not.toBe(second);
  });
});

/**
 * Initial placement of a NEW block inside the visible working area.
 *
 * Reported defect: a freshly added QUESTION_REFERENCE (SENTENCE_BUILDER paints
 * `width: min(640px, 92vw)`) was placed with the pane CENTRE as the block's
 * top-left CORNER and a 320 × 120 footprint, so the painted card ended up half
 * a card to the right and was clipped by the working area's right edge.
 */
describe('initial placement — the new block must fit the VISIBLE pane', () => {
  const QR_SIZE = defaultBlockSizeForType('QUESTION_REFERENCE');

  function inside(rect: BlockRect, visible: BlockRect): boolean {
    return (
      rect.x >= visible.x &&
      rect.y >= visible.y &&
      rect.x + rect.width <= visible.x + visible.width &&
      rect.y + rect.height <= visible.y + visible.height
    );
  }

  it('QUESTION_REFERENCE floor is the widest question card, never the TEXT fallback', () => {
    expect(defaultBlockSizeForType('QUESTION_REFERENCE')).toEqual({ width: 640, height: 400 });
    expect(QR_SIZE.width).toBeGreaterThan(defaultBlockSizeForType('TEXT').width);
  });

  describe('footprintForNewBlock', () => {
    it('is the type floor when nothing of the type has been measured yet', () => {
      expect(footprintForNewBlock('QUESTION_REFERENCE')).toEqual(QR_SIZE);
      expect(footprintForNewBlock('QUESTION_REFERENCE', [])).toEqual(QR_SIZE);
    });

    it('grows per axis to the largest measured card of the same type, never below the floor', () => {
      // A content-driven SENTENCE_BUILDER card paints taller than the floor.
      expect(footprintForNewBlock('QUESTION_REFERENCE', [{ width: 640, height: 520 }])).toEqual({
        width: 640,
        height: 520,
      });
      // The widest and the tallest card may be different nodes: per-axis max.
      expect(
        footprintForNewBlock('QUESTION_REFERENCE', [
          { width: 700, height: 410 },
          { width: 640, height: 520 },
        ]),
      ).toEqual({ width: 700, height: 520 });
      // A measurement below the floor never shrinks the reservation.
      expect(footprintForNewBlock('QUESTION_REFERENCE', [{ width: 200, height: 100 }])).toEqual(QR_SIZE);
    });

    it('ignores unusable measurements instead of poisoning the footprint', () => {
      // A NaN width contributes nothing; the finite height still counts.
      expect(
        footprintForNewBlock('QUESTION_REFERENCE', [
          { width: Number.NaN, height: 500 },
          { width: 640, height: Number.POSITIVE_INFINITY },
        ]),
      ).toEqual({ width: 640, height: 500 });
      // Only non-finite values → the floor.
      expect(
        footprintForNewBlock('QUESTION_REFERENCE', [
          { width: Number.NaN, height: Number.NaN },
          { width: Number.POSITIVE_INFINITY, height: Number.NEGATIVE_INFINITY },
        ]),
      ).toEqual(QR_SIZE);
    });
  });

  describe('visiblePaneRect', () => {
    it('is the pane top-left corner plus pane px divided by the live zoom', () => {
      expect(visiblePaneRect({ x: 0, y: 0, zoom: 1 }, 1200, 700)).toEqual({
        x: 0,
        y: 0,
        width: 1200,
        height: 700,
      });
      // Panned + zoomed: at zoom 1.5 the pane covers FEWER flow units.
      const panned = visiblePaneRect({ x: -440, y: -274.5, zoom: 1.5 }, 900, 600)!;
      expect(panned.x).toBeCloseTo(293.3333, 3);
      expect(panned.y).toBeCloseTo(183, 3);
      expect(panned.width).toBeCloseTo(600, 3);
      expect(panned.height).toBeCloseTo(400, 3);
    });

    it('returns null without usable pane geometry (caller keeps its previous base)', () => {
      expect(visiblePaneRect(null, 1200, 700)).toBeNull();
      expect(visiblePaneRect({ x: 0, y: 0, zoom: 0 }, 1200, 700)).toBeNull();
      expect(visiblePaneRect({ x: 0, y: 0, zoom: 1 }, 0, 700)).toBeNull();
      expect(visiblePaneRect({ x: 0, y: 0, zoom: 1 }, 1200, Number.NaN)).toBeNull();
      expect(visiblePaneRect({ x: 0, y: 0, zoom: 1 }, -10, 700)).toBeNull();
    });
  });

  describe('fitBaseInVisiblePane', () => {
    it('centres the footprint horizontally and anchors it at the pane top inset', () => {
      expect(fitBaseInVisiblePane({ x: 0, y: 0, width: 1200, height: 700 }, QR_SIZE)).toEqual({
        x: (1200 - QR_SIZE.width) / 2,
        y: INSERTION_PADDING,
      });
    });

    it('centres while the surplus allows it and clamps to the inset when it does not', () => {
      // Surplus 60 px ≥ 2 × padding → the centred slot is already inside.
      const wide = { x: 0, y: 0, width: 700, height: 500 };
      expect(fitBaseInVisiblePane(wide, QR_SIZE)).toEqual({
        x: (700 - QR_SIZE.width) / 2,
        y: INSERTION_PADDING,
      });
      // Surplus 20 px < 2 × padding → centring (x = 10) would eat the inset,
      // so the clamp pulls the card to the left inset and it stays in the pane.
      const tight = { x: 0, y: 0, width: 660, height: 500 };
      const base = fitBaseInVisiblePane(tight, QR_SIZE)!;
      expect(base.x).toBe(INSERTION_PADDING);
      expect(base.x + QR_SIZE.width).toBeLessThanOrEqual(tight.width);
    });

    it('collapses to the pane inset when the footprint is wider than the pane', () => {
      expect(fitBaseInVisiblePane({ x: 100, y: 50, width: 400, height: 300 }, QR_SIZE)).toEqual({
        x: 100 + INSERTION_PADDING,
        y: 50 + INSERTION_PADDING,
      });
    });

    it('honours padding and refuses unusable geometry instead of producing NaN', () => {
      const visible = { x: 10, y: 20, width: 1200, height: 700 };
      expect(fitBaseInVisiblePane(visible, QR_SIZE, 0)).toEqual({ x: 10 + (1200 - 640) / 2, y: 20 });
      expect(fitBaseInVisiblePane(null, QR_SIZE)).toBeNull();
      expect(fitBaseInVisiblePane({ ...visible, x: Number.NaN }, QR_SIZE)).toBeNull();
    });
  });

  describe('computeAppendedBlockPlacement — below existing content, inside the pane', () => {
    it('places the first card at the visible top-left column, not the centre', () => {
      const visible = { x: 0, y: 0, width: 1200, height: 700 };
      const placed = computeAppendedBlockPlacement([], QR_SIZE, visible);
      expect(placed).toEqual({ x: 0, y: INSERTION_PADDING });
      expect(inside({ ...placed, ...QR_SIZE }, visible)).toBe(true);
    });

    it.each([
      [1200, 700],
      [900, 600],
      [1440, 900],
      [700, 500],
    ])('keeps a new SENTENCE_BUILDER wholly inside a %i×%i pane', (width, height) => {
      const visible = { x: 0, y: 0, width, height };
      const placed = computeAppendedBlockPlacement([], QR_SIZE, visible);
      expect(inside({ ...placed, ...QR_SIZE }, visible)).toBe(true);
      // The chain column is the visible edge, never a centred right-hand slot.
      expect(placed.x).toBe(visible.x);
      expect(placed.y).toBe(visible.y + INSERTION_PADDING);
    });

    it('appends directly below the lowest existing block with STACK_GAP', () => {
      const visible = { x: 0, y: 0, width: 1200, height: 1000 };
      const existing: BlockRect[] = [{ x: 0, y: INSERTION_PADDING, width: 320, height: 120 }];
      const placed = computeAppendedBlockPlacement(existing, QR_SIZE, visible);
      expect(placed).toEqual({
        x: 0,
        y: existing[0].y + existing[0].height + STACK_GAP,
      });
      expect(rectsOverlap({ ...placed, ...QR_SIZE }, existing[0])).toBe(false);
    });

    it('keeps a second card in the SAME column instead of cascading right', () => {
      // 1000-tall pane: two 400-tall cards plus the inset and STACK_GAP fit,
      // so the second lands strictly below the first in the same column.
      const visible = { x: 0, y: 0, width: 1200, height: 1000 };
      const first = computeAppendedBlockPlacement([], QR_SIZE, visible);
      const second = computeAppendedBlockPlacement([{ ...first, ...QR_SIZE }], QR_SIZE, visible);
      expect(second.x).toBe(first.x);
      expect(second.y).toBe(first.y + QR_SIZE.height + STACK_GAP);
      expect(rectsOverlap({ ...second, ...QR_SIZE }, { ...first, ...QR_SIZE })).toBe(false);
      expect(second.y + QR_SIZE.height).toBeLessThanOrEqual(visible.height);
    });

    it('starts at the VISIBLE pane origin for a panned/zoomed camera', () => {
      // 1200×900 px pane at zoom 1.5 and pan (-300, -150) → visible flow
      // origin (200, 100), 800×600 flow units.
      const visible = visiblePaneRect({ x: -300, y: -150, zoom: 1.5 }, 1200, 900)!;
      const placed = computeAppendedBlockPlacement([], QR_SIZE, visible);
      expect(placed.x).toBe(visible.x);
      expect(placed.y).toBe(visible.y + INSERTION_PADDING);
      expect(inside({ ...placed, ...QR_SIZE }, visible)).toBe(true);
    });

    it('uses the visible LEFT edge when the content origin is off-screen right', () => {
      // viewport x = +800 shifts flow content right: visible flow x = -800 and
      // the canonical x = 0 column is off-screen. The card must still start at
      // the pane's left edge, never at its right edge.
      const visible = visiblePaneRect({ x: 800, y: 0, zoom: 1 }, 1200, 700)!;
      const placed = computeAppendedBlockPlacement([], QR_SIZE, visible);
      expect(placed.x).toBe(visible.x);
      expect(placed.y).toBe(visible.y + INSERTION_PADDING);
      expect(placed.x + QR_SIZE.width).toBeLessThanOrEqual(visible.x + visible.width);
    });

    it('goes BELOW the content when the pane cannot hold it (never on top of a block)', () => {
      // 700-tall pane can hold only one 400-tall card: the preferred row below
      // the first card (432) is past `maxY` (284).
      //
      // The old contract kept the card INSIDE the pane and accepted the
      // overlap (the least-overlap slot) — that is the reported defect: a new
      // INPUT/FILL_GAPS question card covered the lower part of the
      // SENTENCE_BUILDER above it. The canvas is unbounded and pannable, so
      // the card now lands BELOW the content instead: the no-overlap invariant
      // wins over the "inside the pane" preference.
      const visible = { x: 0, y: 0, width: 1200, height: 700 };
      const existing: BlockRect[] = [{ x: 0, y: INSERTION_PADDING, width: 640, height: 400 }];
      const snapshot = JSON.parse(JSON.stringify(existing));
      const placed = computeAppendedBlockPlacement(existing, QR_SIZE, visible);
      // Strict rectangle intersection (both axes) against the existing block.
      expect(rectsOverlap({ ...placed, ...QR_SIZE }, existing[0])).toBe(false);
      // Below the existing block, with the standard gap.
      expect(placed.y).toBe(existing[0].y + existing[0].height + STACK_GAP);
      // The chain column is preserved.
      expect(placed.x).toBe(0);
      // The input is never mutated.
      expect(existing).toEqual(snapshot);
    });

    it('appends below contentBounds.bottom + STACK_GAP even when that row is outside the viewport', () => {
      const visible = { x: 0, y: 0, width: 1200, height: 700 };
      const existing: BlockRect[] = [{ x: 0, y: 0, width: 1200, height: 1500 }];
      const placed = computeAppendedBlockPlacement(existing, QR_SIZE, visible, 'down');
      // The row is below the last existing block and outside the visible pane;
      // the canvas is unbounded and panning can bring it into view.
      expect(placed.y).toBe(1500 + STACK_GAP);
      expect(placed.y).toBeGreaterThan(visible.y + visible.height);
      expect(rectsOverlap({ ...placed, ...QR_SIZE }, existing[0])).toBe(false);
    });

    it('keeps the left edge (header/controls) accessible when the pane is narrower than the card', () => {
      // zoom 2 → the 1200×700 px pane covers only 600×350 flow units, i.e. the
      // 640-wide card cannot fit. The card's left edge stays at the pane edge
      // instead of being pushed further right.
      const visible = visiblePaneRect({ x: 0, y: 0, zoom: 2 }, 1200, 700)!;
      const placed = computeAppendedBlockPlacement([], QR_SIZE, visible);
      expect(placed.x).toBe(visible.x);
      expect(placed.y).toBe(visible.y + INSERTION_PADDING);
    });

    it('is a fixed point: settled geometry never moves the block a second time', () => {
      const visible = { x: 0, y: 0, width: 1200, height: 1000 };
      const first = computeAppendedBlockPlacement([], QR_SIZE, visible);
      const again = computeAppendedBlockPlacement([], QR_SIZE, visible);
      expect(again).toEqual(first);
    });

    it('without pane geometry uses the legacy below/cascade (no regression)', () => {
      const occupied: BlockRect[] = [{ x: 500, y: 300, width: 320, height: 120 }];
      expect(computeAppendedBlockPlacement(occupied, QR_SIZE, null)).toEqual(
        findFreeAudioRectPlacement(
          occupied,
          { x: 0, y: 300 + 120 + STACK_GAP },
          QR_SIZE,
        ),
      );
      expect(computeAppendedBlockPlacement([], QR_SIZE, null)).toEqual({
        x: 0,
        y: CONTENT_ORIGIN_POSITION.y,
      });
    });
  });

  describe('computeNewBlockPlacement with the visible pane (TEXT/generic)', () => {
    const TEXT_SIZE = defaultBlockSizeForType('TEXT');

    it('centres TEXT at the pane top inset (unchanged generic contract)', () => {
      const visible = { x: 0, y: 0, width: 1200, height: 700 };
      const placed = computeNewBlockPlacement('TEXT', { x: 600, y: 350 }, [], TEXT_SIZE, visible);
      expect(placed).toEqual({ x: (1200 - TEXT_SIZE.width) / 2, y: INSERTION_PADDING });
      expect(inside({ ...placed, ...TEXT_SIZE }, visible)).toBe(true);
    });

    it('fits TEXT in a zoomed pane (flow units scale with zoom)', () => {
      const visible = visiblePaneRect({ x: 0, y: 0, zoom: 0.5 }, 1200, 700)!;
      const placed = computeNewBlockPlacement('TEXT', { x: 600, y: 350 }, [], TEXT_SIZE, visible);
      expect(inside({ ...placed, ...TEXT_SIZE }, visible)).toBe(true);
    });

    it('without pane geometry keeps the legacy base/cascade for every type', () => {
      const base = { x: 500, y: 300 };
      for (const type of ['TEXT', 'PDF', 'IMAGE', 'MATH']) {
        expect(computeNewBlockPlacement(type, base, [], undefined, null)).toEqual(
          findFreeRectPlacement([], base, defaultBlockSizeForType(type)),
        );
      }
      const occupied: BlockRect[] = [{ x: 500, y: 300, width: 320, height: 120 }];
      expect(computeNewBlockPlacement('AUDIO', base, occupied)).toEqual(
        findFreeAudioRectPlacement(occupied, base, defaultBlockSizeForType('AUDIO')),
      );
      expect(computeNewBlockPlacement('QUESTION_REFERENCE', base, occupied, QR_SIZE)).toEqual(
        findFreeAudioRectPlacement(occupied, base, QR_SIZE),
      );
    });

    it('places a generic block below contentBounds.bottom + STACK_GAP when the pane is full', () => {
      const visible = { x: 0, y: 0, width: 1200, height: 700 };
      const size = defaultBlockSizeForType('TEXT');
      const existing: BlockRect[] = [{ x: 0, y: 0, width: 1200, height: 900 }];
      const placed = computeNewBlockPlacement(
        'TEXT',
        { x: visible.width / 2, y: visible.height / 2 },
        existing,
        size,
        visible,
      );

      expect(placed.y).toBe(900 + STACK_GAP);
      expect(placed.y).toBeGreaterThan(visible.y + visible.height);
      expect(rectsOverlap({ ...placed, ...size }, existing[0])).toBe(false);
    });

    it('uses the full STACK_GAP when the cascade lands just below content inside the pane', () => {
      const visible = { x: 0, y: 0, width: 1200, height: 700 };
      const size = defaultBlockSizeForType('TEXT');
      const existing: BlockRect[] = [{ x: 0, y: 0, width: 1200, height: 650 }];
      const placed = computeNewBlockPlacement(
        'TEXT',
        { x: visible.width / 2, y: visible.height / 2 },
        existing,
        size,
        visible,
      );

      expect(placed.y).toBe(650 + STACK_GAP);
      expect(rectsOverlap({ ...placed, ...size }, existing[0])).toBe(false);
    });

    it('centred placement also falls below content + STACK_GAP when the pane is full', () => {
      const visible = { x: 0, y: 0, width: 1200, height: 700 };
      const size = placementFootprintForType('IMAGE', visible);
      const existing: BlockRect[] = [{ x: 0, y: 0, width: 1200, height: 900 }];
      const placed = computeCenteredBlockPlacement(
        'IMAGE',
        { x: visible.width / 2, y: visible.height / 2 },
        existing,
        size,
        visible,
      );

      expect(placed.y).toBe(900 + STACK_GAP);
      expect(placed.y).toBeGreaterThan(visible.y + visible.height);
      expect(rectsOverlap({ ...placed, ...size }, existing[0])).toBe(false);
    });

    it('with visible = null and base = centre - size/2 keeps the block centred on BOTH axes', () => {
      const size = defaultBlockSizeForType('IMAGE');
      const center = { x: 700, y: 450 };
      const base = {
        x: center.x - size.width / 2,
        y: center.y - size.height / 2,
      };

      const placed = computeNewBlockPlacement('IMAGE', base, [], size, null);

      expect(placed).toEqual(base);
      expect(placed.x + size.width / 2).toBe(center.x);
      expect(placed.y + size.height / 2).toBe(center.y);
    });
  });
});

/**
 * THE REPORTED DEFECT: a newly added text QUESTION_REFERENCE (INPUT /
 * FILL_GAPS) covered the lower part of the block above it.
 *
 * Two causes, both in the ADD path:
 * 1. `findFreePlacementInPane` clamped the row into the visible pane and, when
 *    no free slot existed, returned the LEAST-OVERLAP slot — the new card was
 *    deliberately placed ON TOP of the SENTENCE_BUILDER above it.
 * 2. A neighbour whose painted size was unknown was reserved with its small
 *    per-type floor (640 × 400 for a question card) while the painted card is
 *    content-driven and much taller (the full question text + N inline fields).
 *
 * The fix: the row is never clamped back into the pane (the canvas is
 * pannable — the card goes BELOW the content), and the reserved rects are the
 * CONSERVATIVE ones (`documentBlocksToRects` → `conservativeRects`).
 *
 * Every assertion below compares the REAL rectangles (width AND height), not
 * a single coordinate.
 */
describe('ADD placement — a new question card never covers the block above it', () => {
  const QR_SIZE = defaultBlockSizeForType('QUESTION_REFERENCE');

  /** The painted card of a tall SENTENCE_BUILDER (the block above). */
  const PAINTED_SENTENCE_BUILDER = { width: 640, height: 580 } as const;
  /** The editor pane in flow units. */
  const PANE = { x: 0, y: 0, width: 1200, height: 700 } as const;

  function rectsTouch(a: BlockRect, b: BlockRect): boolean {
    return rectsOverlap(a, b);
  }

  it('places the new card below a MEASURED tall SENTENCE_BUILDER', () => {
    // The canvas measured the card: 580 tall (the SentenceBuilderPlayer is
    // content-driven), not the 400 floor.
    const measuredSizes = new Map([['sb', { width: 640, height: 580 }]]);
    const existing = documentBlocksToRects(
      [{ id: 'sb', type: 'QUESTION_REFERENCE', position: { x: 0, y: 16 } }],
      new Map(),
      { measuredSizes },
    );
    expect(existing[0]).toEqual({ x: 0, y: 16, width: 640, height: 580 });

    const placed = computeAppendedBlockPlacement(existing, QR_SIZE, PANE, 'down');
    const newCard: BlockRect = { ...placed, ...QR_SIZE };
    const paintedAbove: BlockRect = { x: 0, y: 16, ...PAINTED_SENTENCE_BUILDER };

    // The real intersection test — both axes, real width and height.
    expect(rectsTouch(newCard, paintedAbove)).toBe(false);
    // Below the painted body of the block above.
    expect(placed.y).toBeGreaterThanOrEqual(paintedAbove.y + paintedAbove.height);
  });

  it('reserves an UNMEASURED neighbour at the tallest MEASURED sibling size', () => {
    // The canvas could not measure one card (React Flow drops the internal
    // `measured` entry on every node rebuild). The reserved rect must NOT be
    // the 400 px floor of a question card: the honest estimate is the tallest
    // MEASURED card of the same type.
    const existing = documentBlocksToRects(
      [
        { id: 'sb', type: 'QUESTION_REFERENCE', position: { x: 0, y: 16 } },
        { id: 'sb-measured', type: 'QUESTION_REFERENCE', position: { x: 0, y: 900 } },
      ],
      new Map(),
      {
        measuredSizes: new Map([['sb-measured', { width: 640, height: 580 }]]),
      },
    );
    // The unmeasured card is reserved as tall as the measured sibling.
    expect(existing[0].height).toBe(580);
    expect(existing[0].height).toBeGreaterThan(QR_SIZE.height);

    const placed = computeAppendedBlockPlacement(existing, QR_SIZE, PANE, 'down');
    const newCard: BlockRect = { ...placed, ...QR_SIZE };
    // No overlap with either reserved rect (the real intersection test).
    for (const rect of existing) {
      expect(rectsTouch(newCard, rect)).toBe(false);
    }
  });

  it('grows the reservation with the tallest measured card of the same type', () => {
    // A measured SENTENCE_BUILDER (700) is the honest estimate for an
    // unmeasured question card of the same type — the same rule the Add flow
    // uses for a new block (`footprintForNewBlock`).
    const footprints = blockFootprints(
      [
        { id: 'sb', type: 'QUESTION_REFERENCE', position: { x: 0, y: 16 } },
        { id: 'sb2', type: 'QUESTION_REFERENCE', position: { x: 0, y: 1400 } },
      ],
      new Map(),
      { measuredSizes: new Map([['sb2', { width: 640, height: 700 }]]) },
    );
    const rects = conservativeRects(footprints);
    // The unmeasured card is reserved as tall as the tallest measured sibling.
    expect(rects[0].height).toBe(700);
    // The measured card keeps its exact size.
    expect(rects[1]).toEqual({ x: 0, y: 1400, width: 640, height: 700 });
  });

  it('never covers a block above for a short INPUT and a long FILL_GAPS card', () => {
    // The card height depends on the CONTENT (the question text + the inline
    // answer fields), so both a short and a long variant are checked.
    for (const paintedHeight of [220, 480, 700]) {
      const existing = documentBlocksToRects(
        [{ id: 'sb', type: 'QUESTION_REFERENCE', position: { x: 0, y: 16 } }],
        new Map(),
        { measuredSizes: new Map([['sb', { width: 640, height: paintedHeight }]]) },
      );
      const placed = computeAppendedBlockPlacement(existing, QR_SIZE, PANE, 'down');
      const newCard: BlockRect = { ...placed, ...QR_SIZE };
      const paintedAbove: BlockRect = { x: 0, y: 16, width: 640, height: paintedHeight };
      expect(rectsTouch(newCard, paintedAbove)).toBe(false);
      expect(placed.y).toBeGreaterThanOrEqual(16 + paintedHeight);
    }
  });

  it('keeps the chain free after the card GREW (student view loaded)', () => {
    // The card was added with the 400 floor reserved, then grew to 700 when
    // the student view (the inline answer fields) loaded. The NEXT card must
    // clear the GROWN card — the reservation follows the real measurement.
    const grown = documentBlocksToRects(
      [{ id: 'qr', type: 'QUESTION_REFERENCE', position: { x: 0, y: 16 } }],
      new Map(),
      { measuredSizes: new Map([['qr', { width: 640, height: 700 }]]) },
    );
    const placed = computeAppendedBlockPlacement(grown, QR_SIZE, PANE, 'down');
    const nextCard: BlockRect = { ...placed, ...QR_SIZE };
    const paintedGrown: BlockRect = { x: 0, y: 16, width: 640, height: 700 };
    expect(rectsTouch(nextCard, paintedGrown)).toBe(false);
    expect(placed.y).toBeGreaterThanOrEqual(16 + 700);
  });

  it('reserves the question card at its real (capped) measured width', () => {
    // The text card uses the working area, capped at the comfortable 860 px
    // measure, so the React Flow node measures 860 flow units — the placement
    // must reserve that REAL rectangle, not the 640 px type floor, or the next
    // card would be planned inside it.
    const measuredSizes = new Map([['qr', { width: 860, height: 320 }]]);
    const existing = documentBlocksToRects(
      [{ id: 'qr', type: 'QUESTION_REFERENCE', position: { x: 0, y: 16 } }],
      new Map(),
      { measuredSizes },
    );
    expect(existing[0]).toEqual({ x: 0, y: 16, width: 860, height: 320 });

    // The new card of the same type reserves the widest measured card.
    const footprint = footprintForNewBlock('QUESTION_REFERENCE', [measuredSizes.get('qr')!]);
    expect(footprint.width).toBe(860);

    const placed = computeAppendedBlockPlacement(existing, footprint, PANE, 'down');
    const newCard: BlockRect = { ...placed, ...footprint };
    // No intersection with the painted card above.
    expect(rectsTouch(newCard, existing[0])).toBe(false);
    // The card fits the working area horizontally.
    expect(placed.x + footprint.width).toBeLessThanOrEqual(PANE.x + PANE.width);
  });

  it('does not treat a card in another plane as an obstacle', () => {
    // A PINNED AUDIO lives in the editor-level pinned band: it reserves no
    // canvas rect, so a new card is not pushed down by it.
    const rects = documentBlocksToRects(
      [
        {
          id: 'audio',
          type: 'AUDIO',
          position: { x: 0, y: 0 },
          data: { pinned: true },
        },
      ],
      new Map(),
      { liveAudioWidth: 1000 },
    );
    expect(rects).toHaveLength(0);
    const placed = computeAppendedBlockPlacement(rects, QR_SIZE, PANE, 'down');
    expect(placed.y).toBe(PANE.y + INSERTION_PADDING);
  });

  it('keeps the move-to-top command free of overlaps as well', () => {
    // The two commands share the reserved rects, so a card moved to the top
    // cannot land on a block either.
    const measured = new Map([
      ['sb', { width: 640, height: 580 }],
      ['mover', { width: 640, height: 700 }],
    ]);
    const existing = documentBlocksToRects(
      [
        { id: 'sb', type: 'QUESTION_REFERENCE', position: { x: 0, y: 16 } },
        { id: 'mover', type: 'QUESTION_REFERENCE', position: { x: 0, y: 900 } },
      ],
      new Map(),
      { measuredSizes: measured },
    );
    const mover = existing[1];
    const above = existing[0];
    const target = resolveMoveToTopPosition(
      { ...mover },
      [above],
      STACK_GAP,
      PANE,
    );
    expect(target).not.toBeNull();
    const moved: BlockRect = { x: target!.x, y: target!.y, width: mover.width, height: mover.height };
    expect(rectsTouch(moved, above)).toBe(false);
  });
});
