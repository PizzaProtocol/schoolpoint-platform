import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_IMAGE_BYTES,
  decodeImageDimensions,
  imageValidationMessage,
  validateImageFileMeta,
} from './imageValidation';

const file = (name: string, type: string, size: number): { name: string; type: string; size: number } => ({
  name,
  type,
  size,
});

describe('validateImageFileMeta', () => {
  it.each([
    ['photo.png', 'image/png'],
    ['photo.JPG', 'image/jpeg'],
    ['photo.jpg', 'image/jpg'],
    ['photo.jpeg', 'image/jpeg'],
    ['diagram.webp', 'image/webp'],
  ])('accepts %s (%s)', (name, type) => {
    expect(validateImageFileMeta(file(name, type, 1024))).toBeNull();
  });

  it('accepts files with an empty MIME type when the extension is valid', () => {
    expect(validateImageFileMeta(file('photo.png', '', 1024))).toBeNull();
  });

  it.each([
    ['anim.gif', 'image/gif'],
    ['vector.svg', 'image/svg+xml'],
    ['doc.pdf', 'application/pdf'],
    ['notes.txt', 'text/plain'],
    ['noext', 'image/png'],
  ])('rejects %s (%s) as unsupported', (name, type) => {
    expect(validateImageFileMeta(file(name, type, 1024))).toEqual({ kind: 'unsupported-type' });
  });

  it('rejects a renamed text file even with an image MIME type', () => {
    expect(validateImageFileMeta(file('notes.txt', 'image/jpeg', 100))).toEqual({ kind: 'unsupported-type' });
  });

  it('rejects an image extension with a non-image MIME type', () => {
    expect(validateImageFileMeta(file('photo.png', 'text/plain', 100))).toEqual({ kind: 'unsupported-type' });
  });

  it('rejects oversized files before any upload', () => {
    expect(validateImageFileMeta(file('huge.png', 'image/png', MAX_IMAGE_BYTES + 1))).toEqual({
      kind: 'oversize',
      maxBytes: MAX_IMAGE_BYTES,
    });
  });

  it('accepts a file exactly at the size limit', () => {
    expect(validateImageFileMeta(file('edge.png', 'image/png', MAX_IMAGE_BYTES))).toBeNull();
  });

  it('produces human-readable messages', () => {
    expect(imageValidationMessage({ kind: 'unsupported-type' })).toContain('PNG');
    expect(imageValidationMessage({ kind: 'oversize', maxBytes: MAX_IMAGE_BYTES })).toContain('10');
  });
});

describe('decodeImageDimensions', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('falls back to HTMLImageElement when createImageBitmap rejects a valid file', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('unsupported')));
    class FakeImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      naturalWidth = 640;
      naturalHeight = 480;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal('Image', FakeImage);
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: vi.fn(() => 'blob:decode-test'),
      revokeObjectURL: vi.fn(),
    });

    await expect(decodeImageDimensions(new Blob(['image-bytes']))).resolves.toEqual({
      width: 640,
      height: 480,
    });
  });
});
