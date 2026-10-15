import { describe, expect, it, vi } from 'vitest';

// Hermetic: the projection under test is pure (no React Flow runtime calls),
// but importing the module pulls the component file — stub RF regardless.
vi.mock('@xyflow/react', () => ({}));

import { deriveStableNodes } from './CanvasViewport';
import { createAudioBlock, createPdfBlock } from '../model/adapters';
import type { BlockLayout } from '../model/blockLayout';
import type { AudioBlock } from '../model/types';

function audioAt(x: number, y: number, data: AudioBlock['data'] = { assetId: '' }): AudioBlock {
  const block = createAudioBlock();
  block.position = { x, y };
  block.data = data;
  return block;
}

/**
 * Projection contract for AUDIO node geometry (compact detached card).
 *
 * A block WITHOUT a manual-resize overlay width carries NO forced node
 * width: the node keeps its natural content-driven size (the compact
 * waveform card, capped by the AudioNode frame + DETACHED_CARD_MAX_WIDTH),
 * so a detached player never spans the working area. The pane-derived
 * `audioFlowWidth` is placement-only now (collision rects) and must never
 * size the node — baking a frame-specific width into the node overflows the
 * pane at every other zoom (measured live: 952 frozen under a 1.5 camera =
 * a 1428 px bar vs a 952 px pane). An entry WITH a width is a manual resize
 * and always wins. Positions always come from the canonical document.
 */
describe('deriveStableNodes — AUDIO width projection', () => {
  it('audio without overlay width carries no forced width (compact content-driven)', () => {
    const block = audioAt(0, 0);
    const layouts = new Map<string, BlockLayout>();
    for (const zoom of [0.5, 1, 1.5, 2]) {
      // The pane-derived value may still be passed by callers (placement
      // geometry) but must never land on the node.
      const [node] = deriveStableNodes([block], layouts, null, [], [], false, undefined, false, 952 / zoom);
      expect(node.width).toBeUndefined();
    }
  });

  it('a manual-resize overlay width always wins (resize preserved)', () => {
    const block = audioAt(0, 0);
    const layouts = new Map<string, BlockLayout>([[block.id, { x: 0, y: 0, width: 500 }]]);
    const [node] = deriveStableNodes([block], layouts, null, [], [], false, undefined, false, 952 / 1.5);
    expect(node.width).toBe(500);
  });

  it('audio position comes from the canonical document, like PDF', () => {
    const audio = audioAt(120, 340);
    const pdf = createPdfBlock();
    pdf.position = { x: 120, y: 560 };
    const layouts = new Map<string, BlockLayout>();
    const nodes = deriveStableNodes([audio, pdf], layouts, null, [], [], false, undefined, false, 952);
    expect(nodes[0].position).toEqual({ x: 120, y: 340 });
    expect(nodes[1].position).toEqual({ x: 120, y: 560 });
  });

  it('pinned audio produces no canvas node (unpin restores the document position)', () => {
    const pinned = audioAt(120, 340, { assetId: 'uuid-1', pinned: true });
    const layouts = new Map<string, BlockLayout>();
    expect(deriveStableNodes([pinned], layouts, null, [], [], false, undefined, false, 952)).toHaveLength(0);
    // Unpin (drop the flag, same id/position): the node returns at the
    // canonical position with no forced width (compact card).
    const unpinned: AudioBlock = { ...pinned, data: { assetId: 'uuid-1' } };
    const [node] = deriveStableNodes([unpinned], layouts, null, [], [], false, undefined, false, 952);
    expect(node.id).toBe(pinned.id);
    expect(node.position).toEqual({ x: 120, y: 340 });
    expect(node.width).toBeUndefined();
  });

  it('keeps the node object when nothing changed (no rebuild churn on pan/zoom)', () => {
    const block = audioAt(0, 0);
    const layouts = new Map<string, BlockLayout>();
    const first = deriveStableNodes([block], layouts, null, [], [], false, undefined, false, 952);
    const second = deriveStableNodes([block], layouts, null, [], first, false, undefined, false, 952);
    expect(second[0]).toBe(first[0]);
    // A changed pane-derived value (zoom/pane resize) must NOT rebuild the
    // node anymore: it no longer sizes anything.
    const third = deriveStableNodes([block], layouts, null, [], second, false, undefined, false, 952 / 1.5);
    expect(third[0]).toBe(second[0]);
    expect(third[0].width).toBeUndefined();
  });
});
