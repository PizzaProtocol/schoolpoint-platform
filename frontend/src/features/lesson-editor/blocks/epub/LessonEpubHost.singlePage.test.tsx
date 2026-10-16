import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

import ePub from 'epubjs';
import { LessonEpubHost } from './LessonEpubHost';
import { downloadAssetBufferShared } from '../../hooks/useLessonAsset';
import { usePdfPanelStore } from '../../model/pdfPanelStore';
import type { EpubBlock } from '../../model/types';

/**
 * PREPARED, NOT RUN (verification scope forbids test execution):
 * `npx vitest run src/features/lesson-editor/blocks/epub/LessonEpubHost.singlePage.test.tsx`.
 *
 * Wiring proof that a helper-object test CANNOT give: with a mocked epub.js
 * runtime, this asserts against the LIVE Rendition instance the host
 * actually displays with —
 *  1. `renderTo` receives `spread: 'none'` (the helper is really passed,
 *     not just present in the codebase);
 *  2. an intact engine takes no extra calls (no redisplay churn);
 *  3. a post-start settings clobber (real `Rendition.start()` rewrites
 *     `settings.spread` from book metadata `rendition:spread both`) is
 *     detected on the live instance and enforced back through public API
 *     (`spread('none')` + `clear()` + one fresh display).
 *
 * The mock reproduces one verified engine rule (0.3.93,
 * `src/rendition.js` `start()`): book metadata `rendition:spread` (parsed in
 * `src/packaging.js`) overwrites construction options — `'both'` becomes
 * `settings.spread = true`. The real queue runs `start()` before the first
 * `_display`, so the divergence is observable after `await display()`; the
 * mock applies the same metadata-driven rule to reach the same observable
 * post-condition. It does NOT replicate the engine's internal task queue.
 * The clobber fires once (init phase — no re-init on recovery display),
 * and the `spread()` mock models the verified public-API effect (writes
 * `settings.spread`; layout/manager internals not modeled), so the test can
 * assert the end state, not just the calls.
 * Full CSS-column rendering is NOT asserted here (jsdom has no
 * layout) — the engine divisor math is verified by source audit; the manual
 * DevTools protocol lives in `docs/ai/epub-manual-verification.md`.
 */

vi.mock('epubjs', () => ({ default: vi.fn() }));

vi.mock('../../../../app/providers/ThemeProvider', () => ({
  useThemeMode: () => ({ mode: 'light', preference: 'light', setPreference: () => undefined }),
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
  themes: { fontSize: ReturnType<typeof vi.fn> };
  currentLocation: ReturnType<typeof vi.fn>;
}

interface FakeBook {
  opened: Promise<void>;
  loaded: { navigation: Promise<{ toc: never[] }>; metadata: Promise<{ layout: string }> };
  // Parsed OPF metadata channel (`rendition:spread` → `metadata.spread`,
  // cf. `src/packaging.js`): the only engine input the clobber test drives.
  package?: { metadata?: { spread?: string } };
  renderTo: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
  rendition: FakeRendition;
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
    themes: { fontSize: vi.fn() },
    currentLocation: vi.fn(() => ({ start: { cfi: CFI_NOW, href: 'ch2.xhtml' } })),
  };
}

function makeBook(rendition: FakeRendition, layout = 'reflowable'): FakeBook {
  const book: FakeBook = {
    opened: Promise.resolve(),
    loaded: { navigation: Promise.resolve({ toc: [] }), metadata: Promise.resolve({ layout }) },
    renderTo: vi.fn(() => rendition),
    destroy: vi.fn(),
    rendition,
  };
  return book;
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
  usePdfPanelStore.getState().close();
  vi.mocked(ePub).mockReset();
  vi.mocked(downloadAssetBufferShared).mockReset();
  vi.mocked(downloadAssetBufferShared).mockResolvedValue(new ArrayBuffer(8));
});

async function renderHost(): Promise<void> {
  await act(async () => {
    render(<LessonEpubHost block={committedBlock()} />);
  });
}

describe('LessonEpubHost — single-page wiring on the live rendition', () => {
  it('passes spread none to the rendition that displays the book', async () => {
    const rendition = makeRendition();
    const book = makeBook(rendition);
    vi.mocked(ePub).mockReturnValue(book as unknown as ReturnType<typeof ePub>);

    await renderHost();

    expect(book.renderTo).toHaveBeenCalledTimes(1);
    // The rendition under test is the one `renderTo` returned (single
    // runtime — the mock has no second instance to confuse it with).
    expect(book.renderTo).toHaveReturnedWith(rendition);
    const options = book.renderTo.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(options?.['spread']).toBe('none');
    expect(options?.['allowScriptedContent']).toBe(false);
    expect(options?.['width']).toBeGreaterThan(0);
    expect(options?.['height']).toBeGreaterThan(0);
    // The SAME instance is displayed with — no second rendition anywhere.
    expect(rendition.display).toHaveBeenCalled();
  });

  it('takes no extra calls when the engine keeps spread none (no churn)', async () => {
    const rendition = makeRendition();
    vi.mocked(ePub).mockReturnValue(makeBook(rendition) as unknown as ReturnType<typeof ePub>);

    await renderHost();

    expect(rendition.spread).not.toHaveBeenCalled();
    expect(rendition.clear).not.toHaveBeenCalled();
    // One restore display only (no author position, no saved progress).
    expect(rendition.display).toHaveBeenCalledTimes(1);
  });

  it('enforces single-page back when post-start settings diverge (metadata both)', async () => {
    const rendition = makeRendition();
    const book = makeBook(rendition);
    // Engine input, not engine simulation: metadata `rendition:spread both`
    // is what real `Rendition.start()` reads. The mock `display()` below
    // applies the verified `start()` rule (metadata wins over construction
    // options) instead of hardcoding an arbitrary mutation.
    book.package = { metadata: { spread: 'both' } };
    // Init-phase only: real `start()` (queued before the first `_display`)
    // applies metadata once — the recovery `display()` never
    // re-initializes the rendition, so a second clobber must not happen.
    let initClobberApplied = false;
    rendition.display.mockImplementation(async () => {
      if (!initClobberApplied && book.package?.metadata?.spread === 'both') {
        initClobberApplied = true;
        rendition.settings['spread'] = true;
      }
    });
    // Verified public-API effect (`src/rendition.js` `spread()` writes
    // `this.settings.spread` first; layout/manager internals not modeled).
    rendition.spread.mockImplementation((value: unknown) => {
      rendition.settings['spread'] = value;
    });
    vi.mocked(ePub).mockReturnValue(book as unknown as ReturnType<typeof ePub>);

    await renderHost();

    // Detected on the LIVE instance and enforced through public API…
    expect(rendition.spread).toHaveBeenCalledTimes(1);
    expect(rendition.spread).toHaveBeenCalledWith('none');
    expect(rendition.clear).toHaveBeenCalledTimes(1);
    // …then exactly one fresh display re-renders the position (no loop:
    // enforcement runs once per restore, never recursively).
    expect(rendition.display).toHaveBeenCalledTimes(2);
    // The fresh display re-renders the same restore target (book start
    // here — no saved/author position), not an arbitrary location.
    expect(rendition.display).toHaveBeenLastCalledWith(undefined);
    // End state: the public API call restored the setting, and the recovery
    // display did not re-clobber it (no re-init in production).
    expect(rendition.settings['spread']).toBe('none');
  });

  it('destroys book and rendition on unmount (no second viewer)', async () => {
    const rendition = makeRendition();
    const book = makeBook(rendition);
    vi.mocked(ePub).mockReturnValue(book as unknown as ReturnType<typeof ePub>);

    let unmount!: () => void;
    await act(async () => {
      ({ unmount } = render(<LessonEpubHost block={committedBlock()} />));
    });
    await act(async () => {
      unmount();
    });

    expect(rendition.destroy).toHaveBeenCalled();
    expect(book.destroy).toHaveBeenCalled();
  });
});

describe('LessonEpubHost — reader zoom (font scaling, live rendition)', () => {
  async function renderReady(): Promise<FakeRendition> {
    const rendition = makeRendition();
    vi.mocked(ePub).mockReturnValue(makeBook(rendition) as unknown as ReturnType<typeof ePub>);
    await renderHost();
    return rendition;
  }

  it('zooms in through themes.fontSize and restores the captured CFI', async () => {
    const rendition = await renderReady();
    const displaysBefore = rendition.display.mock.calls.length;

    fireEvent.click(screen.getByTestId('lesson-epub-zoom-in'));

    expect(rendition.themes.fontSize).toHaveBeenCalledTimes(1);
    expect(rendition.themes.fontSize).toHaveBeenCalledWith('110%');
    expect(screen.getByTestId('lesson-epub-zoom-label')).toHaveTextContent('110%');
    // Position restore: exactly one fresh display with the captured CFI…
    expect(rendition.display).toHaveBeenCalledTimes(displaysBefore + 1);
    expect(rendition.display).toHaveBeenLastCalledWith(CFI_NOW);
    // …and single-page untouched (no spread/clear on the zoom path).
    expect(rendition.spread).not.toHaveBeenCalled();
    expect(rendition.clear).not.toHaveBeenCalled();
  });

  it('sticks at 70–200% with disabled buttons on the bounds', async () => {
    const rendition = await renderReady();
    const zoomIn = screen.getByTestId('lesson-epub-zoom-in');
    const zoomOut = screen.getByTestId('lesson-epub-zoom-out');

    for (let i = 0; i < 12; i += 1) fireEvent.click(zoomIn);
    expect(screen.getByTestId('lesson-epub-zoom-label')).toHaveTextContent('200%');
    expect(zoomIn).toBeDisabled();
    expect(rendition.themes.fontSize).toHaveBeenLastCalledWith('200%');

    for (let i = 0; i < 15; i += 1) fireEvent.click(zoomOut);
    expect(screen.getByTestId('lesson-epub-zoom-label')).toHaveTextContent('70%');
    expect(zoomOut).toBeDisabled();
    expect(rendition.themes.fontSize).toHaveBeenLastCalledWith('70%');
  });

  it('resets to 100% through the label button', async () => {
    const rendition = await renderReady();
    fireEvent.click(screen.getByTestId('lesson-epub-zoom-in'));
    fireEvent.click(screen.getByTestId('lesson-epub-zoom-in'));
    expect(screen.getByTestId('lesson-epub-zoom-label')).toHaveTextContent('120%');

    fireEvent.click(screen.getByTestId('lesson-epub-zoom-label'));
    expect(screen.getByTestId('lesson-epub-zoom-label')).toHaveTextContent('100%');
    expect(rendition.themes.fontSize).toHaveBeenLastCalledWith('100%');
  });

  it('disables zoom for fixed-layout books with an explanation', async () => {
    const rendition = makeRendition();
    vi.mocked(ePub).mockReturnValue(
      makeBook(rendition, 'pre-paginated') as unknown as ReturnType<typeof ePub>,
    );
    await renderHost();

    expect(screen.getByTestId('lesson-epub-zoom-in')).toBeDisabled();
    expect(screen.getByTestId('lesson-epub-zoom-out')).toBeDisabled();
    expect(screen.getByTestId('lesson-epub-zoom-label')).toBeDisabled();
    expect(rendition.themes.fontSize).not.toHaveBeenCalled();
  });
});
