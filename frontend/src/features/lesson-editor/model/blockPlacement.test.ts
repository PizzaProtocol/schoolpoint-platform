import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_BLOCK_POSITION,
  PLACEMENT_STEP,
  STACK_GAP,
  audioInitialBase,
  blockToRect,
  defaultBlockSizeForType,
  documentBlocksToRects,
  findAnchorBlock,
  findFreeAudioRectPlacement,
  findFreeRectPlacement,
  measuredToFlowSize,
  placeBelowRect,
  rectsOverlap,
  viewportTopLeftCorner,
  type BlockRect,
} from './blockLayout';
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
    expect(blockToRect({ x: 5, y: 5 }, 'TEXT', null)).toEqual({ x: 5, y: 5, width: 320, height: 120 });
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
