import { describe, expect, it, vi } from 'vitest';

import {
  applyEpubAppTheme,
  clearEpubAppTheme,
  ensureEpubThemeForContent,
  epubThemeCss,
  registerEpubThemes,
  resolveEpubThemeName,
} from './epubTheme';
import {
  DEFAULT_EPUB_THEME_MODE,
  parseEpubThemeMode,
  pdfPanelStorageKey,
  usePdfPanelStore,
} from '../../model/pdfPanelStore';

/**
 * Pure reader-theme contract (no epub.js runtime, no React):
 *  - default mode is `app`, stored garbage normalizes to `app`;
 *  - reader CSS carries the SchoolPoint palette and never selects
 *    images/SVG/math/diagrams, never inverts, never uses `!important`;
 *  - apply/clear go through `registerCss`/`select` plus explicit style-node
 *    removal (`select("default")` alone is NOT a reset — engine fact);
 *  - a destroyed engine degrades to `false`, never throws.
 */

interface FakeContent {
  removedClasses: string[];
  removedNodeIds: string[];
  presentNodeIds: Set<string>;
  document: { getElementById: (id: string) => { remove: () => void } | null };
  removeClass: (name: string) => void;
}

function makeContent(withNodes: string[] = []): FakeContent {
  const presentNodeIds = new Set(withNodes);
  const removedNodeIds: string[] = [];
  const removedClasses: string[] = [];
  return {
    removedClasses,
    removedNodeIds,
    presentNodeIds,
    document: {
      getElementById: (id: string) =>
        presentNodeIds.has(id)
          ? {
              remove: () => {
                removedNodeIds.push(id);
                presentNodeIds.delete(id);
              },
            }
          : null,
    },
    removeClass: (name: string) => {
      removedClasses.push(name);
    },
  };
}

function makeRendition(contents: FakeContent[]) {
  return {
    getContents: vi.fn(() => contents),
    themes: {
      registerCss: vi.fn(),
      select: vi.fn(),
      fontSize: vi.fn(),
    },
  };
}

describe('epubTheme — mode contract', () => {
  it('defaults to app and normalizes missing/garbage stored values', () => {
    expect(DEFAULT_EPUB_THEME_MODE).toBe('app');
    expect(parseEpubThemeMode('app')).toBe('app');
    expect(parseEpubThemeMode('original')).toBe('original');
    expect(parseEpubThemeMode(undefined)).toBe('app');
    expect(parseEpubThemeMode(null)).toBe('app');
    expect(parseEpubThemeMode('dark')).toBe('app');
    expect(parseEpubThemeMode(42)).toBe('app');
  });

  it('persists per lesson in the panel entry and restores on bind', () => {
    localStorage.clear();
    usePdfPanelStore.getState().bindLesson(41);
    expect(usePdfPanelStore.getState().epubThemeMode).toBe('app');

    usePdfPanelStore.getState().setEpubThemeMode('original');
    expect(usePdfPanelStore.getState().epubThemeMode).toBe('original');
    const raw = localStorage.getItem(pdfPanelStorageKey(41));
    expect(raw).toContain('"epubThemeMode":"original"');

    // A legacy entry without the flag reads back as `app`.
    localStorage.setItem(pdfPanelStorageKey(42), JSON.stringify({ dock: 'RIGHT', panelMode: 'normal' }));
    usePdfPanelStore.getState().bindLesson(42);
    expect(usePdfPanelStore.getState().epubThemeMode).toBe('app');
  });
});

describe('epubTheme — effective theme matrix', () => {
  it('resolves app + light/dark to the matching reader theme', () => {
    expect(resolveEpubThemeName('app', 'light')).toBe('sp-light');
    expect(resolveEpubThemeName('app', 'dark')).toBe('sp-dark');
  });

  it('resolves original to no reader theme regardless of the app theme', () => {
    expect(resolveEpubThemeName('original', 'light')).toBeNull();
    expect(resolveEpubThemeName('original', 'dark')).toBeNull();
  });
});

describe('epubTheme — reader CSS', () => {
  it('light CSS uses the SchoolPoint light ink on a light canvas', () => {
    const css = epubThemeCss('light');
    expect(css).toContain('#14151A');
    expect(css).toContain('#2563EB');
    expect(css).toContain('background-color');
  });

  it('dark CSS uses the SchoolPoint dark ink on a dark canvas', () => {
    const css = epubThemeCss('dark');
    expect(css).toContain('#F8FAFC');
    expect(css).toContain('#161B22');
  });

  it('never touches images, SVG, math, tables or diagrams', () => {
    for (const css of [epubThemeCss('light'), epubThemeCss('dark')]) {
      expect(css).not.toMatch(/(^|[{;}])\s*div\b/);
      expect(css).not.toContain('span');
      expect(css).not.toContain('svg');
      expect(css).not.toContain('img');
      expect(css).not.toContain('table');
      expect(css).not.toContain('invert(');
      expect(css).not.toContain('!important');
    }
  });
});

describe('epubTheme — engine application', () => {
  it('registers both serialized themes (replaceable, no insertRule append)', () => {
    const rendition = makeRendition([]);
    expect(registerEpubThemes(rendition as never)).toBe(true);
    expect(rendition.themes.registerCss).toHaveBeenCalledTimes(2);
    expect(rendition.themes.registerCss).toHaveBeenCalledWith('sp-light', expect.stringContaining('#14151A'));
    expect(rendition.themes.registerCss).toHaveBeenCalledWith('sp-dark', expect.stringContaining('#F8FAFC'));
  });

  it('applyEpubAppTheme drops the stale sibling nodes and selects the current theme', () => {
    const content = makeContent(['epubjs-inserted-css-sp-light']);
    const rendition = makeRendition([content]);

    expect(applyEpubAppTheme(rendition as never, 'dark')).toBe(true);
    expect(content.removedNodeIds).toContain('epubjs-inserted-css-sp-light');
    expect(content.removedClasses).toContain('sp-light');
    expect(rendition.themes.select).toHaveBeenCalledWith('sp-dark');
    // The zoom channel is never touched by theming.
    expect(rendition.themes.fontSize).not.toHaveBeenCalled();
  });

  it('clearEpubAppTheme removes our nodes/classes and resets the engine to default', () => {
    const content = makeContent(['epubjs-inserted-css-sp-dark']);
    const rendition = makeRendition([content]);

    expect(clearEpubAppTheme(rendition as never)).toBe(true);
    expect(content.removedNodeIds).toContain('epubjs-inserted-css-sp-dark');
    expect(content.removedClasses).toEqual(expect.arrayContaining(['sp-light', 'sp-dark']));
    expect(rendition.themes.select).toHaveBeenCalledWith('default');
    expect(rendition.themes.fontSize).not.toHaveBeenCalled();
  });

  it('a destroyed engine degrades to false instead of throwing', () => {
    // A destroyed rendition fails on BOTH channels: `getContents()` (used by
    // removeThemeNodes) and the themes API — real `select()` reaches live
    // contents via `getContents()` (see the engine contract in epubTheme.ts),
    // so a faithful broken engine makes `registerCss`/`select` throw too.
    // The helpers must swallow all of it and report false, never throw.
    const broken = {
      getContents: () => {
        throw new Error('destroyed');
      },
      themes: {
        registerCss: () => {
          throw new Error('destroyed');
        },
        select: () => {
          throw new Error('destroyed');
        },
        fontSize: vi.fn(),
      },
    };
    expect(registerEpubThemes(broken as never)).toBe(false);
    expect(applyEpubAppTheme(broken as never, 'light')).toBe(false);
    expect(clearEpubAppTheme(broken as never)).toBe(false);
  });
});

/** Minimal fake chapter document: style nodes addressable by id. */
class FakeStyleNode {
  id = '';
  textContent: string | null = null;
  removed = false;
  remove(): void {
    this.removed = true;
  }
}

class FakeHead {
  children: FakeStyleNode[] = [];
  doc: FakeChapterDoc;
  constructor(doc: FakeChapterDoc) {
    this.doc = doc;
  }
  appendChild(node: FakeStyleNode): FakeStyleNode {
    this.children.push(node);
    this.doc.nodes.set(node.id, node);
    return node;
  }
}

class FakeChapterDoc {
  readonly nodes = new Map<string, FakeStyleNode>();
  readonly head = new FakeHead(this);
  getElementById(id: string): FakeStyleNode | null {
    const node = this.nodes.get(id);
    return node != null && !node.removed ? node : null;
  }
  createElement(): FakeStyleNode {
    return new FakeStyleNode();
  }
  getElementsByTagName(): FakeHead[] {
    return [this.head];
  }
}

function makeChapterContent() {
  const doc = new FakeChapterDoc();
  // An author node the theme must never touch.
  const author = new FakeStyleNode();
  author.id = 'author-styles';
  doc.nodes.set(author.id, author);
  const addedClasses: string[] = [];
  const removedClasses: string[] = [];
  return {
    doc,
    author,
    addedClasses,
    removedClasses,
    content: {
      addClass: (name: string) => {
        addedClasses.push(name);
      },
      removeClass: (name: string) => {
        removedClasses.push(name);
      },
      document: doc as unknown as Document,
    },
  };
}

describe('epubTheme — per-content ensuring (chapter loads)', () => {
  it('themes a bare chapter document with the matching reader CSS', () => {
    const { content, doc, addedClasses } = makeChapterContent();
    expect(ensureEpubThemeForContent(content, 'app', 'dark')).toBe(true);
    const node = doc.getElementById('epubjs-inserted-css-sp-dark');
    expect(node?.textContent).toContain('#161B22');
    expect(node?.textContent).toContain('#F8FAFC');
    expect(doc.getElementById('epubjs-inserted-css-sp-light')).toBeNull();
    expect(addedClasses).toContain('sp-dark');
  });

  it('re-ensuring never duplicates the style node', () => {
    const { content, doc } = makeChapterContent();
    ensureEpubThemeForContent(content, 'app', 'dark');
    ensureEpubThemeForContent(content, 'app', 'dark');
    expect(doc.head.children.length).toBe(1);
    expect(doc.getElementById('epubjs-inserted-css-sp-dark')?.textContent).toContain('#161B22');
  });

  it('switching app themes replaces the node instead of accumulating', () => {
    const { content, doc, removedClasses } = makeChapterContent();
    ensureEpubThemeForContent(content, 'app', 'dark');
    ensureEpubThemeForContent(content, 'app', 'light');
    expect(doc.getElementById('epubjs-inserted-css-sp-dark')).toBeNull();
    expect(doc.getElementById('epubjs-inserted-css-sp-light')?.textContent).toContain('#14151A');
    expect(doc.head.children.filter((node) => !node.removed).length).toBe(1);
    expect(removedClasses).toContain('sp-dark');
  });

  it('original removes only our nodes/classes and keeps author styles', () => {
    const { content, doc, author, removedClasses } = makeChapterContent();
    ensureEpubThemeForContent(content, 'app', 'dark');
    expect(ensureEpubThemeForContent(content, 'original', 'dark')).toBe(true);
    expect(doc.getElementById('epubjs-inserted-css-sp-dark')).toBeNull();
    expect(doc.getElementById('epubjs-inserted-css-sp-light')).toBeNull();
    expect(removedClasses).toEqual(expect.arrayContaining(['sp-light', 'sp-dark']));
    expect(doc.getElementById('author-styles')).toBe(author);
  });

  it('original then app repeatedly converges without leftovers', () => {
    const { content, doc } = makeChapterContent();
    for (let i = 0; i < 3; i += 1) {
      ensureEpubThemeForContent(content, 'original', 'dark');
      ensureEpubThemeForContent(content, 'app', 'dark');
    }
    expect(doc.head.children.filter((node) => !node.removed).length).toBe(1);
    expect(doc.getElementById('epubjs-inserted-css-sp-dark')?.textContent).toContain('#161B22');
  });

  it('a documentless content degrades safely', () => {
    expect(ensureEpubThemeForContent(null, 'app', 'dark')).toBe(false);
    expect(ensureEpubThemeForContent({}, 'app', 'dark')).toBe(false);
    expect(() => ensureEpubThemeForContent({}, 'app', 'dark')).not.toThrow();
    // Original with no document: nothing to remove, still safe.
    expect(ensureEpubThemeForContent({}, 'original', 'dark')).toBe(true);
  });
});
