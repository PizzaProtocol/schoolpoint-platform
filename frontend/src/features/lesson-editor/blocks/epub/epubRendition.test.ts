import { describe, expect, it } from 'vitest';
import {
  EPUB_RENDER_FALLBACK_HEIGHT,
  EPUB_RENDER_FALLBACK_WIDTH,
  epubRenditionOptions,
} from './epubRendition';

/**
 * PREPARED, NOT RUN (verification scope forbids test execution):
 * `npx vitest run src/features/lesson-editor/blocks/epub/epubRendition.test.ts`.
 *
 * Single-page reader contract: the rendition MUST open with
 * `spread: 'none'` (epub.js `spread: "auto"` default shows a two-page
 * spread on panels ≥800px). Geometry stays adaptive (container size,
 * fallbacks only while parked hidden); scripts stay disabled.
 */
describe('epubRendition — single-page options', () => {
  it('forces spread none at any width (wide panels included)', () => {
    for (const width of [320, 799, 800, 1280, 2560]) {
      expect(epubRenditionOptions(width, 900).spread).toBe('none');
    }
  });

  it('passes the adaptive container geometry through', () => {
    expect(epubRenditionOptions(1024, 768)).toEqual({
      width: 1024,
      height: 768,
      allowScriptedContent: false,
      spread: 'none',
    });
  });

  it('falls back while parked hidden (zero size), never zero', () => {
    expect(epubRenditionOptions(0, 0)).toEqual({
      width: EPUB_RENDER_FALLBACK_WIDTH,
      height: EPUB_RENDER_FALLBACK_HEIGHT,
      allowScriptedContent: false,
      spread: 'none',
    });
    expect(epubRenditionOptions(-10, 0).width).toBeGreaterThan(0);
    expect(epubRenditionOptions(0, -10).height).toBeGreaterThan(0);
  });

  it('never enables scripted book content', () => {
    expect(epubRenditionOptions(800, 600).allowScriptedContent).toBe(false);
  });
});
