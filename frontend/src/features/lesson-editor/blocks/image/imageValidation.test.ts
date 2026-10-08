import { describe, expect, it } from 'vitest';
import {
  MAX_IMAGE_BYTES,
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
