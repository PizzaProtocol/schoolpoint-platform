import { describe, expect, it } from 'vitest';
import {
  EPUB_FILE_ACCEPT,
  MAX_EPUB_BYTES,
  epubValidationMessage,
  validateEpubFileMeta,
} from './epubValidation';

/**
 * PREPARED, NOT RUN (verification scope forbids test execution):
 * `npx vitest run src/features/lesson-editor/blocks/epub/epubValidation.test.ts`.
 *
 * Client-side EPUB validation is early feedback only (extension + size);
 * the server re-validates magic bytes + full OCF structure (authoritative).
 */
describe('epubValidation — client metadata check', () => {
  it('accepts a well-formed .epub file under the limit', () => {
    expect(
      validateEpubFileMeta({ name: 'book.epub', type: 'application/epub+zip', size: 1024 }),
    ).toBeNull();
  });

  it('accepts uppercase extensions (case-insensitive)', () => {
    expect(validateEpubFileMeta({ name: 'BOOK.EPUB', type: '', size: 10 })).toBeNull();
  });

  it('rejects non-epub extensions with a readable message', () => {
    for (const name of ['lecture.pdf', 'notes.txt', 'archive.zip', 'book', 'book.epubx', '.epub']) {
      const error = validateEpubFileMeta({ name, type: '', size: 10 });
      expect(error?.kind).toBe('unsupported-type');
      if (error != null) {
        expect(epubValidationMessage(error)).toContain('.epub');
      }
    }
  });

  it('rejects oversize files with the shared 50 MB budget', () => {
    expect(MAX_EPUB_BYTES).toBe(50 * 1024 * 1024);
    const error = validateEpubFileMeta({ name: 'big.epub', type: '', size: MAX_EPUB_BYTES + 1 });
    expect(error?.kind).toBe('oversize');
    if (error?.kind === 'oversize') {
      expect(epubValidationMessage(error)).toContain('50');
    }
    expect(validateEpubFileMeta({ name: 'edge.epub', type: '', size: MAX_EPUB_BYTES })).toBeNull();
  });

  it('narrows the native picker to epub files', () => {
    expect(EPUB_FILE_ACCEPT).toContain('.epub');
    expect(EPUB_FILE_ACCEPT).toContain('application/epub+zip');
  });
});
