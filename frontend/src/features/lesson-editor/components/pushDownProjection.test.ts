import { describe, expect, it, vi } from 'vitest';

// Hermetic: the projection under test is pure (no React Flow runtime calls),
// but importing the module pulls the component file — stub RF regardless.
vi.mock('@xyflow/react', () => ({}));

import { deriveStableNodes } from './CanvasViewport';
import { createAudioBlock, createImageBlock, createMathBlock, createPdfBlock, createTextBlock } from '../model/adapters';
import type { BlockLayout } from '../model/blockLayout';

/**
 * Push-Down / Dynamic Flow projection contract.
 *
 * A block in the expanded/active view (`expandedBlockId`, any block type)
 * is drag-locked: `draggable: false` for React Flow's gesture engine plus
 * the `nodrag` class on the node wrapper (XYFlow ignores presses inside
 * `.nodrag`). All other nodes are untouched. The lock is part of the node
 * stability key: expand/collapse rebuilds exactly that node once, and an
 * unchanged lock reuses the previous node object (no render churn).
 */
describe('deriveStableNodes — expanded block drag lock', () => {
  it('locks the expanded block (any type) and leaves the rest draggable', () => {
    const audio = createAudioBlock();
    audio.position = { x: 0, y: 0 };
    const pdf = createPdfBlock();
    pdf.position = { x: 0, y: 200 };
    const text = createTextBlock();
    text.position = { x: 0, y: 500 };
    const layouts = new Map<string, BlockLayout>();
    const nodes = deriveStableNodes([audio, pdf, text], layouts, null, [], [], false, undefined, false, null, pdf.id);
    const byId = new Map(nodes.map((node) => [node.id, node]));
    expect(byId.get(pdf.id)?.draggable).toBe(false);
    expect(byId.get(pdf.id)?.className).toBe('nodrag');
    expect(byId.get(audio.id)?.draggable).toBe(true);
    expect(byId.get(audio.id)?.className).toBeUndefined();
    expect(byId.get(text.id)?.draggable).toBe(true);
    expect(byId.get(text.id)?.className).toBeUndefined();
  });

  it('locks a non-PDF expanded block exactly the same way (type-agnostic)', () => {
    const image = createImageBlock();
    image.position = { x: 10, y: 20 };
    const layouts = new Map<string, BlockLayout>();
    const [node] = deriveStableNodes([image], layouts, null, [], [], false, undefined, false, null, image.id);
    expect(node.draggable).toBe(false);
    expect(node.className).toBe('nodrag');
  });

  it('without an expanded block nothing is locked (legacy call shape untouched)', () => {
    const pdf = createPdfBlock();
    pdf.position = { x: 0, y: 0 };
    const layouts = new Map<string, BlockLayout>();
    const [node] = deriveStableNodes([pdf], layouts, null, [], [], false);
    expect(node.draggable).toBe(true);
    expect(node.className).toBeUndefined();
  });

  it('expand/collapse rebuilds exactly the locked node; steady state reuses objects', () => {
    const pdf = createPdfBlock();
    pdf.position = { x: 0, y: 0 };
    const text = createTextBlock();
    text.position = { x: 0, y: 400 };
    const layouts = new Map<string, BlockLayout>();
    const collapsed = deriveStableNodes([pdf, text], layouts, null, [], [], false, undefined, false, null, null);
    const expanded = deriveStableNodes([pdf, text], layouts, null, [], collapsed, false, undefined, false, null, pdf.id);
    expect(expanded[0]).not.toBe(collapsed[0]);
    expect(expanded[0].draggable).toBe(false);
    expect(expanded[1]).toBe(collapsed[1]);
    const steady = deriveStableNodes([pdf, text], layouts, null, [], expanded, false, undefined, false, null, pdf.id);
    expect(steady[0]).toBe(expanded[0]);
    expect(steady[1]).toBe(expanded[1]);
    const back = deriveStableNodes([pdf, text], layouts, null, [], steady, false, undefined, false, null, null);
    expect(back[0].draggable).toBe(true);
    expect(back[0].className).toBeUndefined();
  });

  it('an ordinary canvas AUDIO node is always draggable (expanded PDF never locks it)', () => {
    // Acceptance: the player under the PDF strip is grabbed like any other
    // node. `expandedBlockId` is written only for PDF blocks, so an AUDIO
    // id can never match — pinned explicitly here.
    const pdf = createPdfBlock();
    pdf.position = { x: 0, y: 0 };
    const audio = createAudioBlock();
    audio.position = { x: 0, y: 64 };
    const layouts = new Map<string, BlockLayout>();
    for (const expanded of [null, pdf.id] as const) {
      const nodes = deriveStableNodes([pdf, audio], layouts, null, [], [], false, undefined, false, null, expanded);
      const audioNode = nodes.find((node) => node.id === audio.id)!;
      expect(audioNode.draggable).toBe(true);
      expect(audioNode.className).toBeUndefined();
    }
  });
});

describe('deriveStableNodes — selection echo stability (Maximum update depth guard)', () => {
  // React Flow reports deselection as an explicit `selected: false` boolean
  // (applyChange `select` case), while the canonical projection leaves the
  // flag `undefined` for unselected nodes. Treating `false` as different
  // from `undefined` rebuilds the node object on every deselect echo — a new
  // reference resets React Flow measurement (adoptUserNodes) and the
  // re-measure round-trips back through onNodesChange, i.e. the re-entry
  // burst behind "Maximum update depth exceeded" in <StoreUpdater>.
  // `false` and `undefined` must compare as the same deselected state and
  // reuse the previous node object.
  it('a deselect echo (selected:false) with an empty store selection reuses node objects', () => {
    const text = createTextBlock();
    text.position = { x: 0, y: 0 };
    const layouts = new Map<string, BlockLayout>();
    const selected = deriveStableNodes([text], layouts, null, [text.id], [], false);
    expect(selected[0].selected).toBe(true);
    // RF echo of the deselect: same content, explicit `false`.
    const echo = selected.map((node) => (node.id === text.id ? { ...node, selected: false } : node));
    const canonical = deriveStableNodes([text], layouts, null, [], echo, false);
    expect(canonical[0]).toBe(echo[0]);
    expect(canonical[0].selected).toBe(false);
  });

  it('a select transition still rebuilds exactly once (mechanism intact)', () => {
    const text = createTextBlock();
    text.position = { x: 0, y: 0 };
    const layouts = new Map<string, BlockLayout>();
    const idle = deriveStableNodes([text], layouts, null, [], [], false);
    const picked = deriveStableNodes([text], layouts, null, [text.id], idle, false);
    expect(picked[0]).not.toBe(idle[0]);
    expect(picked[0].selected).toBe(true);
    // Steady state reuses.
    const steady = deriveStableNodes([text], layouts, null, [text.id], picked, false);
    expect(steady[0]).toBe(picked[0]);
  });

  it('a deselect transition rebuilds once and then converges (no flap)', () => {
    const text = createTextBlock();
    text.position = { x: 0, y: 0 };
    const layouts = new Map<string, BlockLayout>();
    const picked = deriveStableNodes([text], layouts, null, [text.id], [], false);
    const dropped = deriveStableNodes([text], layouts, null, [], picked, false);
    expect(dropped[0]).not.toBe(picked[0]);
    const steady = deriveStableNodes([text], layouts, null, [], dropped, false);
    expect(steady[0]).toBe(dropped[0]);
    const again = deriveStableNodes([text], layouts, null, [], steady, false);
    expect(again[0]).toBe(steady[0]);
  });

  it('a keystroke (same position, same selection) reuses node objects', () => {
    const text = createTextBlock();
    text.position = { x: 0, y: 0 };
    const layouts = new Map<string, BlockLayout>();
    const before = deriveStableNodes([text], layouts, null, [text.id], [], false);
    // Typing replaces the block object (new data) but keeps the position.
    const typed = { ...text, data: { ...text.data, children: [{ type: 'paragraph', children: [{ type: 'text', text: 'x' }] }] } } as typeof text;
    const after = deriveStableNodes([typed], layouts, null, [text.id], before, false);
    expect(after[0]).toBe(before[0]);
  });
});

describe('deriveStableNodes — focused TEXT stays draggable (TEXT drag regression)', () => {
  // One click on an idle TEXT block enters editing (focusBlock). The node must
  // stay draggable so the block can still be moved by its frame or move grip
  // while editing; only a focused MATH node locks (LaTeX editor owns all
  // presses). Locks the regression where focused TEXT got `draggable: false`
  // and every text block froze right after the first click.
  it('a focused TEXT node stays draggable', () => {
    const text = createTextBlock();
    text.position = { x: 10, y: 20 };
    const layouts = new Map<string, BlockLayout>();
    const [node] = deriveStableNodes([text], layouts, text.id, [text.id], [], false);
    expect(node.draggable).toBe(true);
  });

  it('a focused MATH node stays locked', () => {
    const math = createMathBlock();
    math.position = { x: 10, y: 20 };
    const layouts = new Map<string, BlockLayout>();
    const [node] = deriveStableNodes([math], layouts, math.id, [math.id], [], false);
    expect(node.draggable).toBe(false);
  });

  it('unfocused TEXT and MATH nodes are draggable', () => {
    const text = createTextBlock();
    text.position = { x: 0, y: 0 };
    const math = createMathBlock();
    math.position = { x: 0, y: 200 };
    const layouts = new Map<string, BlockLayout>();
    const nodes = deriveStableNodes([text, math], layouts, null, [], [], false);
    for (const node of nodes) expect(node.draggable).toBe(true);
  });
});
