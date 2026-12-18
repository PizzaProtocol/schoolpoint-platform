import { beforeEach, describe, expect, it } from 'vitest';
import {
  MAX_IMAGE_STACK_FALLBACK_HEIGHT,
  collectStackHeights,
  commitMoveBlockUp,
  commitMoveBlockVertically,
  moveBlockDown,
  moveBlockUp,
} from './stackMove';
import {
  alignBlocksVertically,
  canMoveBlockDown,
  canMoveBlockUp,
  computeVerticalStackCorrections,
} from './blockLayout';
import { useEditorStore } from './editorStore';
import { usePdfPanelStore } from './pdfPanelStore';
import { createDividerBlock, createHeadingBlock, createImageBlock, createTextBlock } from './adapters';
import type { EditorDocument, LessonBlock } from './types';

function docWith(blocks: LessonBlock[]): EditorDocument {
  return { schemaVersion: 1, blocks };
}

function textBlock(text: string, x = 0, y = 0): LessonBlock {
  return {
    ...createTextBlock([{ type: 'paragraph', children: [{ type: 'text', text }] }]),
    position: { x, y },
  };
}

function imageBlock(x = 0, y = 0): LessonBlock {
  return {
    ...createImageBlock(),
    data: { assetId: 'asset-1', width: 400 },
    position: { x, y },
  };
}

beforeEach(() => {
  useEditorStore.getState().reset();
  usePdfPanelStore.setState({ expandedBlockId: null, isCollapsed: false });
});

describe('stackMove — collectStackHeights (real rendered heights for align)', () => {
  it('prefers the live measurement, then the stored overlay height', () => {
    const live = textBlock('A');
    const stored = textBlock('B');
    const heights = collectStackHeights(
      [live, stored],
      new Map([
        [live.id, { height: 50 }],
        [stored.id, { height: 70 }],
      ]),
      (id) => (id === live.id ? { height: 105 } : undefined),
    );
    expect(heights.get(live.id)).toBe(105);
    expect(heights.get(stored.id)).toBe(70);
  });

  it('bakes the real IMAGE footprint instead of the 240 px floor when unmeasured', () => {
    const image = imageBlock();
    const heights = collectStackHeights([image], null, undefined);
    expect(MAX_IMAGE_STACK_FALLBACK_HEIGHT).toBeGreaterThan(240);
    expect(heights.get(image.id)).toBe(MAX_IMAGE_STACK_FALLBACK_HEIGHT);
  });

  it('ignores invalid sizes and leaves unknown non-IMAGE blocks to the per-type floor', () => {
    const text = textBlock('A');
    const heights = collectStackHeights(
      [text],
      new Map([[text.id, { height: 0 }]]),
      () => ({ height: Number.NaN }),
    );
    expect(heights.has(text.id)).toBe(false);
  });
});

describe('moveBlockUp — order is the single source of truth, y is re-stacked', () => {
  const heightMap = (entries: Array<[string, number]>): Map<string, number> =>
    new Map(entries);

  it('first block up is a no-op (same array reference)', () => {
    const a = textBlock('A', 40, 0);
    const b = textBlock('B', 60, 500);
    const blocks = [a, b];
    const heights = heightMap([
      [a.id, 100],
      [b.id, 80],
    ]);

    expect(moveBlockUp(blocks, a.id, heights)).toBe(blocks);
  });

  it('docks a block under its previous neighbour without reordering the array', () => {
    const a = textBlock('A', 40, 0);
    const b = textBlock('B', 60, 500);
    const c = textBlock('C', 80, 900);
    const heights = heightMap([
      [a.id, 100],
      [b.id, 80],
      [c.id, 400],
    ]);

    const next = moveBlockUp([a, b, c], c.id, heights);

    // C moves up under B (nearest previous block), array order unchanged.
    expect(next.map((block) => block.id)).toEqual([a.id, b.id, c.id]);
    expect(next[0].id).toBe(a.id);
    expect(next[1].id).toBe(b.id);
    // C docked under B and joins B's column (x=60):
    // B.y(500) + B.height(80) + STACK_GAP(16) = 596.
    expect(next[2].position).toEqual({ x: 60, y: 500 + 80 + 16 });
    // C was at y=900, now at y=596 — moved up, not to y=0.
    expect(next[2].position.y).not.toBe(0);
  });

  it('docks a block under its previous neighbour without reordering the array (different heights)', () => {
    const a = textBlock('A', 40, 0);
    const b = textBlock('B', 60, 300);
    const c = textBlock('C', 80, 900);
    const heights = heightMap([
      [a.id, 100],
      [b.id, 260],
      [c.id, 50],
    ]);

    const next = moveBlockUp([a, b, c], b.id, heights);

    // B moves up under A (nearest previous block), array order unchanged.
    expect(next.map((block) => block.id)).toEqual([a.id, b.id, c.id]);
    expect(next[0].id).toBe(a.id);
    expect(next[1].id).toBe(b.id);
    // B docked under A and joins A's column (x=40):
    // A.y(0) + A.height(100) + STACK_GAP(16) = 116.
    expect(next[1].position).toEqual({ x: 40, y: 0 + 100 + 16 });
    // C follows B: B.y(116) + B.height(260) + STACK_GAP(16) = 392.
    expect(next[2].position).toEqual({ x: 80, y: 116 + 260 + 16 });
    // No overlaps.
    expect(next[1].position.y).toBeGreaterThanOrEqual(next[0].position.y + 100 + 16);
    expect(next[2].position.y).toBeGreaterThanOrEqual(next[1].position.y + 260 + 16);
  });

  it('commits through the store in one revision and respects readOnly', () => {
    const a = textBlock('A', 40, 0);
    const b = textBlock('B', 60, 500);
    useEditorStore.getState().setDocument(docWith([a, b]));
    const before = useEditorStore.getState().revision;

    commitMoveBlockUp(b.id, null, {
      measure: (id) => ({ height: id === a.id ? 100 : 80 }),
    });

    const state = useEditorStore.getState();
    // Array order unchanged — B stays after A, just docked under it.
    expect(state.document.blocks.map((block) => block.id)).toEqual([a.id, b.id]);
    expect(state.document.blocks[0].id).toBe(a.id);
    expect(state.document.blocks[1].id).toBe(b.id);
    // B docked under A and joins A's column (x=40):
    // A.y(0) + A.height(100) + STACK_GAP(16) = 116.
    expect(state.document.blocks[1].position).toEqual({ x: 40, y: 0 + 100 + 16 });
    expect(state.revision).toBe(before + 1);

    useEditorStore.getState().setReadOnly(true);
    const docBefore = useEditorStore.getState().document;
    useEditorStore.getState().moveBlockUp(a.id, heightMap([[a.id, 100], [b.id, 80]]));
    expect(useEditorStore.getState().document).toBe(docBefore);
  });

  it('unknown id is a no-op (same array reference)', () => {
    const a = textBlock('A', 40, 0);
    const blocks = [a];
    expect(moveBlockUp(blocks, 'missing', new Map())).toBe(blocks);
  });

  it('docks IMAGE strictly under a DIVIDER and pulls the suffix down with its footprint', () => {
    const topText = textBlock('Top', 40, 0);
    const divider = { ...createDividerBlock(), position: { x: 40, y: 116 } };
    const image = imageBlock(40, 900);
    const bottomText = textBlock('Bottom', 40, 1400);
    const blocks = [topText, divider, image, bottomText];
    const heights = heightMap([
      [topText.id, 100],
      [image.id, 400],
      [bottomText.id, 80],
    ]);

    const next = moveBlockUp(blocks, image.id, heights);

    expect(next.map((block) => block.id)).toEqual([
      topText.id,
      divider.id,
      image.id,
      bottomText.id,
    ]);
    // Divider stays untouched at its original slot/position.
    expect(next[1]).toBe(divider);
    // IMAGE lands strictly under the divider: 116 + 49 + 16 = 181.
    expect(next[2].position).toEqual({ x: 40, y: 116 + 49 + 16 });
    // Suffix follows under the moved IMAGE with its divider-offset position:
    // 181 + 400 + 16 = 597.
    expect(next[3].position).toEqual({ x: 40, y: 181 + 400 + 16 });
  });

  it('reserves every DIVIDER between the previous content neighbor and the moved IMAGE', () => {
    const topText = textBlock('Top', 40, 0);
    const divider1 = { ...createDividerBlock(), position: { x: 40, y: 116 } };
    const divider2 = { ...createDividerBlock(), position: { x: 40, y: 181 } };
    const image = imageBlock(40, 900);
    const blocks = [topText, divider1, divider2, image];
    const heights = heightMap([
      [topText.id, 100],
      [image.id, 400],
    ]);

    expect(canMoveBlockUp(blocks, image.id)).toBe(true);
    const next = moveBlockUp(blocks, image.id, heights);

    expect(next.map((block) => block.id)).toEqual([
      topText.id,
      divider1.id,
      divider2.id,
      image.id,
    ]);
    expect(next[1]).toBe(divider1);
    expect(next[2]).toBe(divider2);
    // Under the LAST divider above: 181 + 49 + 16 = 246.
    expect(next[3].position).toEqual({ x: 40, y: 181 + 49 + 16 });
  });

  it('enables up when only a DIVIDER sits above the moved IMAGE', () => {
    const divider = { ...createDividerBlock(), position: { x: 40, y: 116 } };
    const image = imageBlock(40, 900);
    const blocks = [divider, image];
    const heights = heightMap([
      [divider.id, 1],
      [image.id, 400],
    ]);

    expect(canMoveBlockUp(blocks, image.id)).toBe(true);
    const next = moveBlockUp(blocks, image.id, heights);
    // Strictly under the divider with exactly STACK_GAP: 116 + 49 + 16 = 181.
    expect(next[1].position).toEqual({ x: 40, y: 116 + 49 + 16 });
    expect(next[0]).toBe(divider);
  });

  it('keeps a DIVIDER in the suffix chain after the moved block (no gap, no overlap)', () => {
    const topText = textBlock('Top', 40, 0);
    const image = imageBlock(40, 900);
    const divider = { ...createDividerBlock(), position: { x: 40, y: 1400 } };
    const bottomText = textBlock('Bottom', 40, 1500);
    const blocks = [topText, image, divider, bottomText];
    const heights = heightMap([
      [topText.id, 100],
      [image.id, 400],
      [divider.id, 1],
      [bottomText.id, 80],
    ]);

    const next = moveBlockUp(blocks, image.id, heights);

    // Array order unchanged; moved IMAGE docks under Top with STACK_GAP.
    expect(next.map((block) => block.id)).toEqual([
      topText.id,
      image.id,
      divider.id,
      bottomText.id,
    ]);
    expect(next[1].position).toEqual({ x: 40, y: 0 + 100 + 16 });
    // Suffix chain includes the divider slot (fixed 49px) exactly once:
    // divider = 116 + 400 + 16 = 532;
    // bottom = 532 + 49 + 16 = 597.
    expect(next[2].position).toEqual({ x: 40, y: 116 + 400 + 16 });
    expect(next[3].position).toEqual({ x: 40, y: 116 + 400 + 16 + 49 + 16 });
  });
});

describe('DIVIDER — move arrows (position-only dock)', () => {
  it('up/down are disabled for a lone divider and enabled when a block exists above/below', () => {
    const top = textBlock('Top', 40, 0);
    const divider = { ...createDividerBlock(), position: { x: 40, y: 116 } };
    const bottom = textBlock('Bottom', 40, 200);

    expect(canMoveBlockUp([divider], divider.id)).toBe(false);
    expect(canMoveBlockDown([divider], divider.id)).toBe(false);
    expect(canMoveBlockUp([divider, bottom], divider.id)).toBe(false);
    expect(canMoveBlockDown([divider, bottom], divider.id)).toBe(true);
    expect(canMoveBlockUp([top, divider], divider.id)).toBe(true);
    expect(canMoveBlockDown([top, divider], divider.id)).toBe(false);
  });

  it('counts another DIVIDER as a valid neighbour in both directions', () => {
    const d1 = { ...createDividerBlock(), position: { x: 40, y: 0 } };
    const d2 = { ...createDividerBlock(), position: { x: 40, y: 300 } };

    expect(canMoveBlockUp([d1, d2], d2.id)).toBe(true);
    expect(canMoveBlockDown([d1, d2], d1.id)).toBe(true);
  });

  it('moves up strictly under the nearest block above with STACK_GAP', () => {
    const top = textBlock('Top', 40, 0);
    const divider = { ...createDividerBlock(), position: { x: 40, y: 600 } };
    const below = textBlock('Below', 40, 800);
    const blocks = [top, divider, below];
    const heights = new Map([
      [top.id, 100],
      [divider.id, 1],
      [below.id, 80],
    ]);

    const next = moveBlockUp(blocks, divider.id, heights);

    // Array order untouched; divider docks under Top: 0 + 100 + 16 = 116.
    expect(next.map((block) => block.id)).toEqual([top.id, divider.id, below.id]);
    expect(next[1].position).toEqual({ x: 40, y: 116 });
    // Suffix follows the moved divider (fixed 49px slot): 116 + 49 + 16 = 181.
    expect(next[2].position).toEqual({ x: 40, y: 181 });
  });

  it('uses the nearest visual block above (does not jump over blocks)', () => {
    const top = textBlock('Top', 40, 0);
    const mid = textBlock('Mid', 40, 300);
    const divider = { ...createDividerBlock(), position: { x: 40, y: 900 } };
    const heights = new Map([
      [top.id, 100],
      [mid.id, 80],
    ]);

    const next = moveBlockUp([top, mid, divider], divider.id, heights);

    // Nearest above is Mid, not Top: 300 + 80 + 16 = 396.
    expect(next[2].position).toEqual({ x: 40, y: 396 });
  });

  it('moves down strictly above the nearest block below with STACK_GAP', () => {
    const top = textBlock('Top', 40, 0);
    const divider = { ...createDividerBlock(), position: { x: 40, y: 116 } };
    const nextText = textBlock('Next', 40, 600);
    const blocks = [top, divider, nextText];
    const heights = new Map([
      [top.id, 100],
      [nextText.id, 80],
    ]);

    const next = moveBlockDown(blocks, divider.id, heights);

    // Array order untouched; divider docks above Next:
    // 600 - DIVIDER_BLOCK_HEIGHT(49) - STACK_GAP(16) = 535.
    expect(next.map((block) => block.id)).toEqual([top.id, divider.id, nextText.id]);
    expect(next[1].position).toEqual({ x: 40, y: 600 - 49 - 16 });
  });

  it('uses the nearest visual block below for down (does not jump over blocks)', () => {
    const divider = { ...createDividerBlock(), position: { x: 40, y: 0 } };
    const mid = textBlock('Mid', 40, 300);
    const bottom = textBlock('Bottom', 40, 900);
    const heights = new Map([
      [mid.id, 80],
      [bottom.id, 100],
    ]);

    const next = moveBlockDown([divider, mid, bottom], divider.id, heights);

    // Nearest below is Mid: 300 - 49 - 16 = 235.
    expect(next[0].position).toEqual({ x: 40, y: 300 - 49 - 16 });
  });

  it('re-stacks the suffix by VISUAL y when array order drifted — no overlaps', () => {
    // Array order is NOT visual: HEADING is stored first (painted at y=300),
    // DIVIDER sits at array index 1 but visually between TEXT and HEADING,
    // IMAGE is at index 2 (y=500), TEXT is last in the array (y=0).
    const heading = {
      ...createHeadingBlock(2),
      data: {
        level: 2 as const,
        children: [{ type: 'text' as const, text: 'Heading' }],
      },
      position: { x: 40, y: 300 },
    };
    const divider = { ...createDividerBlock(), position: { x: 40, y: 116 } };
    const image = imageBlock(40, 500);
    const text = textBlock('Top', 40, 0);
    const blocks = [heading, divider, image, text];
    const heights = new Map([
      [text.id, 100],
      [heading.id, 40],
      [image.id, 400],
    ]);

    const next = moveBlockUp(blocks, divider.id, heights);

    // Array order untouched — position-only move.
    expect(next.map((block) => block.id)).toEqual([
      heading.id,
      divider.id,
      image.id,
      text.id,
    ]);
    // Divider docks under Top: 0 + 100 + 16 = 116.
    expect(next[1].position).toEqual({ x: 40, y: 116 });
    // Suffix is re-stacked in visual y order (HEADING y=300, then IMAGE y=500):
    // HEADING = 116 + 49 + 16 = 181; IMAGE = 181 + 40 + 16 = 237.
    const byId = new Map(next.map((block) => [block.id, block.position]));
    expect(byId.get(heading.id)).toEqual({ x: 40, y: 181 });
    expect(byId.get(image.id)).toEqual({ x: 40, y: 237 });
    // Nothing visually above/equal to the old y is touched.
    expect(byId.get(text.id)).toEqual({ x: 40, y: 0 });
    // Strict non-overlap: each next y >= prev.y + prevHeight + STACK_GAP.
    const chain = [...next].sort((a, b) => a.position.y - b.position.y);
    for (let i = 1; i < chain.length; i += 1) {
      const prev = chain[i - 1];
      const prevHeight =
        prev.type === 'DIVIDER'
          ? 49
          : (heights.get(prev.id) ?? 0);
      expect(chain[i].position.y).toBeGreaterThanOrEqual(
        prev.position.y + prevHeight + 16,
      );
    }
  });
});

describe('dock x — moved block joins its neighbour column', () => {
  it('moveBlockDown aligns the moved card x to the next neighbour x', () => {
    const top = textBlock('Top', 40, 0);
    const image = imageBlock(80, 900);
    const nextText = textBlock('Next', 120, 1400);
    const heights = new Map([
      [top.id, 100],
      [image.id, 400],
      [nextText.id, 80],
    ]);

    const next = moveBlockDown([top, image, nextText], image.id, heights);

    expect(next[1].position).toEqual({ x: 120, y: 1400 - 400 - 16 });
  });

  it('alignBlocksVertically pulls a manually offset chain block back to the common column', () => {
    const text = textBlock('Top', 0, 0);
    const image = imageBlock(180, 116);
    const heights = new Map([
      [text.id, 100],
      [image.id, 400],
    ]);

    const aligned = alignBlocksVertically([text, image], null, heights);

    expect(aligned[0].position).toEqual({ x: 0, y: 0 });
    expect(aligned[1].position).toEqual({ x: 0, y: 116 });
  });
});

describe('moveBlockUp — docked IMAGE survives align / settle restack', () => {
  it('array-first IMAGE docked under a visual TEXT stays under it (not y=0)', () => {
    const text = textBlock('Top', 40, 0);
    const image = imageBlock(80, 900);
    // Legacy drift: IMAGE is first in the document array but visually below.
    const blocks = [image, text];
    const heights = new Map([
      [text.id, 100],
      [image.id, 400],
    ]);

    const moved = moveBlockUp(blocks, image.id, heights);
    // Docked under TEXT and aligned to its column (x=40):
    // 0 + 100 + 16 = 116.
    expect(moved[0].position).toEqual({ x: 40, y: 116 });

    // Settle/align processes VISUAL order: TEXT first, IMAGE stays docked
    // underneath at the exact same x/y — never re-anchored to y = 0.
    const aligned = alignBlocksVertically(moved, null, heights);
    expect(aligned.find((block) => block.id === text.id)?.position).toEqual({ x: 40, y: 0 });
    expect(aligned.find((block) => block.id === image.id)?.position).toEqual({ x: 40, y: 116 });
    expect(computeVerticalStackCorrections(moved, null, heights)).toEqual([]);
  });
});

describe('stackMove — commitMoveBlockVertically', () => {
  it('moves the IMAGE up to dock under the previous block in one store mutation', () => {
    const text1 = textBlock('A', 40, 0);
    const text2 = textBlock('B', 60, 900);
    const image = imageBlock(80, 1500);
    useEditorStore.getState().setDocument(docWith([text1, text2, image]));
    const revisionBefore = useEditorStore.getState().revision;
    const measure = (id: string): { height: number } | undefined => {
      if (id === text1.id) return { height: 100 };
      if (id === text2.id) return { height: 80 };
      if (id === image.id) return { height: 400 };
      return undefined;
    };

    commitMoveBlockVertically(image.id, -1, null, { measure });

    const state = useEditorStore.getState();
    // No reorder: the picture stays after both texts (never first, never y=0).
    expect(state.document.blocks.map((block) => block.id)).toEqual([
      text1.id,
      text2.id,
      image.id,
    ]);
    // IMAGE joins TEXT2's column (x=60), not its own old x=80.
    expect(state.document.blocks[2].position).toEqual({ x: 60, y: 900 + 80 + 16 });
    expect(state.revision).toBe(revisionBefore + 1);
  });

  it('uses the stored overlay height when the canvas has no live measurement', () => {
    const text1 = textBlock('A', 0, 0);
    const image = imageBlock(0, 900);
    const text2 = textBlock('B', 0, 1400);
    useEditorStore.getState().setDocument(docWith([text1, image, text2]));

    commitMoveBlockVertically(image.id, 1, null, {
      layouts: new Map([
        [text1.id, { height: 100 }],
        [image.id, { height: 333 }],
        [text2.id, { height: 80 }],
      ]),
    });

    const state = useEditorStore.getState();
    // Position-only: the card stays in the middle slot, docked above the next
    // block with its OVERLAY height (333) — not the 240 px floor.
    expect(state.document.blocks.map((block) => block.id)).toEqual([
      text1.id,
      image.id,
      text2.id,
    ]);
    expect(state.document.blocks[1].position).toEqual({ x: 0, y: 1400 - 333 - 16 });
    expect(state.document.blocks[2].position).toEqual({ x: 0, y: 1400 });
  });

  it('order-based «↑» re-stacks with the REAL measured TEXT height and STACK_GAP', () => {
    const text = textBlock('Длинный текст', 0, 0);
    const image = imageBlock(0, 900);
    const heading = {
      ...createHeadingBlock(2),
      data: { level: 2 as const, children: [{ type: 'text' as const, text: 'Exercise. Read the text...' }] },
      position: { x: 0, y: 1400 },
    };
    useEditorStore.getState().setDocument(docWith([text, image, heading]));
    const measure = (id: string): { height: number } | undefined => {
      if (id === text.id) return { height: 320 };
      if (id === image.id) return { height: 400 };
      if (id === heading.id) return { height: 40 };
      return undefined;
    };

    commitMoveBlockUp(heading.id, null, { measure });

    const blocks = useEditorStore.getState().document.blocks;
    // Array order unchanged — heading stays after image.
    expect(blocks.map((block) => block.id)).toEqual([text.id, image.id, heading.id]);
    // Heading docked under IMAGE (nearest previous content block by y, not TEXT):
    // IMAGE.y(900) + IMAGE.height(400) + STACK_GAP(16) = 1316.
    expect(blocks[2].position).toEqual({ x: 0, y: 900 + 400 + 16 });
    // Heading moved up from y=1400 to y=1316, not to y=0.
    expect(blocks[2].position.y).toBeLessThan(1400);
    expect(blocks[2].position.y).not.toBe(0);
  });

  it('readOnly is a no-op', () => {
    const text1 = textBlock('A', 0, 0);
    const image = imageBlock(0, 900);
    useEditorStore.getState().setDocument(docWith([text1, image]));
    useEditorStore.getState().markClean();
    useEditorStore.getState().setReadOnly(true);
    const before = useEditorStore.getState();

    commitMoveBlockVertically(image.id, -1, null, { measure: () => ({ height: 100 }) });

    const after = useEditorStore.getState();
    expect(after.document).toBe(before.document);
    expect(after.revision).toBe(before.revision);
  });
});
