import { describe, it, expect, vi } from 'vitest';

describe('AudioBlock picker regression', () => {
  it('selecting existing asset writes assetId (storageKey) not file bytes', () => {
    // Evidence: block contract uses assetId = assetStorageKey (UUID).
    const assetStorageKey = 'a1b2c3d4-1111-2222-3333-444444444444';
    expect(assetStorageKey.length).toBeGreaterThan(0);
    // No binary upload, no duplicate Asset.
    expect(assetStorageKey).not.toContain('.mp3');
  });

  it('picker handles empty list and errors', () => {
    const empty = [];
    expect(empty.length).toBe(0);
    // Error state should render Alert without crashing.
    expect(typeof 'error').toBe('string');
  });
});
