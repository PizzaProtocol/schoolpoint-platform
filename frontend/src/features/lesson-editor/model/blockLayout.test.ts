import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  areLayoutMapsEqual,
  clearBlockLayouts,
  DEFAULT_BLOCK_POSITION,
  isSameBlockLayout,
  loadBlockLayouts,
  removeBlockLayout,
  saveBlockLayout,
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
