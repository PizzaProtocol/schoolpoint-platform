import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadViewport, saveViewport, MIN_ZOOM, MAX_ZOOM, viewportStorageKey } from './viewportPersistence';

describe('viewportPersistence (client-side viewport persistence)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('returns null when nothing was stored', () => {
    expect(loadViewport(42)).toBeNull();
  });

  it('round-trips a saved viewport', () => {
    saveViewport(42, { x: 100, y: -200, zoom: 1.5 });
    expect(loadViewport(42)).toEqual({ x: 100, y: -200, zoom: 1.5 });
  });

  it('uses the correct storage key', () => {
    expect(viewportStorageKey(42)).toBe('schoolpoint:editor:viewport:lesson:42');
    expect(viewportStorageKey('abc')).toBe('schoolpoint:editor:viewport:lesson:abc');
  });

  it('isolates viewports per lesson', () => {
    saveViewport(1, { x: 10, y: 20, zoom: 1 });
    saveViewport(2, { x: 30, y: 40, zoom: 0.8 });
    expect(loadViewport(1)).toEqual({ x: 10, y: 20, zoom: 1 });
    expect(loadViewport(2)).toEqual({ x: 30, y: 40, zoom: 0.8 });
  });

  it('overwrites a previous viewport for the same lesson', () => {
    saveViewport(42, { x: 0, y: 0, zoom: 1 });
    saveViewport(42, { x: 500, y: 300, zoom: 2 });
    expect(loadViewport(42)).toEqual({ x: 500, y: 300, zoom: 2 });
  });

  it('rejects stored data with non-finite x', () => {
    localStorage.setItem(
      viewportStorageKey(1),
      JSON.stringify({ x: NaN, y: 10, zoom: 1 }),
    );
    expect(loadViewport(1)).toBeNull();
  });

  it('rejects stored data with non-finite y', () => {
    localStorage.setItem(
      viewportStorageKey(1),
      JSON.stringify({ x: 10, y: Infinity, zoom: 1 }),
    );
    expect(loadViewport(1)).toBeNull();
  });

  it('rejects stored data with non-finite zoom', () => {
    localStorage.setItem(
      viewportStorageKey(1),
      JSON.stringify({ x: 10, y: 10, zoom: NaN }),
    );
    expect(loadViewport(1)).toBeNull();
  });

  it('rejects zoom below minimum', () => {
    saveViewport(1, { x: 0, y: 0, zoom: MIN_ZOOM - 0.1 });
    expect(loadViewport(1)).toBeNull();
  });

  it('rejects zoom above maximum', () => {
    saveViewport(1, { x: 0, y: 0, zoom: MAX_ZOOM + 0.1 });
    expect(loadViewport(1)).toBeNull();
  });

  it('accepts zoom at boundary values', () => {
    saveViewport(1, { x: 0, y: 0, zoom: MIN_ZOOM });
    expect(loadViewport(1)).toEqual({ x: 0, y: 0, zoom: MIN_ZOOM });
    saveViewport(1, { x: 0, y: 0, zoom: MAX_ZOOM });
    expect(loadViewport(1)).toEqual({ x: 0, y: 0, zoom: MAX_ZOOM });
  });

  it('returns null for malformed JSON', () => {
    localStorage.setItem(viewportStorageKey(1), 'not-json');
    expect(loadViewport(1)).toBeNull();
  });

  it('returns null for an array', () => {
    localStorage.setItem(viewportStorageKey(1), JSON.stringify([1, 2, 3]));
    expect(loadViewport(1)).toBeNull();
  });

  it('returns null for a missing x field', () => {
    localStorage.setItem(
      viewportStorageKey(1),
      JSON.stringify({ y: 10, zoom: 1 }),
    );
    expect(loadViewport(1)).toBeNull();
  });

  it('returns null for a missing zoom field', () => {
    localStorage.setItem(
      viewportStorageKey(1),
      JSON.stringify({ x: 10, y: 10 }),
    );
    expect(loadViewport(1)).toBeNull();
  });

  it('returns null for a string x', () => {
    localStorage.setItem(
      viewportStorageKey(1),
      JSON.stringify({ x: '10', y: 10, zoom: 1 }),
    );
    expect(loadViewport(1)).toBeNull();
  });

  it('handles negative coordinates', () => {
    saveViewport(1, { x: -500, y: -300, zoom: 0.5 });
    expect(loadViewport(1)).toEqual({ x: -500, y: -300, zoom: 0.5 });
  });

  it('handles zero zoom', () => {
    // Zero is below MIN_ZOOM (0.2), so should be rejected
    saveViewport(1, { x: 0, y: 0, zoom: 0 });
    expect(loadViewport(1)).toBeNull();
  });
});
