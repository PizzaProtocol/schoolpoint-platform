import { describe, expect, it } from 'vitest';
import { consumeImagePick, requestImagePick } from './imagePickRequest';

describe('imagePickRequest', () => {
  it('is consumed once by the matching block only', () => {
    requestImagePick('block-a');
    expect(consumeImagePick('block-b')).toBe(false);
    expect(consumeImagePick('block-a')).toBe(true);
    expect(consumeImagePick('block-a')).toBe(false);
  });

  it('is replaced by a newer request', () => {
    requestImagePick('block-a');
    requestImagePick('block-b');
    expect(consumeImagePick('block-a')).toBe(false);
    expect(consumeImagePick('block-b')).toBe(true);
  });
});
