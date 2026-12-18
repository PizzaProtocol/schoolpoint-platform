import { describe, expect, it } from 'vitest';
import {
  cloneBlock,
  createTextBlock,
  documentRoundTrip,
  documentToPayload,
  payloadToDocument,
} from './adapters';
import {
  getTextBlockHideMode,
  isTextHiddenByDefault,
  isTextHideMode,
  normalizeTextHideMode,
  resolveTextHideMode,
} from './textHide';
import type { TextBlock } from './types';

const UUID = '3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f';

function payloadWithText(data: Record<string, unknown>): unknown {
  return {
    schemaVersion: 1,
    blocks: [{ id: UUID, type: 'TEXT', version: 1, data }],
  };
}

describe('textHide helpers', () => {
  it('normalizes missing and invalid values to safe defaults', () => {
    expect(normalizeTextHideMode(undefined)).toBe('none');
    expect(normalizeTextHideMode(null)).toBe('none');
    expect(normalizeTextHideMode('bogus')).toBe('none');
    expect(normalizeTextHideMode('blur')).toBe('blur');
    expect(normalizeTextHideMode('collapse')).toBe('collapse');
    expect(isTextHideMode('none')).toBe(true);
    expect(isTextHideMode('collapse')).toBe(true);
    expect(isTextHideMode('BLUR')).toBe(false);
  });

  it('resolves the interactive quick action mode (blur fallback)', () => {
    expect(resolveTextHideMode('collapse')).toBe('collapse');
    expect(resolveTextHideMode('blur')).toBe('blur');
    expect(resolveTextHideMode('none')).toBe('blur');
    expect(resolveTextHideMode(undefined)).toBe('blur');
  });

  it('treats only explicit true as hidden-by-default and defaults mode to none', () => {
    expect(isTextHiddenByDefault({ hiddenByDefault: true })).toBe(true);
    expect(isTextHiddenByDefault({ hiddenByDefault: false })).toBe(false);
    expect(isTextHiddenByDefault({})).toBe(false);
    expect(isTextHiddenByDefault(undefined)).toBe(false);
    expect(getTextBlockHideMode({})).toBe('none');
    expect(getTextBlockHideMode({ hideMode: 'collapse' })).toBe('collapse');
  });
});

describe('TEXT hide settings — persisted model contract', () => {
  it('preserves valid hideMode/hiddenByDefault on load', () => {
    const doc = payloadToDocument(
      payloadWithText({
        children: [{ type: 'text', text: 'x' }],
        hideMode: 'collapse',
        hiddenByDefault: true,
      }),
    );
    const block = doc?.blocks[0] as TextBlock;
    expect(block.data.hideMode).toBe('collapse');
    expect(block.data.hiddenByDefault).toBe(true);
  });

  it('drops invalid hideMode and non-boolean hiddenByDefault on load', () => {
    const doc = payloadToDocument(
      payloadWithText({
        children: [{ type: 'text', text: 'x' }],
        hideMode: 'fade',
        hiddenByDefault: 'yes',
      }),
    );
    const block = doc?.blocks[0] as TextBlock;
    expect(block.data.hideMode).toBeUndefined();
    expect(block.data.hiddenByDefault).toBeUndefined();
  });

  it('old lessons without hide fields keep their original payload shape', () => {
    const doc = { schemaVersion: 1 as const, blocks: [createTextBlock([{ type: 'text' as const, text: 'old' }])] };
    const payload = documentToPayload(doc);
    const data = (payload.blocks[0] as { data: Record<string, unknown> }).data;
    expect(data).toEqual({ children: [{ type: 'text', text: 'old' }] });
    expect('hideMode' in data).toBe(false);
    expect('hiddenByDefault' in data).toBe(false);
  });

  it('round-trips hide fields through payload serialization', () => {
    const block = createTextBlock([{ type: 'text', text: 'x' }]);
    block.data.hideMode = 'blur';
    block.data.hiddenByDefault = true;
    const doc = { schemaVersion: 1 as const, blocks: [block] };
    const payload = documentToPayload(doc);
    const data = (payload.blocks[0] as { data: Record<string, unknown> }).data;
    expect(data.hideMode).toBe('blur');
    expect(data.hiddenByDefault).toBe(true);
    const restored = documentRoundTrip(doc).blocks[0] as TextBlock;
    expect(restored.data.hideMode).toBe('blur');
    expect(restored.data.hiddenByDefault).toBe(true);
  });

  it('omits default hide values from the wire payload', () => {
    const block = createTextBlock([{ type: 'text', text: 'x' }]);
    block.data.hideMode = 'none';
    block.data.hiddenByDefault = false;
    const payload = documentToPayload({ schemaVersion: 1, blocks: [block] });
    const data = (payload.blocks[0] as { data: Record<string, unknown> }).data;
    expect(data).toEqual({ children: [{ type: 'text', text: 'x' }] });
    expect('hideMode' in data).toBe(false);
    expect('hiddenByDefault' in data).toBe(false);
  });

  it('duplicate/deep clone carries hide settings without sharing references', () => {
    const block = createTextBlock([{ type: 'text', text: 'x' }]);
    block.data.hideMode = 'collapse';
    block.data.hiddenByDefault = true;
    const copy = cloneBlock(block);
    expect(copy.data.hideMode).toBe('collapse');
    expect(copy.data.hiddenByDefault).toBe(true);
    expect(copy.data).not.toBe(block.data);
  });
});
