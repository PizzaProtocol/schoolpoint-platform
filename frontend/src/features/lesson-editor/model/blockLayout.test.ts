import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  STACK_GAP,
  TEXT_BLOCK_PANE_MARGIN,
  alignBlocksVertically,
  areLayoutMapsEqual,
  AUDIO_ORIGIN_POSITION,
  audioFlowWidth,
  audioInitialBase,
  clampTextBlockWidth,
  clearBlockLayouts,
  maxTextBlockFlowWidth,
  COLLAPSED_PDF_HEIGHT,
  computeVerticalStackCorrections,
  createSettlePoll,
  DEFAULT_BLOCK_POSITION,
  blockToRect,
  findAnchorBlock,
  findFreeAudioPlacement,
  findFreeBlockPlacement,
  isSameBlockLayout,
  loadBlockLayouts,
  paintedCardFlowSize,
  placeBelowRect,
  removeBlockLayout,
  resolveContentHeightShift,
  resolveCopyColumnX,
  saveBlockLayout,
  shiftBlocksBelow,
  VERTICAL_FLOW_GAP,
  viewportTopLeftCorner,
} from './blockLayout';

describe('blockLayout (client-side layout overlay)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('returns an empty map when nothing was stored', () => {
    expect(loadBlockLayouts(42).size).toBe(0);
  });

  it('round-trips a saved position', () => {
    saveBlockLayout(42, 'block-1', { x: 150.5, y: -80 });
    const layouts = loadBlockLayouts(42);
    expect(layouts.get('block-1')).toEqual({ x: 150.5, y: -80 });
  });

  it('round-trips a position with a user-resized width and height', () => {
    saveBlockLayout(42, 'block-1', { x: 150.5, y: -80, width: 640, height: 300 });
    const layouts = loadBlockLayouts(42);
    expect(layouts.get('block-1')).toEqual({ x: 150.5, y: -80, width: 640, height: 300 });
  });

  it('round-trips a width-only resize (height stays content-driven)', () => {
    saveBlockLayout(42, 'block-1', { x: 10, y: 12, width: 480 });
    const layouts = loadBlockLayouts(42);
    expect(layouts.get('block-1')).toEqual({ x: 10, y: 12, width: 480 });
  });

  it('replaces the whole entry: saving a bare position drops a stored size', () => {
    saveBlockLayout(42, 'block-1', { x: 10, y: 12, width: 480 });
    // Callers that only move a block must merge the stored size in (see
    // CanvasViewport) — the primitive itself is a full replace.
    saveBlockLayout(42, 'block-1', { x: 200, y: 300 });
    expect(loadBlockLayouts(42).get('block-1')).toEqual({ x: 200, y: 300 });
  });

  it('keeps a valid position when the stored size fields are malformed', () => {
    localStorage.setItem(
      'sp.lesson-editor.layout.v1.9',
      JSON.stringify({ id1: { x: 5, y: 7, width: 'wide', height: -1 } }),
    );
    expect(loadBlockLayouts(9).get('id1')).toEqual({ x: 5, y: 7 });
  });

  it('isolates layouts per lesson', () => {
    saveBlockLayout(1, 'block-a', { x: 10, y: 10 });
    expect(loadBlockLayouts(2).size).toBe(0);
    expect(loadBlockLayouts(1).get('block-a')).toEqual({ x: 10, y: 10 });
  });

  it('overwrites a position for the same block id', () => {
    saveBlockLayout(1, 'block-a', { x: 10, y: 10 });
    saveBlockLayout(1, 'block-a', { x: 200, y: 300 });
    expect(loadBlockLayouts(1).get('block-a')).toEqual({ x: 200, y: 300 });
  });

  it('ignores malformed payloads and falls back to defaults', () => {
    localStorage.setItem('sp.lesson-editor.layout.v1.7', '{broken json');
    expect(loadBlockLayouts(7).size).toBe(0);
    localStorage.setItem('sp.lesson-editor.layout.v1.8', JSON.stringify({ id1: { x: 'oops', y: 5 } }));
    expect(loadBlockLayouts(8).size).toBe(0);
    expect(DEFAULT_BLOCK_POSITION).toEqual({ x: 160, y: 120 });
  });

  it('clears the layout for a lesson', () => {
    saveBlockLayout(1, 'block-a', { x: 1, y: 2 });
    clearBlockLayouts(1);
    expect(loadBlockLayouts(1).size).toBe(0);
  });

  it('removes a single block layout without touching the others', () => {
    saveBlockLayout(1, 'a', { x: 1, y: 2 });
    saveBlockLayout(1, 'b', { x: 3, y: 4 });
    removeBlockLayout(1, 'a');
    const layouts = loadBlockLayouts(1);
    expect(layouts.get('a')).toBeUndefined();
    expect(layouts.get('b')).toEqual({ x: 3, y: 4 });
  });

  it('removing an unknown id is a no-op', () => {
    saveBlockLayout(1, 'a', { x: 1, y: 2 });
    removeBlockLayout(1, 'missing');
    expect(loadBlockLayouts(1).get('a')).toEqual({ x: 1, y: 2 });
  });

  it('drops the storage key when the last layout is removed', () => {
    saveBlockLayout(1, 'a', { x: 1, y: 2 });
    removeBlockLayout(1, 'a');
    expect(localStorage.getItem('sp.lesson-editor.layout.v1.1')).toBeNull();
    expect(loadBlockLayouts(1).size).toBe(0);
  });
});

describe('blockLayout content equality (render-loop guard)', () => {
  it('treats identical layouts as equal even with different object identities', () => {
    expect(isSameBlockLayout({ x: 10, y: 20, width: 640, height: 300 }, { x: 10, y: 20, width: 640, height: 300 })).toBe(true);
  });

  it('detects real size changes (PDF ResizeObserver churn must not be swallowed when different)', () => {
    expect(isSameBlockLayout({ x: 10, y: 20, width: 640 }, { x: 10, y: 20, width: 641 })).toBe(false);
    expect(isSameBlockLayout(undefined, { x: 0, y: 0 })).toBe(false);
  });

  it('compares insertion relations by value, not reference', () => {
    const a = { x: 0, y: 0, insertion: { textBlockId: 't', paragraphIndex: 1, gapHeight: 96 } };
    const b = { x: 0, y: 0, insertion: { textBlockId: 't', paragraphIndex: 1, gapHeight: 96 } };
    expect(isSameBlockLayout(a, b)).toBe(true);
    expect(isSameBlockLayout(a, { ...b, insertion: { ...b.insertion, gapHeight: 97 } })).toBe(false);
  });

  it('treats recreated Maps with identical entries as equal (loop-breaker)', () => {
    const a = new Map([['n1', { x: 10, y: 20, width: 100 }]]);
    const b = new Map([['n1', { x: 10, y: 20, width: 100 }]]);
    expect(a).not.toBe(b);
    expect(areLayoutMapsEqual(a, b)).toBe(true);
  });

  it('detects added/removed/changed entries', () => {
    const base = new Map([['n1', { x: 10, y: 20 }]]);
    expect(areLayoutMapsEqual(base, new Map([['n1', { x: 10, y: 20 }], ['n2', { x: 0, y: 0 }]]))).toBe(false);
    expect(areLayoutMapsEqual(base, new Map([['n1', { x: 11, y: 20 }]]))).toBe(false);
  });
});

describe('blockLayout — AUDIO top-left placement', () => {
  it('anchors a fresh AUDIO block at the content origin without a viewport', () => {
    expect(AUDIO_ORIGIN_POSITION).toEqual({ x: 0, y: 0 });
    expect(audioInitialBase(null)).toEqual({ x: 0, y: 0 });
  });

  it('uses the visible viewport corner when available (never a hardcoded 0,0)', () => {
    expect(audioInitialBase({ x: 240, y: 130 })).toEqual({ x: 240, y: 130 });
  });

  it('returns a fresh object so callers cannot mutate the canonical anchor', () => {
    const base = audioInitialBase(null);
    base.x = 999;
    expect(AUDIO_ORIGIN_POSITION).toEqual({ x: 0, y: 0 });
    expect(audioInitialBase(null)).toEqual({ x: 0, y: 0 });
  });

  it('lands a new AUDIO block exactly on the free top-left corner', () => {
    const layouts = new Map([['other', { x: 400, y: 300 }]]);
    expect(findFreeBlockPlacement(layouts, audioInitialBase({ x: 0, y: 0 }))).toEqual({ x: 0, y: 0 });
  });

  it('cascades an AUDIO block only when the corner is occupied', () => {
    const layouts = new Map([['other', { x: 0, y: 0 }]]);
    expect(findFreeBlockPlacement(layouts, audioInitialBase({ x: 0, y: 0 }))).toEqual({ x: 40, y: 40 });
  });

  it('keeps the center-based placement for non-AUDIO blocks untouched', () => {
    const layouts = new Map<string, { x: number; y: number }>();
    expect(findFreeBlockPlacement(layouts, { x: 500, y: 300 })).toEqual({ x: 500, y: 300 });
  });
});

describe('blockLayout — viewportTopLeftCorner (AUDIO DOM anchor)', () => {
  it('maps the identity viewport to the content origin', () => {
    expect(viewportTopLeftCorner({ x: 0, y: 0, zoom: 1 })).toEqual({ x: 0, y: 0 });
  });

  it('inverts pan/zoom so the node renders at pane-relative (0, 0)', () => {
    // Real fitView numbers from a live Chromium probe (TEXT framed at
    // translate(-440, -274.5) scale(1.5)): the AUDIO corner must satisfy
    // corner * zoom + viewport == (0, 0), i.e. land exactly on the pane corner.
    const corner = viewportTopLeftCorner({ x: -440, y: -274.5, zoom: 1.5 })!;
    expect(corner.x).toBeCloseTo(293.333, 3);
    expect(corner.y).toBeCloseTo(183, 3);
    expect(corner.x * 1.5 + -440).toBeCloseTo(0, 6);
    expect(corner.y * 1.5 + -274.5).toBeCloseTo(0, 6);
  });

  it('holds the pane-corner invariant for an arbitrary viewport', () => {
    const viewport = { x: 123.5, y: -456.25, zoom: 0.75 };
    const corner = viewportTopLeftCorner(viewport)!;
    expect(corner.x * viewport.zoom + viewport.x).toBeCloseTo(0, 9);
    expect(corner.y * viewport.zoom + viewport.y).toBeCloseTo(0, 9);
  });

  it('returns null when no usable viewport is available', () => {
    expect(viewportTopLeftCorner(null)).toBeNull();
    expect(viewportTopLeftCorner(undefined)).toBeNull();
    expect(viewportTopLeftCorner({ x: 0, y: 0, zoom: 0 })).toBeNull();
    expect(viewportTopLeftCorner({ x: 0, y: 0, zoom: -1 })).toBeNull();
    expect(viewportTopLeftCorner({ x: NaN, y: 0, zoom: 1 })).toBeNull();
    expect(viewportTopLeftCorner({ x: 0, y: Infinity, zoom: 1 })).toBeNull();
  });
});

describe('blockLayout — audioFlowWidth (full-width derivation)', () => {
  it('derives the flow width from the pane width and zoom', () => {
    expect(audioFlowWidth(1280, 1, 260)).toBeCloseTo(1280, 9);
    expect(audioFlowWidth(1280, 1.5, 260)).toBeCloseTo(853.333, 3);
    expect(audioFlowWidth(1280, 0.5, 260)).toBeCloseTo(2560, 9);
  });

  it('is zoom-independent on screen: width * zoom always equals the pane width', () => {
    for (const zoom of [0.5, 0.75, 1, 1.25, 1.5, 2]) {
      expect(audioFlowWidth(1280, zoom, 260)! * zoom).toBeCloseTo(1280, 6);
    }
  });

  it('floors pathological sub-content panes at the node minimum', () => {
    expect(audioFlowWidth(100, 1, 260)).toBe(260);
  });

  it('returns null for unusable geometry (caller keeps the content width)', () => {
    expect(audioFlowWidth(null, 1, 260)).toBeNull();
    expect(audioFlowWidth(1280, null, 260)).toBeNull();
    expect(audioFlowWidth(0, 1, 260)).toBeNull();
    expect(audioFlowWidth(-50, 1, 260)).toBeNull();
    expect(audioFlowWidth(1280, 0, 260)).toBeNull();
    expect(audioFlowWidth(1280, -1, 260)).toBeNull();
    expect(audioFlowWidth(NaN, 1, 260)).toBeNull();
    expect(audioFlowWidth(1280, Infinity, 260)).toBeNull();
  });

  it('never reads the browser window: identical inputs give identical widths', () => {
    expect(audioFlowWidth(900, 1, 260)).toBe(audioFlowWidth(900, 1, 260));
    expect(audioFlowWidth(900, 1, 260)).not.toBe(audioFlowWidth(1280, 1, 260));
  });
});

describe('blockLayout — AUDIO creation entry (position only, width is derived live)', () => {
  it('creation placement carries no width: the default width is derived per-frame, never baked', () => {
    // handleCreateBlock stores findFreeAudioPlacement(...) directly: a baked
    // frame-specific width would overflow the pane at every other zoom
    // (measured: 952 frozen under a 1.5 camera = a 1428 px bar), while the
    // live audioFlowWidth derivation spans the pane at any zoom.
    const layouts = new Map([
      ['a1', { x: 0, y: 0 }],
      ['a2', { x: 0, y: 40 }],
    ]);
    expect(findFreeAudioPlacement(layouts, { x: 0, y: 0 })).toEqual({ x: 0, y: 80 });
    expect(findFreeAudioPlacement(new Map(), { x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
  });

  it('a manual resize is the only overlay width source: derivation covers the rest', () => {
    // The overlay width field is written solely by the resize gesture
    // (dimensions changes) — creation must not pre-fill it, otherwise the
    // derivation branch (layouts.get(id)?.width === undefined) never runs.
    for (const zoom of [0.5, 1, 1.5, 2]) {
      expect(audioFlowWidth(952, zoom, 260)! * zoom).toBeCloseTo(952, 6);
    }
  });
});

describe('blockLayout — AUDIO full-width single source (audioFlowWidth)', () => {
  it('spans the full available pane width on wide work areas (no compact cap)', () => {
    expect(audioFlowWidth(1280, 1, 260)).toBeCloseTo(1280, 9);
    expect(audioFlowWidth(900, 1, 260)).toBeCloseTo(900, 9);
  });

  it('stays adaptive to zoom: width * zoom always equals the pane width', () => {
    for (const zoom of [0.5, 0.75, 1, 1.25, 1.5, 2]) {
      expect(audioFlowWidth(1280, zoom, 260)! * zoom).toBeCloseTo(1280, 6);
    }
  });

  it('floors narrow panes at the node minimum instead of collapsing', () => {
    expect(audioFlowWidth(300, 1, 260)).toBe(300);
    expect(audioFlowWidth(100, 1, 260)).toBe(260);
  });

  it('returns null for unusable geometry (caller keeps the content width)', () => {
    expect(audioFlowWidth(null, 1, 260)).toBeNull();
    expect(audioFlowWidth(1280, null, 260)).toBeNull();
    expect(audioFlowWidth(0, 1, 260)).toBeNull();
    expect(audioFlowWidth(1280, 0, 260)).toBeNull();
  });
});

describe('blockLayout — findFreeAudioPlacement (vertical cascade)', () => {
  it('lands the first AUDIO exactly on the corner base', () => {
    const layouts = new Map([['other', { x: 400, y: 300 }]]);
    expect(findFreeAudioPlacement(layouts, { x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
  });

  it('cascades straight down, never shifting x (stays left-flush)', () => {
    const layouts = new Map([['first-audio', { x: 0, y: 0 }]]);
    expect(findFreeAudioPlacement(layouts, { x: 0, y: 0 })).toEqual({ x: 0, y: 40 });
  });

  it('steps further down while the column stays occupied', () => {
    const layouts = new Map([
      ['a1', { x: 0, y: 0 }],
      ['a2', { x: 0, y: 40 }],
    ]);
    expect(findFreeAudioPlacement(layouts, { x: 0, y: 0 })).toEqual({ x: 0, y: 80 });
  });

  it('ignores blocks at other x positions (diagonal neighbours do not cascade audio)', () => {
    const layouts = new Map([['text', { x: 40, y: 40 }]]);
    expect(findFreeAudioPlacement(layouts, { x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
  });

  it('returns a fresh object', () => {
    const base = { x: 5, y: 5 };
    const placed = findFreeAudioPlacement(new Map(), base);
    expect(placed).toEqual(base);
    expect(placed).not.toBe(base);
  });
});

describe('blockLayout — shiftBlocksBelow (universal Push-Down / Pull-Up)', () => {
  const doc = () => [
    { id: 'audio', type: 'AUDIO', position: { x: 0, y: 0 } },
    { id: 'pdf', type: 'PDF', position: { x: 0, y: 200 } },
    { id: 'text', type: 'TEXT', position: { x: 50, y: 500 } },
    { id: 'image', type: 'IMAGE', position: { x: 50, y: 700 } },
    { id: 'audio2', type: 'AUDIO', position: { x: 0, y: 900 } },
  ];

  it('pushes every block strictly below down by deltaH, keeping x (any block type)', () => {
    const blocks = doc();
    const next = shiftBlocksBelow(blocks, 'pdf', 300);
    expect(next.find((b) => b.id === 'pdf')?.position).toEqual({ x: 0, y: 200 });
    expect(next.find((b) => b.id === 'audio')?.position).toEqual({ x: 0, y: 0 });
    expect(next.find((b) => b.id === 'text')?.position).toEqual({ x: 50, y: 800 });
    expect(next.find((b) => b.id === 'image')?.position).toEqual({ x: 50, y: 1000 });
    expect(next.find((b) => b.id === 'audio2')?.position).toEqual({ x: 0, y: 1200 });
  });

  it('pulls blocks below back up on collapse (negative delta)', () => {
    const grown = shiftBlocksBelow(doc(), 'pdf', 300);
    const back = shiftBlocksBelow(grown, 'pdf', -300);
    expect(back.map((b) => b.position)).toEqual(doc().map((b) => b.position));
  });

  it('ignores blocks level with or above the changed block (strict y > anchor)', () => {
    const blocks = [
      { id: 'above', position: { x: 0, y: 0 } },
      { id: 'same', position: { x: 999, y: 200 } },
      { id: 'changed', position: { x: 0, y: 200 } },
      { id: 'below', position: { x: 0, y: 201 } },
    ];
    const next = shiftBlocksBelow(blocks, 'changed', 100);
    expect(next.find((b) => b.id === 'above')?.position).toEqual({ x: 0, y: 0 });
    expect(next.find((b) => b.id === 'same')?.position).toEqual({ x: 999, y: 200 });
    expect(next.find((b) => b.id === 'below')?.position).toEqual({ x: 0, y: 301 });
  });

  it('is a no-op (same reference) for unknown ids, zero and non-finite deltas', () => {
    const blocks = doc();
    expect(shiftBlocksBelow(blocks, 'missing', 100)).toBe(blocks);
    expect(shiftBlocksBelow(blocks, 'pdf', 0)).toBe(blocks);
    expect(shiftBlocksBelow(blocks, 'pdf', NaN)).toBe(blocks);
    expect(shiftBlocksBelow(blocks, 'pdf', Infinity)).toBe(blocks);
    // Nothing below the last block → no-op.
    expect(shiftBlocksBelow(blocks, 'audio2', 100)).toBe(blocks);
  });

  it('is immutable: untouched blocks keep their references, inputs never mutate', () => {
    const blocks = doc();
    const snapshot = JSON.parse(JSON.stringify(blocks));
    const next = shiftBlocksBelow(blocks, 'pdf', 50);
    expect(blocks).toEqual(snapshot);
    expect(next.find((b) => b.id === 'audio')).toBe(blocks[0]);
    expect(next.find((b) => b.id === 'pdf')).toBe(blocks[1]);
    expect(next.find((b) => b.id === 'text')).not.toBe(blocks[2]);
  });
});

describe('blockLayout — resolveContentHeightShift (audio density-toggle precedent)', () => {
  it('establishes the baseline without shifting on first sighting', () => {
    expect(resolveContentHeightShift(undefined, 64)).toEqual({ delta: 0, baseline: 64 });
  });

  it('shifts blocks below by the exact growth delta on expand', () => {
    expect(resolveContentHeightShift(64, 124)).toEqual({ delta: 60, baseline: 124 });
  });

  it('pulls back by the exact shrink delta on collapse (symmetric round-trip)', () => {
    const grown = resolveContentHeightShift(64, 124);
    expect(grown.delta).toBe(60);
    const back = resolveContentHeightShift(grown.baseline, 64);
    expect(back).toEqual({ delta: -60, baseline: 64 });
  });

  it('is a fixed point on steady re-measures (no write, no drift)', () => {
    expect(resolveContentHeightShift(124, 124)).toEqual({ delta: 0, baseline: 124 });
  });

  it('ignores transient invalid sightings and keeps the old baseline', () => {
    expect(resolveContentHeightShift(124, 0)).toEqual({ delta: 0, baseline: 124 });
    expect(resolveContentHeightShift(124, NaN)).toEqual({ delta: 0, baseline: 124 });
    expect(resolveContentHeightShift(124, Infinity)).toEqual({ delta: 0, baseline: 124 });
    expect(resolveContentHeightShift(undefined, 0)).toEqual({ delta: 0, baseline: undefined });
  });
});

describe('blockLayout — placeBelowRect (strict below-anchor)', () => {
  it('docks the new block exactly at prev bottom + GAP, keeping the column', () => {
    expect(VERTICAL_FLOW_GAP).toBeGreaterThan(0);
    expect(STACK_GAP).toBe(16);
    expect(placeBelowRect({ x: 10, y: 200, height: 300 })).toEqual({ x: 10, y: 200 + 300 + VERTICAL_FLOW_GAP });
    // AUDIO under a collapsed PDF strip at y = 0 → exactly (0, 64).
    expect(placeBelowRect({ x: 0, y: 0, height: COLLAPSED_PDF_HEIGHT }, STACK_GAP)).toEqual({
      x: 0,
      y: 0 + 48 + 16,
    });
  });

  it('honours an explicit gap and returns a fresh object', () => {
    const prev = { x: 0, y: 0, height: 120 };
    const first = placeBelowRect(prev, 40);
    expect(first).toEqual({ x: 0, y: 160 });
    expect(first).not.toBe(placeBelowRect(prev, 40));
  });
});

describe('blockLayout — findAnchorBlock (selection, else last canvas block)', () => {
  const doc = () => [
    { id: 'audio', type: 'AUDIO' as const, position: { x: 0, y: 0 }, data: { assetId: 'a', pinned: true } },
    { id: 'pdf', type: 'PDF' as const, position: { x: 0, y: 200 } },
    { id: 'text', type: 'TEXT' as const, position: { x: 0, y: 500 } },
  ];

  it('prefers the explicit selection when it still exists', () => {
    expect(findAnchorBlock(doc(), 'pdf')?.id).toBe('pdf');
  });

  it('falls back to the LAST canvas block when nothing is selected', () => {
    expect(findAnchorBlock(doc(), null)?.id).toBe('text');
    expect(findAnchorBlock(doc(), undefined)?.id).toBe('text');
  });

  it('falls back to the last block when the selection is stale (deleted)', () => {
    expect(findAnchorBlock(doc(), 'missing')?.id).toBe('text');
  });

  it('skips pinned AUDIO (no canvas node, stale position) in every path', () => {
    const blocks = doc();
    // Selecting the pinned block itself counts as no selection.
    expect(findAnchorBlock(blocks, 'audio')?.id).toBe('text');
    // A trailing pinned block never becomes the fallback anchor.
    const trailing = [...blocks.filter((b) => b.id !== 'audio'), blocks[0]];
    expect(findAnchorBlock(trailing, null)?.id).toBe('text');
  });

  it('returns null for empty and pinned-only documents (legacy base applies)', () => {
    expect(findAnchorBlock([], null)).toBeNull();
    expect(findAnchorBlock([{ id: 'a', type: 'AUDIO', data: { pinned: true } }], null)).toBeNull();
  });
});

describe('blockLayout — alignBlocksVertically (Snap-to-previous chain)', () => {
  // Minimal structural blocks (no adapter imports — this suite stays
  // registry-free); ids are deterministic per test via the counter.
  let seq = 0;
  const mkBlock = (
    type: 'PDF' | 'AUDIO' | 'TEXT',
    x: number,
    y: number,
    data: unknown = {},
  ): import('./types').LessonBlock => {
    seq += 1;
    const base = { id: `${type}-${seq}`, version: 1 as const, position: { x, y } };
    if (type === 'PDF') return { ...base, type, data: { assetId: '', fields: [], annotations: [], ...(data as object) } } as unknown as import('./types').LessonBlock;
    if (type === 'AUDIO') return { ...base, type, data: { assetId: '', ...(data as object) } } as unknown as import('./types').LessonBlock;
    return { ...base, type, data: { children: [] } } as unknown as import('./types').LessonBlock;
  };
  const pdfAt = (y: number) => mkBlock('PDF', 120, y);
  const audioAt = (y: number) => mkBlock('AUDIO', 300, y);
  const textAt = (y: number) => mkBlock('TEXT', 50, y);

  it('collapsed PDF → audio snaps to y = 0 + 48 + 16 and aligns both to the first block x', () => {
    // Visual order: PDF (y=999) first, then AUDIO (y=1500).
    // The whole chain joins the first block's column (x = 120).
    const blocks = [pdfAt(999), audioAt(1500)];
    const next = alignBlocksVertically(blocks, null, new Map());
    expect(next[0].position).toEqual({ x: 120, y: 0 });
    expect(next[1].position).toEqual({ x: 120, y: 0 + 48 + 16 });
  });

  it('expanded PDF (measured 700) → audio snaps to y = 0 + 700 + 16 and aligns x', () => {
    const pdf = pdfAt(0);
    const audio = audioAt(64);
    const next = alignBlocksVertically([pdf, audio], pdf.id, new Map([[pdf.id, 700]]));
    expect(next[0].position).toEqual({ x: 120, y: 0 });
    expect(next[1].position).toEqual({ x: 120, y: 0 + 700 + 16 });
  });

  it('expanded PDF without measurement falls back to 700, aligns x', () => {
    const pdf = pdfAt(0);
    const audio = audioAt(64);
    const next = alignBlocksVertically([pdf, audio], pdf.id, new Map());
    expect(next[1].position).toEqual({ x: 120, y: 716 });
  });

  it('collapse pulls the chain back up (716 → 64), aligns x', () => {
    const pdf = pdfAt(0);
    const audio = audioAt(716);
    const next = alignBlocksVertically([pdf, audio], null, new Map());
    expect(next[1].position).toEqual({ x: 120, y: 64 });
  });

  it('a third block snaps under the audio (audio height 64 without measurement), aligns x', () => {
    const pdf = pdfAt(0);
    const audio = audioAt(64);
    const text = textAt(900);
    const next = alignBlocksVertically([pdf, audio, text], null, new Map());
    expect(next[2].position).toEqual({ x: 120, y: 64 + 64 + 16 });
  });

  it('uses live measurements when present (render truth wins), aligns x', () => {
    const pdf = pdfAt(0);
    const audio = audioAt(64);
    const text = textAt(200);
    const next = alignBlocksVertically(
      [pdf, audio, text],
      null,
      new Map([
        [audio.id, 120],
        [text.id, 400],
      ]),
    );
    // audio measured 120 → text at 64 + 120 + 16.
    // Visual order: pdf(y=0), audio(y=64), text(y=200); all share x=120.
    expect(next[0].position).toEqual({ x: 120, y: 0 });
    expect(next[1].position).toEqual({ x: 120, y: 64 });
    expect(next[2].position).toEqual({ x: 120, y: 64 + 120 + 16 });
  });

  it('processes in visual order, preserves document order and aligns to the first block x', () => {
    // text at y=0 first visually → its x (50) is the shared chain column.
    const text = textAt(0);
    const pdf = pdfAt(5000);
    const next = alignBlocksVertically([text, pdf], null, new Map());
    expect(next[0].id).toBe(text.id);
    expect(next[0].position).toEqual({ x: 50, y: 0 });
    // TEXT floor is 120 → pdf at 0 + 120 + 16, in the same column.
    expect(next[1].position).toEqual({ x: 50, y: 136 });
  });

  it('skips pinned AUDIO (untouched, consumes no chain space), aligns the chain x', () => {
    const pdf = pdfAt(0);
    const pinned = mkBlock('AUDIO', 300, 999, { pinned: true });
    const text = textAt(500);
    const next = alignBlocksVertically([pdf, pinned, text], null, new Map());
    expect(next[1]).toBe(pinned);
    expect(next[1].position).toEqual({ x: 300, y: 999 });
    // Visual order: pdf(y=0), text(y=500), pinned(y=999 but skipped)
    // text stacks right under the pdf in pdf's column (x=120).
    expect(next[2].position).toEqual({ x: 120, y: 64 });
  });

  it('uses x = 0 when the first visual block is still at the default unplaced origin', () => {
    const first = mkBlock('TEXT', DEFAULT_BLOCK_POSITION.x, DEFAULT_BLOCK_POSITION.y);
    const second = mkBlock('TEXT', 80, 500);
    const next = alignBlocksVertically([first, second], null, new Map());
    expect(next[0].position).toEqual({ x: 0, y: 0 });
    expect(next[1].position).toEqual({ x: 0, y: 136 });
  });

  it('returns the same reference when nothing moved; [] stays []', () => {
    // No-op fixtures must already sit in the stacked column (x = 0):
    // the chain forces a single left-flush column, so helpers with
    // off-column x (pdfAt/audioAt) would legitimately move here.
    const pdf = mkBlock('PDF', 0, 0);
    const audio = mkBlock('AUDIO', 0, 64);
    const blocks = [pdf, audio];
    expect(alignBlocksVertically(blocks, null, new Map())).toBe(blocks);
    expect(alignBlocksVertically([], null, new Map())).toEqual([]);
  });
});

describe('blockLayout — computeVerticalStackCorrections (settle/heal diff)', () => {
  // Same registry-free structural blocks as the align suite.
  let seq = 1000;
  const mkBlock = (
    type: 'PDF' | 'AUDIO' | 'TEXT',
    x: number,
    y: number,
    data: unknown = {},
  ): import('./types').LessonBlock => {
    seq += 1;
    const base = { id: `${type}-heal-${seq}`, version: 1 as const, position: { x, y } };
    if (type === 'PDF') return { ...base, type, data: { assetId: '', fields: [], annotations: [], ...(data as object) } } as unknown as import('./types').LessonBlock;
    if (type === 'AUDIO') return { ...base, type, data: { assetId: '', ...(data as object) } } as unknown as import('./types').LessonBlock;
    return { ...base, type, data: { children: [] } } as unknown as import('./types').LessonBlock;
  };

  it('returns [] when the chain already matches (store-level no-op)', () => {
    const pdf = mkBlock('PDF', 0, 0);
    const audio = mkBlock('AUDIO', 0, 64);
    expect(computeVerticalStackCorrections([pdf, audio], null, new Map())).toEqual([]);
    expect(computeVerticalStackCorrections([], null, new Map())).toEqual([]);
  });

  it('heals floor-baked overlap with live heights (lesson 734 shape)', () => {
    // Positions baked from floors (audio 64, pdf 48): audio 0, pdf 80,
    // audio2 142. Live DOM renders taller (player 126, compact pdf 103)
    // → 46/41-unit overlaps. Fresh live heights must push the chain down.
    const audio1 = mkBlock('AUDIO', 0, 0);
    const pdf = mkBlock('PDF', 0, 80);
    const audio2 = mkBlock('AUDIO', 0, 142);
    const blocks = [audio1, pdf, audio2];
    const measured = new Map([
      [audio1.id, 126],
      [pdf.id, 103],
      [audio2.id, 126],
    ]);
    expect(computeVerticalStackCorrections(blocks, null, measured)).toEqual([
      { id: pdf.id, x: 0, y: 0 + 126 + 16 },
      { id: audio2.id, x: 0, y: 0 + 126 + 16 + 103 + 16 },
    ]);
  });

  it('ignores pinned AUDIO (no entry, consumes no chain space)', () => {
    const pdf = mkBlock('PDF', 0, 0);
    const pinned = mkBlock('AUDIO', 300, 999, { pinned: true });
    const text = mkBlock('TEXT', 0, 64);
    const entries = computeVerticalStackCorrections([pdf, pinned, text], null, new Map());
    expect(entries.map((entry) => entry.id)).not.toContain(pinned.id);
    expect(entries).toEqual([]);
  });

  it('respects the expanded id with live heights', () => {
    const pdf = mkBlock('PDF', 0, 0);
    const audio = mkBlock('AUDIO', 0, 64);
    const entries = computeVerticalStackCorrections([pdf, audio], pdf.id, new Map([[pdf.id, 700]]));
    expect(entries).toEqual([{ id: audio.id, x: 0, y: 0 + 700 + 16 }]);
  });
});

describe('blockLayout — createSettlePoll (bounded frame polling)', () => {
  // Manual scheduler: tests drive frames deterministically without timers.
  function manualScheduler(): { run: () => void; pending: () => number; schedule: (callback: () => void) => void } {
    const queue: Array<() => void> = [];
    return {
      run: () => {
        queue.splice(0).forEach((callback) => callback());
      },
      pending: () => queue.length,
      schedule: (callback: () => void) => {
        queue.push(callback);
      },
    };
  }

  it('stops after the first settled frame', () => {
    const scheduler = manualScheduler();
    let checks = 0;
    createSettlePoll(
      () => {
        checks += 1;
        return false;
      },
      scheduler.schedule,
    );
    scheduler.run();
    expect(checks).toBe(1);
    expect(scheduler.pending()).toBe(0);
  });

  it('keeps polling while unsettled and caps at maxFrames', () => {
    const scheduler = manualScheduler();
    let checks = 0;
    createSettlePoll(() => {
      checks += 1;
      return true;
    }, scheduler.schedule, 3);
    scheduler.run();
    expect(checks).toBe(1);
    scheduler.run();
    expect(checks).toBe(2);
    scheduler.run();
    expect(checks).toBe(3);
    // Cap hit: no further frames scheduled.
    scheduler.run();
    expect(checks).toBe(3);
    expect(scheduler.pending()).toBe(0);
  });

  it('cancel suppresses the pending callback', () => {
    const scheduler = manualScheduler();
    let checks = 0;
    const cancel = createSettlePoll(
      () => {
        checks += 1;
        return true;
      },
      scheduler.schedule,
    );
    cancel();
    scheduler.run();
    expect(checks).toBe(0);
  });

  it('zero maxFrames never schedules', () => {
    const scheduler = manualScheduler();
    let checks = 0;
    createSettlePoll(
      () => {
        checks += 1;
        return true;
      },
      scheduler.schedule,
      0,
    );
    expect(scheduler.pending()).toBe(0);
    expect(checks).toBe(0);
  });
});

describe('blockLayout — collapsed PDF anchor height', () => {
  it('uses the compact strip height for a collapsed PDF without stored size', () => {
    expect(COLLAPSED_PDF_HEIGHT).toBe(48);
    expect(blockToRect({ x: 0, y: 200 }, 'PDF', undefined, { collapsed: true })).toEqual({
      x: 0, y: 200, width: 480, height: 48,
    });
  });

  it('a stored (manual-resize) height always wins over the collapsed height', () => {
    expect(blockToRect({ x: 0, y: 200 }, 'PDF', { width: 480, height: 700 }, { collapsed: true }).height).toBe(700);
  });

  it('non-collapsed and non-PDF blocks keep the per-type floor', () => {
    expect(blockToRect({ x: 0, y: 200 }, 'PDF', undefined, { collapsed: false }).height).toBe(200);
    expect(blockToRect({ x: 0, y: 200 }, 'PDF').height).toBe(200);
    expect(blockToRect({ x: 0, y: 0 }, 'TEXT', undefined, { collapsed: true }).height).toBe(120);
  });
});

describe('paintedCardFlowSize (overlay card screen px → flow units)', () => {
  it('is the identity at zoom 100%', () => {
    expect(paintedCardFlowSize(640, 700, 1)).toEqual({ width: 640, height: 700 });
  });

  it('grows the flow footprint as the canvas zooms out (80%)', () => {
    // The painted overlay card keeps its SCREEN size while the document
    // shrinks visually — in flow coordinates it covers MORE space.
    expect(paintedCardFlowSize(640, 700, 0.8)).toEqual({ width: 800, height: 875 });
  });

  it('shrinks the flow footprint as the canvas zooms in (150%)', () => {
    expect(paintedCardFlowSize(640, 700, 1.5)).toEqual({
      width: 640 / 1.5,
      height: 700 / 1.5,
    });
  });

  it('keeps fractional screen px as fractional flow units', () => {
    const size = paintedCardFlowSize(637.55, 703.25, 0.9)!;
    expect(size.width).toBeCloseTo(708.39, 2);
    expect(size.height).toBeCloseTo(781.39, 2);
  });

  it('returns undefined for unusable pixel sizes (0, negative, non-finite)', () => {
    expect(paintedCardFlowSize(0, 700, 1)).toBeUndefined();
    expect(paintedCardFlowSize(640, 0, 1)).toBeUndefined();
    expect(paintedCardFlowSize(-1, 700, 1)).toBeUndefined();
    expect(paintedCardFlowSize(Number.NaN, 700, 1)).toBeUndefined();
    expect(paintedCardFlowSize(640, Number.POSITIVE_INFINITY, 1)).toBeUndefined();
    expect(paintedCardFlowSize(null, 700, 1)).toBeUndefined();
    expect(paintedCardFlowSize(640, undefined, 1)).toBeUndefined();
  });

  it('returns undefined for unusable zoom (0, negative, non-finite)', () => {
    expect(paintedCardFlowSize(640, 700, 0)).toBeUndefined();
    expect(paintedCardFlowSize(640, 700, -0.5)).toBeUndefined();
    expect(paintedCardFlowSize(640, 700, Number.NaN)).toBeUndefined();
  });
});

describe('blockLayout — resolveCopyColumnX (clone/paste column alignment)', () => {
  function blockAt(id: string, x: number, y: number): import('./types').LessonBlock {
    return {
      id,
      type: 'TEXT',
      version: 1,
      position: { x, y },
      data: { children: [] },
    } as unknown as import('./types').LessonBlock;
  }

  it('returns the x of the nearest block above targetY (visual order, not array order)', () => {
    const blocks = [blockAt('t2', 40, 300), blockAt('t1', 40, 0), blockAt('t3', 999, 500)];
    expect(resolveCopyColumnX(blocks, 320)).toBe(40);
    expect(resolveCopyColumnX(blocks, 350)).toBe(40);
  });

  it('uses the nearest block below when the copy lands above every block', () => {
    const blocks = [blockAt('a', 80, 200), blockAt('b', 40, 100)];
    expect(resolveCopyColumnX(blocks, 20)).toBe(40);
  });

  it('falls back to the left-flush column x = 0 when there is no neighbour', () => {
    expect(resolveCopyColumnX([], 100)).toBe(0);
    expect(resolveCopyColumnX([blockAt('a', 40, 0)], Number.NaN)).toBe(0);
  });

  it('uses a block at the exact same y as the previous neighbour', () => {
    expect(resolveCopyColumnX([blockAt('a', 42, 100)], 100)).toBe(42);
  });
});

describe('blockLayout — TEXT width vs visible pane (clampTextBlockWidth)', () => {
  it('caps a block wider than the pane at paneWidth - 48', () => {
    expect(TEXT_BLOCK_PANE_MARGIN).toBe(48);
    expect(maxTextBlockFlowWidth(520)).toBe(472);
    expect(clampTextBlockWidth(900, 520)).toBe(472);
    expect(clampTextBlockWidth(600, 520)).toBe(472);
  });

  it('preserves a width that already fits the pane (manual resize / paste)', () => {
    expect(clampTextBlockWidth(300, 520)).toBe(300);
    expect(clampTextBlockWidth(472, 520)).toBe(472);
  });

  it('scales with zoom-adjusted pane flow units and keeps a 1px floor on tiny panes', () => {
    // Zoom 200% → pane in flow units halves.
    expect(clampTextBlockWidth(800, 320)).toBe(320 - 48);
    expect(clampTextBlockWidth(900, 20)).toBe(1);
  });

  it('returns the stored width / undefined when pane geometry is unknown', () => {
    expect(clampTextBlockWidth(600, null)).toBe(600);
    expect(clampTextBlockWidth(600, undefined)).toBe(600);
    expect(clampTextBlockWidth(600, 0)).toBe(600);
    expect(clampTextBlockWidth(undefined, 520)).toBeUndefined();
    expect(clampTextBlockWidth(Number.NaN, 520)).toBeUndefined();
    expect(maxTextBlockFlowWidth(null)).toBeNull();
    expect(maxTextBlockFlowWidth(0)).toBeNull();
  });
});
