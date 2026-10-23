import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';

import ePub from 'epubjs';
import { LessonEpubHost } from './LessonEpubHost';
import { downloadAssetBufferShared } from '../../hooks/useLessonAsset';
import { usePdfPanelStore } from '../../model/pdfPanelStore';
import type { EpubBlock } from '../../model/types';

/**
 * PREPARED, NOT RUN (verification scope forbids test execution):
 * `npx vitest run src/features/lesson-editor/blocks/epub/LessonEpubHost.theme.test.tsx`.
 *
 * Reader theme wiring on the live mocked runtime:
 *  - default mode is `app` and the opening book is themed without a reload;
 *  - the 2x2 matrix (app/original x light/dark) selects the right engine
 *    theme or resets to the author styles;
 *  - app light<->dark and app<->original never rebuild Book/Rendition,
 *    never reset the zoom, and re-display the captured CFI;
 *  - rapid switches and unmount stay safe (no чужой generation, teardown
 *    destroys the runtime).
 *
 * jsdom has no layout — real iframe CSS painting is NOT asserted here
 * (node removal/class toggling is unit-covered in `epubTheme.test.ts`);
 * the manual DevTools protocol lives in
 * `docs/ai/epub-manual-verification.md`.
 */

const themeState = vi.hoisted(() => ({ mode: 'light' as 'light' | 'dark' }));

vi.mock('epubjs', () => ({ default: vi.fn() }));

vi.mock('../../../../app/providers/ThemeProvider', () => ({
  useThemeMode: () => ({
    mode: themeState.mode,
    preference: themeState.mode,
    setPreference: () => undefined,
  }),
}));

vi.mock('../../hooks/useLessonAsset', () => ({
  downloadAssetBufferShared: vi.fn(),
}));

interface FakeRendition {
  settings: Record<string, unknown>;
  display: ReturnType<typeof vi.fn>;
  on: ReturnType<typeof vi.fn>;
  off: ReturnType<typeof vi.fn>;
  resize: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
  spread: ReturnType<typeof vi.fn>;
  clear: ReturnType<typeof vi.fn>;
  next: ReturnType<typeof vi.fn>;
  prev: ReturnType<typeof vi.fn>;
  getContents: ReturnType<typeof vi.fn>;
  hooks: { content: { register: ReturnType<typeof vi.fn> } };
  themes: {
    fontSize: ReturnType<typeof vi.fn>;
    registerCss: ReturnType<typeof vi.fn>;
    select: ReturnType<typeof vi.fn>;
  };
  currentLocation: ReturnType<typeof vi.fn>;
}

interface FakeBook {
  opened: Promise<void>;
  loaded: { navigation: Promise<{ toc: never[] }>; metadata: Promise<{ layout: string }> };
  renderTo: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
}

const CFI_NOW = 'epubcfi(/6/4!/4/2/1:0)';

function makeRendition(): FakeRendition {
  return {
    settings: { width: 600, height: 800, allowScriptedContent: false, spread: 'none' },
    display: vi.fn(async () => undefined),
    on: vi.fn(),
    off: vi.fn(),
    resize: vi.fn(),
    destroy: vi.fn(),
    spread: vi.fn(),
    clear: vi.fn(),
    next: vi.fn(async () => undefined),
    prev: vi.fn(async () => undefined),
    getContents: vi.fn(() => []),
    hooks: { content: { register: vi.fn() } },
    themes: { fontSize: vi.fn(), registerCss: vi.fn(), select: vi.fn() },
    currentLocation: vi.fn(() => ({ start: { cfi: CFI_NOW, href: 'ch2.xhtml' } })),
  };
}

function makeBook(rendition: FakeRendition): FakeBook {
  return {
    opened: Promise.resolve(),
    loaded: { navigation: Promise.resolve({ toc: [] }), metadata: Promise.resolve({ layout: 'reflowable' }) },
    renderTo: vi.fn(() => rendition),
    destroy: vi.fn(),
  };
}

const BLOCK_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const ASSET_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

function committedBlock(): EpubBlock {
  return {
    id: BLOCK_ID,
    type: 'EPUB',
    version: 1 as const,
    position: { x: 0, y: 0 },
    data: { assetId: ASSET_ID, title: 'book.epub' },
  };
}

beforeEach(() => {
  cleanup();
  localStorage.clear();
  themeState.mode = 'light';
  usePdfPanelStore.setState({ epubThemeMode: 'app' });
  usePdfPanelStore.getState().close();
  vi.mocked(ePub).mockReset();
  vi.mocked(downloadAssetBufferShared).mockReset();
  vi.mocked(downloadAssetBufferShared).mockResolvedValue(new ArrayBuffer(8));
});

async function renderReady(): Promise<{ rendition: FakeRendition; book: FakeBook; rerender: () => void }> {
  const rendition = makeRendition();
  const book = makeBook(rendition);
  vi.mocked(ePub).mockReturnValue(book as unknown as ReturnType<typeof ePub>);
  let rerenderHost!: (ui: ReactElement) => void;
  await act(async () => {
    const utils = render(<LessonEpubHost block={committedBlock()} />);
    rerenderHost = utils.rerender;
  });
  return {
    rendition,
    book,
    rerender: () => {
      act(() => {
        rerenderHost(<LessonEpubHost block={committedBlock()} />);
      });
    },
  };
}

function openThemeMenu(): void {
  fireEvent.click(screen.getByTestId('lesson-epub-theme-button'));
}

describe('LessonEpubHost — reader theme', () => {
  it('defaults to app and themes the opening book without a reload', async () => {
    const { rendition, book } = await renderReady();

    expect(usePdfPanelStore.getState().epubThemeMode).toBe('app');
    expect(rendition.themes.registerCss).toHaveBeenCalledTimes(2);
    // The open flow applies once with the latest values; the ready effect
    // sees the pair already applied and pays no redundant re-display.
    expect(rendition.themes.select).toHaveBeenCalledWith('sp-light');
    expect(book.renderTo).toHaveBeenCalledTimes(1);
    expect(rendition.display).toHaveBeenCalledTimes(1);
  });

  it('follows the app theme light -> dark on the live rendition', async () => {
    const { rendition, book, rerender } = await renderReady();
    const displaysBefore = rendition.display.mock.calls.length;

    themeState.mode = 'dark';
    rerender();

    expect(rendition.themes.select).toHaveBeenLastCalledWith('sp-dark');
    expect(book.renderTo).toHaveBeenCalledTimes(1);
    expect(rendition.destroy).not.toHaveBeenCalled();
    // Reflow-safe: the captured CFI is re-displayed, zoom untouched.
    expect(rendition.display).toHaveBeenCalledTimes(displaysBefore + 1);
    expect(rendition.display).toHaveBeenLastCalledWith(CFI_NOW);
    expect(rendition.themes.fontSize).not.toHaveBeenCalled();
  });

  it('original restores author styles and app re-applies without rebuild', async () => {
    const { rendition, book } = await renderReady();

    openThemeMenu();
    fireEvent.click(screen.getByTestId('lesson-epub-theme-original'));
    expect(usePdfPanelStore.getState().epubThemeMode).toBe('original');
    expect(rendition.themes.select).toHaveBeenLastCalledWith('default');

    openThemeMenu();
    fireEvent.click(screen.getByTestId('lesson-epub-theme-app'));
    expect(usePdfPanelStore.getState().epubThemeMode).toBe('app');
    expect(rendition.themes.select).toHaveBeenLastCalledWith('sp-light');

    expect(book.renderTo).toHaveBeenCalledTimes(1);
    expect(rendition.destroy).not.toHaveBeenCalled();
    expect(book.destroy).not.toHaveBeenCalled();
  });

  it('original ignores the app theme (matrix: original x dark)', async () => {
    const { rendition, rerender } = await renderReady();

    openThemeMenu();
    fireEvent.click(screen.getByTestId('lesson-epub-theme-original'));
    rendition.themes.select.mockClear();

    themeState.mode = 'dark';
    rerender();

    // Still author styles: the reset runs again, no app theme selected.
    expect(rendition.themes.select).toHaveBeenLastCalledWith('default');
    expect(rendition.themes.select).not.toHaveBeenCalledWith('sp-dark');
  });

  it('rapid app -> original -> app keeps one runtime and the CFI', async () => {
    const { rendition, book } = await renderReady();
    const displaysBefore = rendition.display.mock.calls.length;

    openThemeMenu();
    fireEvent.click(screen.getByTestId('lesson-epub-theme-original'));
    openThemeMenu();
    fireEvent.click(screen.getByTestId('lesson-epub-theme-app'));

    const names = rendition.themes.select.mock.calls.map((call) => call[0]);
    expect(names).toContain('default');
    expect(names[names.length - 1]).toBe('sp-light');
    expect(book.renderTo).toHaveBeenCalledTimes(1);
    expect(rendition.destroy).not.toHaveBeenCalled();
    expect(rendition.display).toHaveBeenLastCalledWith(CFI_NOW);
    expect(rendition.display.mock.calls.length).toBeGreaterThan(displaysBefore);
  });

  it('theme switches never reset the reader zoom', async () => {
    const { rendition } = await renderReady();

    fireEvent.click(screen.getByTestId('lesson-epub-zoom-in'));
    expect(rendition.themes.fontSize).toHaveBeenCalledTimes(1);

    openThemeMenu();
    fireEvent.click(screen.getByTestId('lesson-epub-theme-original'));
    openThemeMenu();
    fireEvent.click(screen.getByTestId('lesson-epub-theme-app'));

    expect(rendition.themes.fontSize).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('lesson-epub-zoom-label')).toHaveTextContent('110%');
  });

  it('unmount during theming destroys the runtime exactly once', async () => {
    const { rendition, book } = await renderReady();

    openThemeMenu();
    fireEvent.click(screen.getByTestId('lesson-epub-theme-original'));

    await act(async () => {
      cleanup();
    });

    expect(rendition.destroy).toHaveBeenCalledTimes(1);
    expect(book.destroy).toHaveBeenCalledTimes(1);
  });

  it('installs one per-chapter theme hook that themes newly loaded documents', async () => {
    themeState.mode = 'dark';
    const { rendition } = await renderReady();

    expect(rendition.hooks.content.register).toHaveBeenCalledTimes(1);
    const handler = rendition.hooks.content.register.mock.calls[0]?.[0] as (
      content: unknown,
    ) => void;
    expect(typeof handler).toBe('function');

    // A chapter document loading AFTER the initial select converges
    // through the real per-content path (this is what the engine's own
    // hook skips for serialized themes).
    const nodes = new Map<string, { id: string; textContent: string | null; remove: () => void }>();
    const fakeDoc = {
      head: {
        appendChild: (node: { id: string; textContent: string | null; remove: () => void }) => {
          nodes.set(node.id, node);
          return node;
        },
      },
      getElementById: (id: string) => nodes.get(id) ?? null,
      createElement: () => {
        const node: { id: string; textContent: string | null; remove: () => void } = {
          id: '',
          textContent: null,
          remove: () => {
            nodes.delete(node.id);
          },
        };
        return node;
      },
      getElementsByTagName: () => [],
    };
    const removedClasses: string[] = [];
    const addedClasses: string[] = [];
    const newContent = {
      addClass: (name: string) => {
        addedClasses.push(name);
      },
      removeClass: (name: string) => {
        removedClasses.push(name);
      },
      document: fakeDoc,
    };

    handler(newContent);
    expect(nodes.get('epubjs-inserted-css-sp-dark')?.textContent).toContain('#161B22');
    expect(addedClasses).toContain('sp-dark');

    // The SAME handler enforces `original` on later chapters: only our
    // nodes go away, the chapter keeps working.
    openThemeMenu();
    fireEvent.click(screen.getByTestId('lesson-epub-theme-original'));
    handler(newContent);
    expect(nodes.has('epubjs-inserted-css-sp-dark')).toBe(false);
    expect(removedClasses).toEqual(expect.arrayContaining(['sp-light', 'sp-dark']));
  });
});
