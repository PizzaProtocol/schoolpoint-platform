import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadToolbarState, saveToolbarState, DEFAULT_TOOLBAR_STATE } from '../../../shared/editor/toolbar/toolbarState';
import type { ToolbarState } from '../../../shared/editor/toolbar/toolbarState';

describe('toolbarState (client-side toolbar persistence)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('returns default state when nothing was stored', () => {
    expect(loadToolbarState()).toEqual(DEFAULT_TOOLBAR_STATE);
  });

  it('round-trips a saved toolbar state', () => {
    const state: ToolbarState = {
      isCollapsed: true,
      isPinned: false,
      isDocked: true,
      dockEdge: 'right',
      position: { x: 500, y: 300 },
    };
    saveToolbarState(state);
    expect(loadToolbarState()).toEqual(state);
  });

  it('returns default for malformed JSON', () => {
    localStorage.setItem('schoolpoint:editor:toolbar_state', 'not-json');
    expect(loadToolbarState()).toEqual(DEFAULT_TOOLBAR_STATE);
  });

  it('returns default for an array', () => {
    localStorage.setItem('schoolpoint:editor:toolbar_state', JSON.stringify([1, 2, 3]));
    expect(loadToolbarState()).toEqual(DEFAULT_TOOLBAR_STATE);
  });

  it('returns default when isCollapsed is not boolean', () => {
    localStorage.setItem(
      'schoolpoint:editor:toolbar_state',
      JSON.stringify({ ...DEFAULT_TOOLBAR_STATE, isCollapsed: 'yes' }),
    );
    expect(loadToolbarState()).toEqual(DEFAULT_TOOLBAR_STATE);
  });

  it('returns default when dockEdge is invalid', () => {
    localStorage.setItem(
      'schoolpoint:editor:toolbar_state',
      JSON.stringify({ ...DEFAULT_TOOLBAR_STATE, dockEdge: 'top' }),
    );
    expect(loadToolbarState()).toEqual(DEFAULT_TOOLBAR_STATE);
  });

  it('returns default when position.x is not a number', () => {
    localStorage.setItem(
      'schoolpoint:editor:toolbar_state',
      JSON.stringify({ ...DEFAULT_TOOLBAR_STATE, position: { x: '10', y: 20 } }),
    );
    expect(loadToolbarState()).toEqual(DEFAULT_TOOLBAR_STATE);
  });

  it('returns default when position.y is NaN', () => {
    localStorage.setItem(
      'schoolpoint:editor:toolbar_state',
      JSON.stringify({ ...DEFAULT_TOOLBAR_STATE, position: { x: 10, y: NaN } }),
    );
    expect(loadToolbarState()).toEqual(DEFAULT_TOOLBAR_STATE);
  });

  it('returns default when position is missing', () => {
    localStorage.setItem(
      'schoolpoint:editor:toolbar_state',
      JSON.stringify({ isCollapsed: false, isPinned: false, isDocked: false, dockEdge: 'left' }),
    );
    expect(loadToolbarState()).toEqual(DEFAULT_TOOLBAR_STATE);
  });

  it('accepts all three dock edges', () => {
    for (const edge of ['left', 'right', 'bottom'] as const) {
      localStorage.clear();
      saveToolbarState({ ...DEFAULT_TOOLBAR_STATE, isDocked: true, dockEdge: edge });
      expect(loadToolbarState().dockEdge).toBe(edge);
    }
  });

  it('preserves negative coordinates', () => {
    saveToolbarState({ ...DEFAULT_TOOLBAR_STATE, position: { x: -100, y: -200 } });
    expect(loadToolbarState().position).toEqual({ x: -100, y: -200 });
  });

  it('overwrites previous state', () => {
    saveToolbarState({ ...DEFAULT_TOOLBAR_STATE, isCollapsed: true });
    saveToolbarState({ ...DEFAULT_TOOLBAR_STATE, isCollapsed: false, isPinned: true });
    expect(loadToolbarState().isCollapsed).toBe(false);
    expect(loadToolbarState().isPinned).toBe(true);
  });
});
