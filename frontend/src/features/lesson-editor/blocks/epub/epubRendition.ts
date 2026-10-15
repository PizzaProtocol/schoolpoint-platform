/**
 * Pure epub.js Rendition geometry (no React, no store, no runtime).
 *
 * Single-page contract: the rendition MUST render one page at a time.
 * epub.js defaults to `spread: "auto"`, which shows a TWO-page spread
 * whenever the container is ≥ `minSpreadWidth` (800px) — exactly the wide
 * panel case. `spread: "none"` is the supported engine-level switch
 * (Layout honors `"none" | "always" | "auto"`; `settings.spread` wins over
 * book metadata in `determineLayoutProperties`), forcing `divisor = 1` at
 * any width. No custom pagination, no column CSS hacks: with divisor 1 the
 * paginated manager lays out a single full-width column, and `resize()`
 * keeps it on panel/dock changes without rebuilding Book/Rendition.
 */

export const EPUB_RENDER_FALLBACK_WIDTH = 600;
export const EPUB_RENDER_FALLBACK_HEIGHT = 800;

export interface EpubRenditionOptions {
  width: number;
  height: number;
  allowScriptedContent: false;
  /** Engine-level single-page switch (see module contract above). */
  spread: 'none';
}

/**
 * Build the `renderTo` options for the lesson reader. Zero/negative
 * container sizes (parked hidden viewer at open time) fall back to fixed
 * floors; the ResizeObserver reflow corrects them once laid out.
 */
export function epubRenditionOptions(clientWidth: number, clientHeight: number): EpubRenditionOptions {
  return {
    width: clientWidth > 0 ? clientWidth : EPUB_RENDER_FALLBACK_WIDTH,
    height: clientHeight > 0 ? clientHeight : EPUB_RENDER_FALLBACK_HEIGHT,
    allowScriptedContent: false,
    spread: 'none',
  };
}
