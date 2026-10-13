import { describe, expect, it } from 'vitest';
import {
  EPUB_ZOOM_DEFAULT,
  EPUB_ZOOM_MAX,
  EPUB_ZOOM_MIN,
  EPUB_ZOOM_STEP,
  clampZoom,
  stepZoom,
  zoomFontSize,
  zoomLabel,
} from './epubZoom';

/**
 * PREPARED, NOT RUN (verification scope forbids test execution):
 * `npx vitest run src/features/lesson-editor/blocks/epub/epubZoom.test.ts`.
 *
 * Reader zoom model: 100% default, 70–200% bounds, 10% step. Pure math —
 * no epub.js runtime, no DOM.
 */
describe('epubZoom — bounds, step and label', () => {
  it('defaults to 100% with a 10% step inside 70–200%', () => {
    expect(EPUB_ZOOM_DEFAULT).toBe(100);
    expect(EPUB_ZOOM_MIN).toBe(70);
    expect(EPUB_ZOOM_MAX).toBe(200);
    expect(EPUB_ZOOM_STEP).toBe(10);
  });

  it('clamps into range and normalizes to integers', () => {
    expect(clampZoom(100)).toBe(100);
    expect(clampZoom(69)).toBe(70);
    expect(clampZoom(201)).toBe(200);
    expect(clampZoom(115.6)).toBe(116);
    expect(clampZoom(Number.NaN)).toBe(EPUB_ZOOM_DEFAULT);
    expect(clampZoom(Number.POSITIVE_INFINITY)).toBe(EPUB_ZOOM_DEFAULT);
  });

  it('steps by 10 and sticks at the bounds', () => {
    expect(stepZoom(100, 'in')).toBe(110);
    expect(stepZoom(100, 'out')).toBe(90);
    expect(stepZoom(195, 'in')).toBe(200);
    expect(stepZoom(200, 'in')).toBe(200);
    expect(stepZoom(75, 'out')).toBe(70);
    expect(stepZoom(70, 'out')).toBe(70);
  });

  it('builds the themes-API payload and the reader label', () => {
    expect(zoomFontSize(100)).toBe('100%');
    expect(zoomFontSize(140)).toBe('140%');
    expect(zoomFontSize(999)).toBe('200%');
    expect(zoomLabel(100)).toBe('100%');
    expect(zoomLabel(70)).toBe('70%');
  });
});
