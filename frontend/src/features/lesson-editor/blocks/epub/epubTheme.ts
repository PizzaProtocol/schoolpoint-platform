import type { Rendition } from 'epubjs';
import type { EpubThemeMode } from '../../model/pdfPanelStore';

/**
 * Pure EPUB reader theme model + epub.js application (no React, no store).
 *
 * `themeMode` is a READER display preference (the zoom precedent):
 * - `app` — the book follows the SchoolPoint app theme (light/dark).
 *   Default. Applied through the epub.js themes API on the LIVE rendition.
 * - `original` — the author's book styles, with our overrides removed.
 *
 * Engine contract (epub.js 0.3.93, verified against `src/themes.js`):
 * - `registerCss(name, css)` stores a SERIALIZED stylesheet. `select(name)`
 *   injects it into LIVE contents only (`update()` iterates
 *   `getContents()`); new chapters receive it through the content hook
 *   (`inject()`) ONLY for `rules`/`url` themes — SERIALIZED themes are
 *   skipped there (only the class is toggled). Selecting before the first
 *   display (empty contents) therefore themes NOTHING, and chapter turns
 *   after a switch lose the stylesheet. The reader theme is consequently
 *   ensured PER CONTENT DOCUMENT via our own `hooks.content` handler
 *   (`ensureEpubThemeForContent`) — the hook fires in `afterDisplayed`
 *   (`src/rendition.js`) with a ready document.
 * - Same-key writes REPLACE the `<style id="epubjs-inserted-css-<name>">`
 *   node content (no insertRule duplication, unlike `registerRules` which
 *   appends on every select).
 * - `select("default")` is NOT a return to author styles: previously
 *   injected `<style>` nodes are never removed by the engine, only the
 *   class is toggled. `original` therefore removes our style nodes and
 *   classes explicitly (see `clearEpubAppTheme`), then resets `_current`
 *   to `default` so future chapters stay untouched.
 *
 * Zoom coexistence: reader zoom travels through `override("font-size")`
 * (inline style on the content element) — a channel this module never
 * writes or clears, so theme switches never reset the zoom.
 *
 * CSS minimality (deliberate): only `body` (canvas), headings (contrast
 * guarantee) and links (readability) are touched. Images, SVG, math,
 * tables, diagrams and author block backgrounds are never selected — no
 * blanket `div`/`span`/`svg` rules, no `filter: invert()`, no `!important`
 * (our stylesheet is appended last, so it wins specificity ties; an
 * author's explicit `!important` keeps winning, by design).
 */

export type { EpubThemeMode };

/** Reader theme name registered with epub.js for the light app theme. */
export const EPUB_THEME_LIGHT_NAME = 'sp-light';
/** Reader theme name registered with epub.js for the dark app theme. */
export const EPUB_THEME_DARK_NAME = 'sp-dark';

/** App theme value consumed from `useThemeMode().mode`. */
export type EpubAppTheme = 'light' | 'dark';

function themeName(appTheme: EpubAppTheme): string {
  return appTheme === 'dark' ? EPUB_THEME_DARK_NAME : EPUB_THEME_LIGHT_NAME;
}

const ALL_THEME_NAMES = [EPUB_THEME_LIGHT_NAME, EPUB_THEME_DARK_NAME] as const;

/**
 * Effective reader theme for a (viewer mode, app theme) pair.
 * `null` = `original`: no reader stylesheet, author styles apply.
 * Pure — the single decision point behind the 2x2 matrix.
 */
export function resolveEpubThemeName(mode: EpubThemeMode, appTheme: EpubAppTheme): string | null {
  if (mode === 'original') return null;
  return themeName(appTheme);
}

/** Minimal Contents surface used for per-chapter theme ensuring. */
export interface EpubThemeContent {
  addClass?: (name: string) => void;
  removeClass?: (name: string) => void;
  document?: Document | undefined;
}

function themeNodeId(name: string): string {
  return `epubjs-inserted-css-${name}`;
}

function removeContentThemeNodes(
  content: EpubThemeContent,
  names: readonly string[],
): void {
  for (const name of names) {
    try {
      content.removeClass?.(name);
    } catch {
      /* a half-destroyed document must never break the switch */
    }
    try {
      content.document?.getElementById(themeNodeId(name))?.remove();
    } catch {
      /* same — teardown owns the iframe, we only clean up */
    }
  }
}

/**
 * Ensure the reader theme inside ONE chapter document (the unit the
 * engine's content hook delivers). Replace-by-node-id: re-running with the
 * same theme rewrites the node content instead of duplicating it.
 * `original` removes only our nodes/classes — author stylesheets, epub.js
 * runtime styles and book content are never touched. Never throws;
 * `false` = no document to work with (caller keeps the reader running).
 */
export function ensureEpubThemeForContent(
  content: EpubThemeContent | null | undefined,
  mode: EpubThemeMode,
  appTheme: EpubAppTheme,
): boolean {
  try {
    if (content == null) return false;
    if (mode === 'original') {
      removeContentThemeNodes(content, ALL_THEME_NAMES);
      return true;
    }
    const current = themeName(appTheme);
    const stale = current === EPUB_THEME_DARK_NAME ? EPUB_THEME_LIGHT_NAME : EPUB_THEME_DARK_NAME;
    removeContentThemeNodes(content, [stale]);
    const css = epubThemeCss(appTheme);
    const doc = content.document;
    if (doc == null) return false;
    const id = themeNodeId(current);
    let node = doc.getElementById(id);
    if (node == null) {
      const head = doc.head ?? doc.getElementsByTagName('head')[0] ?? null;
      if (head == null) return false;
      node = doc.createElement('style');
      node.id = id;
      head.appendChild(node);
    }
    // Same node the engine's `addStylesheetCss` would own (identical id):
    // whichever writer runs, the content converges instead of duplicating.
    if (node.textContent !== css) node.textContent = css;
    try {
      content.addClass?.(current);
    } catch {
      /* class is cosmetic next to the stylesheet — never fail the theme */
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Serialized reader CSS for one app theme. Colors follow
 * `shared/design-system/tokens.ts` (no invented palette):
 * - light: ink `#14151A` (`light.textPrimary`), paper `#FFFFFF`
 *   (neutral reading canvas), links `#2563EB` (`lightSemantic.info`);
 * - dark: ink `#F8FAFC` (`dark.textPrimary`), paper `#161B22`
 *   (`dark.bgSecondary`), links `#8AB4FF` (contrast-adjusted derivative of
 *   `semantic.info #3B82F6` — the raw value is too dark for dark paper).
 */
export function epubThemeCss(appTheme: EpubAppTheme): string {
  const ink = appTheme === 'dark' ? '#F8FAFC' : '#14151A';
  const paper = appTheme === 'dark' ? '#161B22' : '#FFFFFF';
  const link = appTheme === 'dark' ? '#8AB4FF' : '#2563EB';
  return (
    `body{background-color:${paper};color:${ink};}` +
    `h1,h2,h3,h4,h5,h6{color:${ink};}` +
    `a,a:link{color:${link};}`
  );
}

/** Live chapter documents of a rendition (defensive: engine may be gone). */
function liveContents(rendition: Rendition): EpubThemeContent[] {
  try {
    const contents = (
      rendition as unknown as { getContents?: () => unknown }
    ).getContents?.();
    return Array.isArray(contents) ? (contents as EpubThemeContent[]) : [];
  } catch {
    return [];
  }
}

function removeThemeNodes(rendition: Rendition, names: readonly string[]): void {
  for (const content of liveContents(rendition)) {
    removeContentThemeNodes(content, names);
  }
}

/**
 * Register both reader themes on a fresh rendition. Idempotent and safe to
 * call right after `renderTo`, BEFORE the first `display()`. Registration
 * alone themes nothing (see the engine contract above) — the host also
 * installs a `hooks.content` handler (`ensureEpubThemeForContent`) so every
 * chapter document converges as it loads. Never throws.
 */
export function registerEpubThemes(rendition: Rendition): boolean {
  try {
    rendition.themes.registerCss(EPUB_THEME_LIGHT_NAME, epubThemeCss('light'));
    rendition.themes.registerCss(EPUB_THEME_DARK_NAME, epubThemeCss('dark'));
    return true;
  } catch {
    return false;
  }
}

/**
 * Apply the `app` mode for the given app theme on the LIVE rendition:
 * drops the stale sibling theme's nodes (the engine never removes them)
 * and selects the current one. Covers documents already displayed; newly
 * loaded chapters converge through the host's `hooks.content` handler.
 * No Book/Rendition rebuild, no reload. Never throws; `false` = engine
 * unavailable, reader keeps working.
 */
export function applyEpubAppTheme(rendition: Rendition, appTheme: EpubAppTheme): boolean {
  try {
    const current = themeName(appTheme);
    const stale = current === EPUB_THEME_DARK_NAME ? EPUB_THEME_LIGHT_NAME : EPUB_THEME_DARK_NAME;
    removeThemeNodes(rendition, [stale]);
    rendition.themes.select(current);
    return true;
  } catch {
    return false;
  }
}

/**
 * Return to the author's (`original`) styles on the LIVE rendition:
 * removes OUR style nodes and classes, then resets the engine's
 * `_current` to `default` so subsequently loaded chapters receive no
 * reader stylesheet (the host's `hooks.content` handler enforces the
 * same per new document). Zoom (`override("font-size")`) is untouched.
 * Never throws.
 */
export function clearEpubAppTheme(rendition: Rendition): boolean {
  try {
    removeThemeNodes(rendition, [EPUB_THEME_LIGHT_NAME, EPUB_THEME_DARK_NAME]);
    rendition.themes.select('default');
    return true;
  } catch {
    return false;
  }
}
