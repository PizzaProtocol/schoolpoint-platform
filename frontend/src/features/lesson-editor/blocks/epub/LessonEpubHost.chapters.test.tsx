import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitForElementToBeRemoved, within } from '@testing-library/react';

import ePub from 'epubjs';
import { LessonEpubHost } from './LessonEpubHost';
import { downloadAssetBufferShared } from '../../hooks/useLessonAsset';
import { usePdfPanelStore } from '../../model/pdfPanelStore';
import type { EpubBlock } from '../../model/types';

/**
 * PREPARED, NOT RUN (verification scope forbids test execution):
 * `npx vitest run src/features/lesson-editor/blocks/epub/LessonEpubHost.chapters.test.tsx`.
 *
 * Chapter navigation on the live mocked runtime (nested TOC included):
 *  - TOC popover opens, lists hierarchy, jumps by spine-resolved href;
 *  - current title derives from the relocated position (never the click);
 *  - prev/next step sequentially with boundary disabling;
 *  - broken entries and missing TOC degrade without breaking the reader;
 *  - chapter jumps commit progress through the existing CFI path.
 *
 * jsdom has no layout — CSS columns are NOT asserted (engine divisor math
 * is source-audited); runtime position/isolation is asserted through the
 * mocked Rendition contract.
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
  loaded: {
    navigation: Promise<{ toc: Array<{ id: string; href: string; label: string; subitems?: never[] }> }>;
    metadata: Promise<{ layout: string }>;
    // Runtime resolves with the Spine COLLECTION ({ items: [...] }), not a
    // plain array (despite the shipped .d.ts) — both shapes supported.
    spine: Promise<unknown>;
  };
  renderTo: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
}

const BLOCK_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const ASSET_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const CFI_CH2 = 'epubcfi(/6/4!/4/2/1:0)';

const NESTED_TOC = [
  { id: '1', href: 'ch1.xhtml', label: 'Глава 1' },
  {
    id: '2',
    href: 'ch2.xhtml',
    label: 'Глава 2',
    subitems: [{ id: '2.1', href: 'ch2.xhtml#s1', label: 'Раздел 2.1' }],
  },
  { id: '3', href: 'missing.xhtml', label: 'Битая глава' },
] as unknown as Array<{ id: string; href: string; label: string; subitems?: never[] }>;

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
    currentLocation: vi.fn(() => ({ start: { cfi: 'epubcfi(/6/2)', href: 'OEBPS/ch1.xhtml' } })),
  };
}

function makeBook(
  rendition: FakeRendition,
  toc: Array<{ id: string; href: string; label: string; subitems?: never[] }> = [],
): FakeBook {
  return {
    opened: Promise.resolve(),
    loaded: {
      navigation: Promise.resolve({ toc }),
      metadata: Promise.resolve({ layout: 'reflowable' }),
      spine: Promise.resolve([{ href: 'OEBPS/ch1.xhtml' }, { href: 'OEBPS/ch2.xhtml' }]),
    },
    renderTo: vi.fn(() => rendition),
    destroy: vi.fn(),
    rendition,
  } as unknown as FakeBook;
}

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

async function renderReady(
  toc: Array<{ id: string; href: string; label: string; subitems?: never[] }> = NESTED_TOC,
): Promise<FakeRendition> {
  const rendition = makeRendition();
  vi.mocked(ePub).mockReturnValue(makeBook(rendition, toc) as unknown as ReturnType<typeof ePub>);
  await act(async () => {
    render(<LessonEpubHost block={committedBlock()} />);
  });
  return rendition;
}

type RelocatedListener = (location: {
  start?: { cfi?: string; href?: string; percentage?: number };
  atStart?: boolean;
  atEnd?: boolean;
}) => void;

function relocatedListenerOf(rendition: FakeRendition): RelocatedListener {
  const call = rendition.on.mock.calls.find(([event]) => event === 'relocated');
  if (call == null) throw new Error('relocated listener not registered');
  return call[1] as RelocatedListener;
}

async function emitRelocated(rendition: FakeRendition, href: string, cfi?: string): Promise<void> {
  await act(async () => {
    relocatedListenerOf(rendition)({
      start: { cfi, href, percentage: 0.5 },
      atStart: false,
      atEnd: false,
    });
  });
}

describe('LessonEpubHost — chapter navigation', () => {
  it('opens the TOC popover with hierarchy and jumps by spine-resolved href', async () => {
    const rendition = await renderReady();

    fireEvent.click(screen.getByTestId('lesson-epub-toc-button'));
    const popover = await screen.findByTestId('lesson-epub-toc-popover');
    const items = within(popover).getAllByRole('button');
    // 3 top-level + 1 nested (flat order preserved).
    expect(items).toHaveLength(4);
    expect(items[1]).toHaveTextContent('Глава 2');

    fireEvent.click(within(popover).getByText('Глава 2'));
    // Nav-relative href resolved against the spine (not passed raw).
    expect(rendition.display).toHaveBeenLastCalledWith('OEBPS/ch2.xhtml');
    // Popover closes on selection (MUI unmounts after the exit transition).
    await waitForElementToBeRemoved(() => screen.queryByTestId('lesson-epub-toc-popover'));
  });

  it('derives the current title from the reading position (never the click)', async () => {
    const rendition = await renderReady();
    // Neutral before the first relocated (never a stale title).
    expect(screen.getByTestId('lesson-epub-chapter-title')).toHaveTextContent('');

    await emitRelocated(rendition, 'OEBPS/ch2.xhtml');
    expect(screen.getByTestId('lesson-epub-chapter-title')).toHaveTextContent('Глава 2');
  });

  it('steps to prev/next chapter sequentially with boundary disabling', async () => {
    const rendition = await renderReady();
    const prev = screen.getByTestId('lesson-epub-prev-chapter');
    const next = screen.getByTestId('lesson-epub-next-chapter');

    // Unknown position (no relocated yet): neutral, both disabled.
    expect(prev).toBeDisabled();
    expect(next).toBeDisabled();

    await emitRelocated(rendition, 'OEBPS/ch1.xhtml');
    expect(screen.getByTestId('lesson-epub-chapter-title')).toHaveTextContent('Глава 1');
    expect(prev).toBeDisabled();
    expect(next).not.toBeDisabled();

    fireEvent.click(next);
    expect(rendition.display).toHaveBeenLastCalledWith('OEBPS/ch2.xhtml');

    await emitRelocated(rendition, 'OEBPS/ch2.xhtml');
    // Flat order is ch1 (0), ch2 (1), ch2#s1 (2), broken (3, target null):
    // from ch2 the next usable chapter is the nested anchor; the broken
    // entry is skipped by chapterNeighborIndex, never displayed.
    expect(prev).not.toBeDisabled();
    expect(next).not.toBeDisabled();
    fireEvent.click(next);
    expect(rendition.display).toHaveBeenLastCalledWith('OEBPS/ch2.xhtml#s1');

    // Prev from ch2 steps back to the previous usable chapter (ch1).
    fireEvent.click(prev);
    expect(rendition.display).toHaveBeenLastCalledWith('OEBPS/ch1.xhtml');

    await emitRelocated(rendition, 'OEBPS/ch1.xhtml');
    expect(prev).toBeDisabled();
    expect(next).not.toBeDisabled();
  });

  it('reports a broken entry without moving the reader', async () => {
    const rendition = await renderReady();
    const displaysBefore = rendition.display.mock.calls.length;

    fireEvent.click(screen.getByTestId('lesson-epub-toc-button'));
    const popover = await screen.findByTestId('lesson-epub-toc-popover');
    fireEvent.click(within(popover).getByText('Битая глава'));

    expect(rendition.display).toHaveBeenCalledTimes(displaysBefore);
    expect(await screen.findByText(/не найдена в книге/i)).toBeInTheDocument();
  });

  it('falls back to spine chapters when the book has no TOC at all', async () => {
    // Empty nav TOC + several physical spine sections: chapters come from
    // the spine (same fallback as the degenerate «Начать» case).
    const rendition = await renderReady([]);

    fireEvent.click(screen.getByTestId('lesson-epub-toc-button'));
    const popover = await screen.findByTestId('lesson-epub-toc-popover');
    const items = within(popover).getAllByRole('button');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Глава 1');

    fireEvent.click(within(popover).getByText('Глава 1'));
    expect(rendition.display).toHaveBeenLastCalledWith('OEBPS/ch1.xhtml');
  });

  it('degrades without chapters only when the spine has none either: popover disabled, page turning intact', async () => {
    const rendition = makeRendition();
    const book = makeBook(rendition, []);
    (book.loaded as { spine: unknown }).spine = Promise.resolve({ items: [] });
    vi.mocked(ePub).mockReturnValue(book as unknown as ReturnType<typeof ePub>);
    await act(async () => {
      render(<LessonEpubHost block={committedBlock()} />);
    });

    expect(screen.getByTestId('lesson-epub-toc-button')).toBeDisabled();
    expect(screen.getByTestId('lesson-epub-prev-chapter')).toBeDisabled();
    expect(screen.getByTestId('lesson-epub-next-chapter')).toBeDisabled();
    expect(screen.getByText('В этой книге нет оглавления')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('lesson-epub-next-page'));
    expect(rendition.next).toHaveBeenCalledTimes(1);
  });

  it('chapter jumps commit progress through the existing CFI path', async () => {
    const rendition = await renderReady();
    usePdfPanelStore.getState().open(BLOCK_ID, 'EPUB');

    fireEvent.click(screen.getByTestId('lesson-epub-toc-button'));
    const popover = await screen.findByTestId('lesson-epub-toc-popover');
    fireEvent.click(within(popover).getByText('Глава 2'));

    await emitRelocated(rendition, 'OEBPS/ch2.xhtml', CFI_CH2);
    expect(usePdfPanelStore.getState().epubLocation).toBe(CFI_CH2);
    expect(screen.getByTestId('lesson-epub-chapter-title')).toHaveTextContent('Глава 2');
  });

    it('reads spine hrefs from the runtime Spine collection ({ items })', async () => {
    // Regression: `loaded.spine` resolves with the Spine instance, not an
    // array — reading it as an array resolved zero chapters (every entry
    // "unavailable", dead prev/next, empty title).
    const rendition = makeRendition();
    const book = makeBook(rendition, NESTED_TOC);
    (book.loaded as { spine: unknown }).spine = Promise.resolve({
      items: [{ href: 'OEBPS/ch1.xhtml' }, { href: 'OEBPS/ch2.xhtml' }],
    });
    vi.mocked(ePub).mockReturnValue(book as unknown as ReturnType<typeof ePub>);
    await act(async () => {
      render(<LessonEpubHost block={committedBlock()} />);
    });

    fireEvent.click(screen.getByTestId('lesson-epub-toc-button'));
    const popover = await screen.findByTestId('lesson-epub-toc-popover');
    const buttons = within(popover).getAllByRole('button');
    // NESTED_TOC flattens to 4 rows; only the broken one stays disabled.
    expect(buttons).toHaveLength(4);
    expect(buttons[0]).toBeEnabled();
    expect(buttons[1]).toBeEnabled();
    expect(buttons[2]).toBeEnabled();
    expect(buttons[3]).toHaveTextContent('Битая глава');
    // TOC rows are ListItemButton → `<div role="button">` (no `disabled`
    // attribute possible); MUI expresses disabled via aria-disabled here.
    expect(buttons[3]).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(within(popover).getByText('Глава 1'));
    expect(rendition.display).toHaveBeenLastCalledWith('OEBPS/ch1.xhtml');

    await emitRelocated(rendition, 'OEBPS/ch1.xhtml');
    expect(screen.getByTestId('lesson-epub-chapter-title')).toHaveTextContent('Глава 1');
    expect(screen.getByTestId('lesson-epub-prev-chapter')).toBeDisabled();
    expect(screen.getByTestId('lesson-epub-next-chapter')).not.toBeDisabled();
  });

  it('falls back to spine chapters for a degenerate single-entry TOC («Начать»)', async () => {
    // Forrest Gump scenario: the nav TOC holds one «Начать» wrapper while
    // the spine physically holds the chapters — the reader must still get
    // chapters, prev/next and the toolbar title.
    const rendition = makeRendition();
    const book = makeBook(rendition, [{ id: 'start', href: 'start.xhtml', label: 'Начать' }]);
    (book.loaded as { spine: unknown }).spine = Promise.resolve({
      items: [
        { href: 'OEBPS/ch1.xhtml', linear: true },
        { href: 'OEBPS/ch2.xhtml', linear: true },
        { href: 'OEBPS/ch3.xhtml', linear: true },
      ],
    });
    vi.mocked(ePub).mockReturnValue(book as unknown as ReturnType<typeof ePub>);
    await act(async () => {
      render(<LessonEpubHost block={committedBlock()} />);
    });

    fireEvent.click(screen.getByTestId('lesson-epub-toc-button'));
    const popover = await screen.findByTestId('lesson-epub-toc-popover');
    const buttons = within(popover).getAllByRole('button');
    expect(buttons).toHaveLength(3);
    expect(buttons[0]).toHaveTextContent('Глава 1');

    fireEvent.click(within(popover).getByText('Глава 2'));
    expect(rendition.display).toHaveBeenLastCalledWith('OEBPS/ch2.xhtml');

    await emitRelocated(rendition, 'OEBPS/ch2.xhtml');
    expect(screen.getByTestId('lesson-epub-chapter-title')).toHaveTextContent('Глава 2');
    expect(screen.getByTestId('lesson-epub-prev-chapter')).not.toBeDisabled();
    expect(screen.getByTestId('lesson-epub-next-chapter')).not.toBeDisabled();
  });
});
