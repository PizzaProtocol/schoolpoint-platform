import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  Menu,
  MenuItem,
  Popover,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  ChevronLeft,
  ChevronRight,
  List as ListIcon,
  Palette,
  SkipNext,
  SkipPrevious,
  ZoomIn,
  ZoomOut,
} from '@mui/icons-material';
import ePub from 'epubjs';
import type { Book, Contents, Location, Rendition } from 'epubjs';
import { useThemeMode } from '../../../../app/providers/ThemeProvider';
import { downloadAssetBufferShared } from '../../hooks/useLessonAsset';
import { usePdfPanelStore } from '../../model/pdfPanelStore';
import { useStablePortalBox } from '../pdf/pdfPortalTransplant';
import type { EpubBlock } from '../../model/types';
import { flattenToc } from './epubLocation';
import {
  buildSpineFallbackToc,
  chapterNeighborIndex,
  classifySpineItem,
  coverLandmarkHrefs,
  isUsableLocation,
  resolveCurrentChapterIndex,
  resolveTocTargets,
  restoreCandidates,
  shouldUseSpineFallback,
} from './epubLocation';
import { extractSectionTitle } from './epubSectionTitle';
import type { ChapterStepDirection, ResolvedTocEntry } from './epubLocation';
import { epubRenditionOptions } from './epubRendition';
import {
  applyEpubAppTheme,
  clearEpubAppTheme,
  ensureEpubThemeForContent,
  registerEpubThemes,
  type EpubAppTheme,
} from './epubTheme';
import type { EpubThemeMode } from '../../model/pdfPanelStore';
import {
  EPUB_ZOOM_DEFAULT,
  EPUB_ZOOM_MAX,
  EPUB_ZOOM_MIN,
  clampZoom,
  stepZoom,
  zoomFontSize,
  zoomLabel,
} from './epubZoom';

/**
 * Lesson EPUB boundary — thin Lesson-specific shell over epub.js
 * (epubjs 0.3.93, BSD-2-Clause; ZIP I/O through its bundled jszip).
 *
 * The boundary owns ONLY Lesson concerns:
 * - asset download through the existing lesson-asset endpoint
 *   (`downloadAssetBufferShared`: content-addressed cache + single-flight,
 *   one network fetch per asset UUID, private ArrayBuffer copies);
 * - Book/Rendition lifecycle (open → renderTo → display → destroy) with a
 *   generation guard, so a slow book A can never render inside book B after
 *   a replace / lesson switch (LessonPdfHost precedent);
 * - restore priority: saved personal progress (lesson_editor_state) →
 *   author `initialEpubLocation` (block data) → book start, with a
 *   non-intrusive notice when the saved position no longer resolves;
 * - personal progress commits through the panel store (`setEpubLocation`,
 *   never `updateBlockData` — no revision bump, no document autosave);
 * - portal transplant into the unified document dock (same stable-box
 *   mechanism as LessonPdfHost: exactly one runtime per mounted host).
 *
 * Everything EPUB-specific (spine parsing, CFI navigation, TOC, pagination,
 * iframe rendering) is implemented by epub.js. This file contains no ZIP
 * parsing, no CFI math, no content sanitization of its own.
 *
 * EPUB is not PDF: no PdfViewer/PdfPage/pdfCoordinates/react-pdf/shared
 * `pdf-form` runtime is used here — a book has chapters, not fixed pages.
 *
 * Security model (untrusted book HTML/CSS):
 * - `allowScriptedContent: false` (explicit): epub.js sandboxes scripted
 *   content — book JavaScript never executes;
 * - bytes come from the authenticated lesson-asset download (ArrayBuffer),
 *   never from a URL the book controls — the viewer performs no network
 *   fetch of its own (no custom requestMethod, no credentials);
 * - server-side structure validation (EpubStructureValidator) already
 *   rejected path traversal / zip bombs at upload; the client never
 *   re-validates the archive (single parse by epub.js on open).
 *
 * Canvas concerns (position/size/drag/resize/selection, `nodrag` zones)
 * stay in `EpubNode`/`EpubBlockEditor`; the viewer container below carries
 * `nodrag nopan` so reading gestures never start a node drag.
 */

const RESIZE_DEBOUNCE_MS = 150;

export function LessonEpubHost({ block, readOnly }: { block: EpubBlock; readOnly?: boolean }): ReactNode {
  // Replace isolation: a new asset always mounts a fresh runtime (fresh
  // download, fresh Book), so book A can never render inside book B's
  // state. Navigation/chapter switches/resizes keep the key stable → no
  // remount, no reload.
  const assetId = block.data.assetId;
  return <LessonEpubHostInner key={`${block.id}:${assetId}`} block={block} readOnly={readOnly} />;
}

function LessonEpubHostInner({ block }: { block: EpubBlock; readOnly?: boolean }): ReactNode {
  const blockId = block.id;
  const assetId = block.data.assetId;
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorText, setErrorText] = useState<string | null>(null);
  // TOC resolved against the loaded spine (display-ready targets).
  const [toc, setToc] = useState<ResolvedTocEntry[]>([]);
  const [currentHref, setCurrentHref] = useState<string>('');
  // Controlled chapter-jump failure (broken TOC entry): position is kept,
  // reading continues. Cleared on the next successful navigation.
  const [navError, setNavError] = useState<string | null>(null);
  // TOC popover anchor (null = closed). The popover is an overlay — the
  // book iframe keeps its own scroll, never affected by the list scroll.
  const [tocAnchor, setTocAnchor] = useState<HTMLElement | null>(null);
  const [currentPercent, setCurrentPercent] = useState<number | null>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);
  // Set when the saved personal position failed and a fallback was used.
  const [restoreNotice, setRestoreNotice] = useState(false);
  // Reader zoom, percent (runtime-only viewer chrome — the PDF zoom
  // precedent: never the document, never the server). The keyed outer
  // component resets it per book (a new asset mounts a fresh runtime), so a
  // replacement never inherits the old zoom; close/reopen, chapter moves,
  // panel resizes and PDF↔EPUB switches keep it (the host stays mounted).
  const [zoom, setZoom] = useState(EPUB_ZOOM_DEFAULT);
  // Fixed-layout (pre-paginated) books have no reflowable text to scale:
  // font zoom is meaningless there, so the controls disable with an
  // explanation instead of silently doing nothing.
  const [isFixedLayout, setIsFixedLayout] = useState(false);
  // Reader theme menu anchor (null = closed). Overlay only — the book
  // iframe is never affected by the menu scroll.
  const [themeAnchor, setThemeAnchor] = useState<HTMLElement | null>(null);

  // Reader theme preference: `app` follows the SchoolPoint app theme,
  // `original` restores the author's book styles. Persisted per lesson
  // (the toolbarHidden precedent — display chrome, never the document).
  const themeMode = usePdfPanelStore((state) => state.epubThemeMode);
  const { mode: appMode } = useThemeMode();
  // Live mirror for the async open flow below (a load finishing
  // mid-switch must apply the LATEST app theme, not the captured one).
  // Ref writes belong in effects, never in render (react-hooks/refs) —
  // every reader runs post-commit (open effect, content hook), so the
  // effect-synced value is exactly what render-time assignment provided.
  const appModeRef = useRef<EpubAppTheme>(appMode);
  useEffect(() => {
    appModeRef.current = appMode;
  }, [appMode]);

  const bookRef = useRef<Book | null>(null);
  const renditionRef = useRef<Rendition | null>(null);
  const viewerWrapRef = useRef<HTMLDivElement | null>(null);
  const genRef = useRef(0);
  // Last (mode, app theme) pair already applied to the LIVE rendition.
  // The open flow applies once with the latest values (no redisplay — the
  // book is not painted yet); the reactive effect below skips while the
  // pair is unchanged, so opening never pays a redundant re-display.
  const appliedThemeRef = useRef<{ mode: EpubThemeMode; app: EpubAppTheme } | null>(null);
  // True once the open document's start position was restored for the
  // current (book, open-session): later store echoes (our own commits, slow
  // server snapshots) must never yank the reader.
  const restoredForSessionRef = useRef(false);
  const resizeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Unified panel: this host's viewer is visible only while THIS epub block
  // is the active document (expanded + not collapsed).
  const isOpenDoc = usePdfPanelStore(
    (state) => state.expandedBlockId === blockId && state.expandedBlockKind === 'EPUB' && !state.isCollapsed,
  );
  const isOpenDocRef = useRef(isOpenDoc);
  // Same contract: async readers (`relocated` listener, restore flow) must
  // see the committed panel state, never a stale closure. This effect is
  // declared before those effects, so it syncs first on every commit.
  useEffect(() => {
    isOpenDocRef.current = isOpenDoc;
  }, [isOpenDoc]);

  // Current chapter DERIVED from the live reading position (never from
  // the last clicked item): every relocated/restore updates `currentHref`,
  // and the title follows — including chapter-boundary crossings while
  // paging and post-Reload restores. `null` = unknown → neutral state, the
  // caller must not render a stale title. Memoized: no TOC rescan per
  // render, no feedback loop into progress commits.
  const chapterIndex = useMemo(
    () => resolveCurrentChapterIndex(toc, currentHref),
    [toc, currentHref],
  );
  const chapterTitle =
    chapterIndex != null ? toc[chapterIndex]?.label.trim() || 'Без названия' : '';
  const prevChapterIndex = useMemo(
    () => chapterNeighborIndex(toc, chapterIndex, 'prev'),
    [toc, chapterIndex],
  );
  const nextChapterIndex = useMemo(
    () => chapterNeighborIndex(toc, chapterIndex, 'next'),
    [toc, chapterIndex],
  );

  const applyLocation = useCallback((location: Location | null | undefined): void => {
    if (!isOpenDocRef.current) return;
    const cfi = location?.start?.cfi;
    if (!isUsableLocation(cfi)) return;
    usePdfPanelStore.getState().setEpubLocation(cfi);
  }, []);

  const displayTarget = useCallback(
    async (rendition: Rendition, target: string | undefined, gen: number): Promise<boolean> => {
      try {
        await rendition.display(target);
        return gen === genRef.current;
      } catch {
        return false;
      }
    },
    [],
  );

  // Restore priority (spec §2.7): saved personal progress → author's
  // initialEpubLocation → book start. A stale CFI (replaced asset,
  // republished book) falls through to the next candidate and raises the
  // non-intrusive notice instead of failing the open.
  const restorePosition = useCallback(
    async (rendition: Rendition, gen: number): Promise<void> => {
      const saved = usePdfPanelStore.getState().epubLocation;
      const candidates = restoreCandidates(saved, isOpenDocRef.current, block.data.initialEpubLocation);
      const [first, second] = candidates;
      if (first != null) {
        if (await displayTarget(rendition, first, gen)) return;
        if (gen === genRef.current) setRestoreNotice(true);
      }
      if (second != null) {
        if (await displayTarget(rendition, second, gen)) return;
      }
      await displayTarget(rendition, undefined, gen);
    },
    [block.data.initialEpubLocation, displayTarget],
  );

  // Reader theme application on the LIVE rendition (no Book/Rendition
  // rebuild, no reload, no chapter change). Reflow may shift pagination,
  // so the pre-switch CFI is captured first (the changeZoom precedent)
  // and re-displayed: the relocated echo commits the same value (a store
  // no-op). Zoom travels on a separate channel (`override("font-size")`)
  // the theme helpers never touch, so it survives every switch. A theme
  // failure is a silent no-op — the reader keeps working unthemed.
  const applyReaderTheme = useCallback(
    (
      rendition: Rendition,
      nextMode: EpubThemeMode,
      nextApp: EpubAppTheme,
      gen: number,
      redisplay = true,
    ): void => {
      let cfi: string | null = null;
      if (redisplay) {
        try {
          const current = rendition.currentLocation() as unknown as
            | { start?: { cfi?: unknown } }
            | undefined;
          const maybe = current?.start?.cfi;
          if (isUsableLocation(maybe)) cfi = maybe;
        } catch {
          cfi = null;
        }
      }
      const ok =
        nextMode === 'original'
          ? clearEpubAppTheme(rendition)
          : applyEpubAppTheme(rendition, nextApp);
      if (!ok) return;
      if (cfi != null) {
        void displayTarget(rendition, cfi, gen);
      }
    },
    [displayTarget],
  );

  // Post-start single-page enforcement (engine override guard).
  //
  // PROVEN CLOBBER PATH (epub.js 0.3.93 `Rendition.start()`): book metadata
  // `rendition:spread both` rewrites `settings.spread = true` AFTER our
  // renderTo options, silently re-enabling the two-page spread for that
  // book. `flow()`/`resize()`/axis changes never touch spread — this switch
  // is the only writer besides construction.
  //
  // Detect the clobbered state on the LIVE rendition (not on our options
  // object — the helper test alone cannot see it) and enforce through
  // public API only: `spread('none')` flips the Layout divisor back to 1,
  // `clear()` drops the two-column views, and a fresh display re-renders
  // the same restore priority single-page. Intact books take the early
  // return — zero extra work, no redisplay flash, no loops (this calls
  // restorePosition, never itself).
  const restoreSinglePage = useCallback(
    async (rendition: Rendition, gen: number): Promise<void> => {
      await restorePosition(rendition, gen);
      if (gen !== genRef.current) return;
      // No initializer: the `try` assigns on success and the `catch`
      // assigns on failure, so an initial value would be overwritten
      // before any read (no-useless-assignment). Both paths below assign,
      // so the read after is definitely-assigned.
      let clobbered: boolean;
      try {
        clobbered = rendition.settings?.spread !== 'none';
      } catch {
        clobbered = false;
      }
      if (!clobbered) return;
      try {
        rendition.spread('none');
      } catch {
        return;
      }
      if (gen !== genRef.current) return;
      try {
        rendition.clear();
      } catch {
        return;
      }
      await restorePosition(rendition, gen);
    },
    [restorePosition],
  );

  // Book lifecycle: download once per asset, open, render, restore. Depends
  // only on `assetId` (the inner component is keyed by block+asset for the
  // replace case, so the identity here is also the mount identity).
  useEffect(() => {
    const gen = genRef.current + 1;
    genRef.current = gen;
    let cancelled = false;
    let book: Book | null = null;
    let rendition: Rendition | null = null;
    let relocatedListener: ((location: Location) => void) | null = null;
    let resizeObserver: ResizeObserver | null = null;

    setPhase('loading');
    setErrorText(null);
    setRestoreNotice(false);
    setNavError(null);
    setTocAnchor(null);
    setThemeAnchor(null);
    appliedThemeRef.current = null;
    restoredForSessionRef.current = false;
    // Fresh book = fresh viewer chrome (a replacement never inherits zoom).
    setZoom(EPUB_ZOOM_DEFAULT);
    setIsFixedLayout(false);

    const fail = (message: string): void => {
      if (cancelled || gen !== genRef.current) return;
      setErrorText(message);
      setPhase('error');
    };

    void downloadAssetBufferShared(assetId)
      .then(async (buffer) => {
        if (cancelled || gen !== genRef.current) return;
        try {
          book = ePub(buffer.slice(0));
          bookRef.current = book;
          await book.opened;
        } catch {
          fail('Не удалось открыть EPUB-книгу. Файл повреждён или имеет неверный формат.');
          return;
        }
        if (cancelled || gen !== genRef.current) return;
        // Fixed-layout detection (same condition `Rendition.start()` uses
        // to force pre-paginated): fixed pages scale as images — font zoom
        // is meaningless there. Typed public API (`loaded.metadata`).
        try {
          const metadata = await book.loaded.metadata;
          if (cancelled || gen !== genRef.current) return;
          setIsFixedLayout(metadata?.layout === 'pre-paginated');
        } catch {
          if (cancelled || gen !== genRef.current) return;
          setIsFixedLayout(false);
        }
        try {
          const navigation = await book.loaded.navigation;
          if (cancelled || gen !== genRef.current) return;
          // Resolve TOC targets against the loaded spine ONCE per book:
          // nav-relative hrefs (`ch1.xhtml`) become display-ready
          // spine-relative hrefs (`OEBPS/ch1.xhtml` + original fragment).
          // Unresolvable entries keep `target: null` (explicit error path).
          let spineHrefs: string[] = [];
          let spineRawItems: readonly { href?: unknown; linear?: unknown }[] = [];
          try {
            // NOTE: despite `loaded.spine: Promise<SpineItem[]>` in the
            // shipped .d.ts, the runtime resolves with the Spine COLLECTION
            // (`loading.spine.resolve(this.spine)` in book.js) — hrefs live
            // on `spine.items`. Reading `.items` directly returned [] for
            // every book (all chapters "unavailable"). Both shapes accepted.
            const spineValue: unknown = await book.loaded.spine;
            if (cancelled || gen !== genRef.current) return;
            const rawItems: unknown = Array.isArray(spineValue)
              ? spineValue
              : (spineValue as { items?: unknown } | null | undefined)?.items;
            if (Array.isArray(rawItems)) {
              spineRawItems = rawItems as readonly { href?: unknown; linear?: unknown }[];
              spineHrefs = rawItems
                .map((item) => {
                  const href = (item as { href?: unknown } | null)?.href;
                  return typeof href === 'string' ? href : '';
                })
                .filter((href) => href !== '');
            }
          } catch {
            if (cancelled || gen !== genRef.current) return;
            spineHrefs = [];
            spineRawItems = [];
          }
          // Degenerate nav TOC (empty, or a lone «Начать» wrapper as in
          // «Forrest Gump») with several physical spine sections: generate
          // chapters from the spine so prev/next, the toolbar title and the
          // popover keep working. A healthy multi-entry TOC always wins
          // (no per-section loads on that path).
          const flat = flattenToc(navigation?.toc ?? []);
          let chapters = flat;
          if (shouldUseSpineFallback(flat.length, spineHrefs.length)) {
            // Cover/service classification: landmarks (cover/title-page) +
            // manifest properties + file-name signal; covers stay listed as
            // «Обложка» (never «Глава 1»), nav/non-linear pages are dropped.
            const landmarkHrefs = coverLandmarkHrefs(
              (navigation as { landmarks?: unknown } | null | undefined)?.landmarks as
                | readonly { href?: unknown; type?: unknown }[]
                | null
                | undefined,
            );
            const enriched = spineRawItems.map((item) => {
              const record = (item ?? {}) as Record<string, unknown>;
              return {
                href: record['href'],
                id: record['id'],
                idref: record['idref'],
                linear: record['linear'],
                properties: record['properties'],
              };
            });
            // Honest titles from the section documents themselves
            // (`<title>` → `<h1>` → `<h2>` → chapter landmark); best-effort
            // per section, `«Глава N»` stays the fallback — numbered from
            // the first content section, so «Глава 1» is the first text page.
            const titles: Record<string, string> = {};
            await Promise.all(
              enriched.map(async (item) => {
                if (typeof item.href !== 'string' || item.href === '') return;
                if (classifySpineItem(item, landmarkHrefs) !== 'content') return;
                const title = await extractSectionTitle(book, item.href);
                if (cancelled || gen !== genRef.current) return;
                if (title != null) titles[item.href] = title;
              }),
            );
            if (cancelled || gen !== genRef.current) return;
            const spineFallback = buildSpineFallbackToc(enriched, 'Глава', {
              coverLabel: 'Обложка',
              titles,
              coverHrefs: landmarkHrefs,
            });
            if (spineFallback.length > 1) chapters = spineFallback;
          }
          setToc(resolveTocTargets(chapters, spineHrefs));
        } catch {
          // TOC is best-effort: a book without navigation still reads.
          if (cancelled || gen !== genRef.current) return;
          setToc([]);
        }
        const container = viewerWrapRef.current;
        if (container == null) {
          fail('Не удалось подготовить область чтения.');
          return;
        }
        try {
          // Single-page reader: `spread: 'none'` (see `epubRendition.ts`) —
          // without it epub.js opens a two-page spread on wide panels.
          rendition = book.renderTo(
            container,
            epubRenditionOptions(container.clientWidth, container.clientHeight),
          );
          renditionRef.current = rendition;
          // Reader themes are registered BEFORE the first display. NOTE:
          // `select()` alone cannot theme chapters (epub.js 0.3.93 skips
          // SERIALIZED themes in its content hook and only touches live
          // contents — empty at this point), so a `hooks.content` handler
          // converges EVERY chapter document as it loads, reading the
          // LATEST preference at fire time (no stale closure across
          // mid-load switches). Isolated try/catch: hook installation is
          // best-effort and must never fail the book open.
          registerEpubThemes(rendition);
          try {
            rendition.hooks.content.register((content: Contents) => {
              if (cancelled || gen !== genRef.current) return;
              ensureEpubThemeForContent(
                content,
                usePdfPanelStore.getState().epubThemeMode,
                appModeRef.current,
              );
            });
          } catch {
            /* engine without hooks — select() still covers live contents */
          }
          applyReaderTheme(
            rendition,
            usePdfPanelStore.getState().epubThemeMode,
            appModeRef.current,
            gen,
            false,
          );
          // A replaced book (stale gen) must not poison the applied-pair:
          // the winning flow owns both the rendition and this record.
          if (gen === genRef.current) {
            appliedThemeRef.current = {
              mode: usePdfPanelStore.getState().epubThemeMode,
              app: appModeRef.current,
            };
          }
        } catch {
          fail('Не удалось подготовить область чтения.');
          return;
        }
        relocatedListener = (location: Location) => {
          if (cancelled || gen !== genRef.current) return;
          const start = location?.start;
          if (start != null) {
            setCurrentHref(start.href ?? '');
            setCurrentPercent(typeof start.percentage === 'number' ? start.percentage : null);
          }
          setAtStart(location?.atStart === true);
          setAtEnd(location?.atEnd === true);
          applyLocation(location);
        };
        rendition.on('relocated', relocatedListener);
        // Viewport resizes (Canvas resize, panel dock/maximize, window)
        // reflow the rendition in place — never rebuild Book/Rendition.
        if (typeof ResizeObserver !== 'undefined') {
          resizeObserver = new ResizeObserver(() => {
            if (cancelled || gen !== genRef.current) return;
            const el = viewerWrapRef.current;
            const current = renditionRef.current;
            if (el == null || current == null) return;
            const width = el.clientWidth;
            const height = el.clientHeight;
            if (width <= 0 || height <= 0) return;
            if (resizeTimerRef.current != null) clearTimeout(resizeTimerRef.current);
            resizeTimerRef.current = setTimeout(() => {
              if (cancelled || gen !== genRef.current) return;
              try {
                current.resize(width, height);
              } catch {
                /* a destroyed rendition no longer resizes — teardown owns it */
              }
            }, RESIZE_DEBOUNCE_MS);
          });
          resizeObserver.observe(container);
        }
        await restoreSinglePage(rendition, gen);
        if (cancelled || gen !== genRef.current) return;
        restoredForSessionRef.current = true;
        setPhase('ready');
      })
      .catch(() => {
        fail('Не удалось загрузить EPUB-файл. Проверьте соединение и повторите попытку.');
      });

    return () => {
      cancelled = true;
      if (resizeTimerRef.current != null) {
        clearTimeout(resizeTimerRef.current);
        resizeTimerRef.current = null;
      }
      resizeObserver?.disconnect();
      const currentRendition = rendition ?? renditionRef.current;
      const currentBook = book ?? bookRef.current;
      renditionRef.current = null;
      bookRef.current = null;
      if (currentRendition != null && relocatedListener != null) {
        try {
          currentRendition.off('relocated', relocatedListener);
        } catch {
          /* teardown must never throw */
        }
      }
      try {
        currentRendition?.destroy();
      } catch {
        /* teardown must never throw */
      }
      try {
        currentBook?.destroy();
      } catch {
        /* teardown must never throw */
      }
    };
    // Re-run only when the referenced asset changes (replace flow).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assetId]);

  // Closed → open transition with a warm book: navigate to the saved
  // position (it may have arrived via server-apply while the book was
  // parked). Exactly once per open-session; our own relocated commits never
  // re-trigger it.
  useEffect(() => {
    if (!isOpenDoc || phase !== 'ready' || restoredForSessionRef.current) return;
    const rendition = renditionRef.current;
    if (rendition == null) return;
    const gen = genRef.current;
    void restoreSinglePage(rendition, gen).then(() => {
      if (gen === genRef.current) restoredForSessionRef.current = true;
    });
  }, [isOpenDoc, phase, restoreSinglePage]);

  // A closed panel parks the session flag: the next open restores anew
  // (fresh saved progress or the author's position — never a stale one).
  useEffect(() => {
    if (!isOpenDoc) restoredForSessionRef.current = false;
  }, [isOpenDoc]);

  // Reactive reader theme: any change of the preference (`themeMode`) or
  // of the SchoolPoint app theme (`appMode`) re-themes the ALREADY OPEN
  // book in place — no Book/Rendition rebuild, no reload, no chapter
  // change, CFI and zoom preserved (see `applyReaderTheme`). Stale-guard:
  // a switch racing a book replace applies only to its own generation,
  // and a destroyed rendition is never touched (helpers no-op on it).
  useEffect(() => {
    if (phase !== 'ready') return;
    const rendition = renditionRef.current;
    if (rendition == null) return;
    const applied = appliedThemeRef.current;
    if (applied != null && applied.mode === themeMode && applied.app === appMode) return;
    applyReaderTheme(rendition, themeMode, appMode, genRef.current);
    appliedThemeRef.current = { mode: themeMode, app: appMode };
  }, [phase, themeMode, appMode, applyReaderTheme]);

  const goPrev = useCallback(() => {
    const rendition = renditionRef.current;
    if (rendition == null) return;
    void rendition.prev().catch(() => undefined);
  }, []);

  const goNext = useCallback(() => {
    const rendition = renditionRef.current;
    if (rendition == null) return;
    void rendition.next().catch(() => undefined);
  }, []);

  // Chapter jump by TOC index (popover selection, prev/next chapter).
  // The popover closes on selection attempt (agreed behavior); a broken
  // entry (`target: null`) or a rejected display raises a controlled
  // warning WITHOUT moving the reader — the current position and progress
  // stay intact. No Book/Rendition rebuild: the live instance displays.
  const goChapterByIndex = useCallback(
    (index: number): void => {
      const rendition = renditionRef.current;
      if (rendition == null) return;
      const gen = genRef.current;
      if (index < 0 || index >= toc.length) return;
      const target = toc[index]?.target;
      setTocAnchor(null);
      if (target == null) {
        if (gen === genRef.current) {
          setNavError('Не удалось открыть раздел: ссылка оглавления не найдена в книге.');
        }
        return;
      }
      void displayTarget(rendition, target, gen).then((ok) => {
        if (gen !== genRef.current) return;
        if (ok) setNavError(null);
        else setNavError('Не удалось открыть раздел. Текущее положение сохранено.');
      });
    },
    [toc, displayTarget],
  );

  const stepChapter = useCallback(
    (direction: ChapterStepDirection): void => {
      const neighbor = chapterNeighborIndex(toc, chapterIndex, direction);
      if (neighbor == null) return;
      goChapterByIndex(neighbor);
    },
    [toc, chapterIndex, goChapterByIndex],
  );

  // Reader zoom through the rendition themes API (`themes.fontSize`),
  // the epub.js-supported font-scaling path (NOT a CSS transform scale:
  // transforms would clip content and desync the viewport from navigation).
  // The override is a non-important inline rule on live contents plus a
  // stored override the content hook re-applies to every future chapter —
  // so chapter moves keep the zoom with no extra work. Reflow shifts
  // pagination: the pre-change CFI is re-displayed so the reader stays
  // exactly where they were (the relocated echo commits the same value —
  // a store no-op). Spread/layout are untouched: single-page holds at every
  // zoom, and no Book/Rendition rebuild happens per press (rapid presses
  // serialize in the rendition queue).
  const changeZoom = useCallback(
    (next: number): void => {
      const rendition = renditionRef.current;
      if (rendition == null) return;
      const value = clampZoom(next);
      const gen = genRef.current;
      let cfi: string | null = null;
      try {
        // Sync-overload shape (default paginated manager returns the
        // located range object; a pending async branch yields undefined and
        // simply skips the precise restore — reflow still keeps the reader
        // approximately in place).
        const current = rendition.currentLocation() as unknown as
          | { start?: { cfi?: unknown } }
          | undefined;
        const maybe = current?.start?.cfi;
        if (isUsableLocation(maybe)) cfi = maybe;
      } catch {
        cfi = null;
      }
      setZoom(value);
      try {
        rendition.themes.fontSize(zoomFontSize(value));
      } catch {
        return;
      }
      if (cfi != null) {
        void displayTarget(rendition, cfi, gen);
      }
    },
    [displayTarget],
  );

  // Expanded-panel presentation (LessonPdfHost transplant precedent): this
  // host stays mounted exactly once (inside its canvas node). The viewer
  // below is rendered through a portal whose container is a STABLE div owned
  // by `useStablePortalBox`: dock switches only transplant that div between
  // two anchors — docked (expanded EPUB, not collapsed) → PdfPanelDock
  // target (falling back to the inline anchor while unbound); otherwise the
  // hidden inline anchor (runtime parks invisibly, node stays compact).
  // NOTE: the kind is part of the predicate by construction — an id in
  // the store always travels with its kind (`open()` sets both, `close()`
  // clears both), so a PDF holding the panel can never transplant THIS
  // host's viewer into the dock next to it. The explicit kind check below
  // keeps that invariant even if a future writer sets the id alone.
  const isDocked = usePdfPanelStore(
    (state) => state.expandedBlockId === blockId && state.expandedBlockKind === 'EPUB' && !state.isCollapsed,
  );
  const panelTarget = usePdfPanelStore((state) => state.panelEl);
  const [inlineEl, setInlineEl] = useState<HTMLDivElement | null>(null);
  const transplantTarget = isDocked ? (panelTarget ?? inlineEl) : inlineEl;
  const portalBox = useStablePortalBox(transplantTarget);

  const viewer = (
    <Box
      className="nodrag nopan"
      data-testid="lesson-epub-viewer"
      sx={{
        cursor: 'auto',
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        minWidth: 0,
        minHeight: 0,
        overflow: 'hidden',
      }}
    >
      {/* Reader toolbar: chapter navigation only. No authoring exists for
          books (no fields/annotations/page subsets), so readOnly changes
          nothing here — the surrounding editor hides Replace/Delete. */}
      <Box
        className="nodrag nopan"
        data-testid="lesson-epub-toolbar"
        sx={{ display: 'flex', alignItems: 'center', gap: 0.5, px: 1, py: 0.5, flexShrink: 0 }}
      >
        <Tooltip title="Назад">
          <span>
            <IconButton size="small" aria-label="Предыдущая страница" data-testid="lesson-epub-prev-page" onClick={goPrev} disabled={phase !== 'ready' || atStart}>
              <ChevronLeft fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title="Вперёд">
          <span>
            <IconButton size="small" aria-label="Следующая страница" data-testid="lesson-epub-next-page" onClick={goNext} disabled={phase !== 'ready' || atEnd}>
              <ChevronRight fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
        {/* Chapter stepping (whole chapters) lives next to page turning
            (single pages) with distinct icons/labels so the two operations
            are never confused. Disabled at the TOC boundaries. */}
        <Tooltip title="Предыдущая глава">
          <span>
            <IconButton
              size="small"
              aria-label="Предыдущая глава"
              data-testid="lesson-epub-prev-chapter"
              onClick={() => stepChapter('prev')}
              disabled={phase !== 'ready' || prevChapterIndex == null}
            >
              <SkipPrevious fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title="Следующая глава">
          <span>
            <IconButton
              size="small"
              aria-label="Следующая глава"
              data-testid="lesson-epub-next-chapter"
              onClick={() => stepChapter('next')}
              disabled={phase !== 'ready' || nextChapterIndex == null}
            >
              <SkipNext fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title={toc.length > 0 ? 'Оглавление' : 'Оглавление недоступно'}>
          <span>
            <IconButton
              size="small"
              aria-label="Оглавление"
              data-testid="lesson-epub-toc-button"
              onClick={(event) => setTocAnchor(event.currentTarget)}
              disabled={phase !== 'ready' || toc.length === 0}
            >
              <ListIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
        {/* Current chapter from the live position (never the last click):
            follows paging, chapter jumps, boundary crossings and restores.
            Neutral (empty) while unknown — never a stale title. The block
            title itself is untouched (different entity). */}
        {toc.length > 0 ? (
          <Typography
            variant="body2"
            data-testid="lesson-epub-chapter-title"
            title={chapterTitle || undefined}
            sx={{
              flex: 1,
              minWidth: 0,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              color: 'text.secondary',
              fontSize: 13,
            }}
          >
            {chapterTitle}
          </Typography>
        ) : (
          <Typography variant="caption" color="text.secondary" sx={{ flex: 1, minWidth: 0 }}>
            {phase === 'ready' ? 'В этой книге нет оглавления' : 'Оглавление…'}
          </Typography>
        )}
        {currentPercent != null && (
          <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
            {`${Math.round(currentPercent * 100)}%`}
          </Typography>
        )}
        {/* Reader zoom (font scaling, NOT a transform): − / % (reset) / +.
            Order and neighbors untouched (prev/next, TOC, read progress).
            Disabled while loading, at the bounds, and for fixed-layout
            books (nothing reflowable to scale there). */}
        <Box
          className="nodrag nopan"
          data-testid="lesson-epub-zoom"
          sx={{ display: 'flex', alignItems: 'center', gap: 0, flexShrink: 0 }}
        >
          <Tooltip title="Уменьшить масштаб">
            <span>
              <IconButton
                size="small"
                aria-label="Уменьшить масштаб"
                data-testid="lesson-epub-zoom-out"
                onClick={() => changeZoom(stepZoom(zoom, 'out'))}
                disabled={phase !== 'ready' || isFixedLayout || zoom <= EPUB_ZOOM_MIN}
              >
                <ZoomOut fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip
            title={
              isFixedLayout
                ? 'Масштаб недоступен для книг с фиксированной вёрсткой'
                : 'Текущий масштаб. Нажмите, чтобы сбросить к 100%'
            }
          >
            <span>
              <Button
                size="small"
                aria-label="Сбросить масштаб к 100%"
                data-testid="lesson-epub-zoom-label"
                onClick={() => changeZoom(EPUB_ZOOM_DEFAULT)}
                disabled={phase !== 'ready' || isFixedLayout || zoom === EPUB_ZOOM_DEFAULT}
                sx={{ minWidth: 0, px: 0.5, fontVariantNumeric: 'tabular-nums' }}
              >
                {zoomLabel(zoom)}
              </Button>
            </span>
          </Tooltip>
          <Tooltip title="Увеличить масштаб">
            <span>
              <IconButton
                size="small"
                aria-label="Увеличить масштаб"
                data-testid="lesson-epub-zoom-in"
                onClick={() => changeZoom(stepZoom(zoom, 'in'))}
                disabled={phase !== 'ready' || isFixedLayout || zoom >= EPUB_ZOOM_MAX}
              >
                <ZoomIn fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
        </Box>
        {/* Reader theme: a single menu button (the toolbar stays compact —
            no permanent switch). `app` follows the SchoolPoint theme live,
            `original` restores the author's book styles. The open book is
            re-themed in place, never reloaded. */}
        <Tooltip title="Тема оформления">
          <span>
            <IconButton
              size="small"
              aria-label="Тема оформления книги"
              aria-haspopup="menu"
              aria-expanded={themeAnchor != null}
              data-testid="lesson-epub-theme-button"
              onClick={(event) => setThemeAnchor(event.currentTarget)}
              disabled={phase !== 'ready'}
            >
              <Palette fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
        <Menu
          data-testid="lesson-epub-theme-menu"
          anchorEl={themeAnchor}
          open={themeAnchor != null}
          onClose={() => setThemeAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        >
          <MenuItem
            selected={themeMode === 'app'}
            data-testid="lesson-epub-theme-app"
            onClick={() => {
              setThemeAnchor(null);
              usePdfPanelStore.getState().setEpubThemeMode('app');
            }}
          >
            Как в приложении
          </MenuItem>
          <MenuItem
            selected={themeMode === 'original'}
            data-testid="lesson-epub-theme-original"
            onClick={() => {
              setThemeAnchor(null);
              usePdfPanelStore.getState().setEpubThemeMode('original');
            }}
          >
            Оригинальная тема книги
          </MenuItem>
        </Menu>
      </Box>
      {/* TOC popover: compact overlay list (never a permanent sidebar —
          the reading width is untouched). Nested hierarchy via indent,
          current chapter highlighted, long titles ellipsized, own scroll
          (the book iframe scroll is independent). Closes on selection,
          Escape or outside click (Popover defaults). */}
      <Popover
        data-testid="lesson-epub-toc-popover"
        open={tocAnchor != null && toc.length > 0}
        anchorEl={tocAnchor}
        onClose={() => setTocAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{ paper: { sx: { width: 300, maxWidth: '80vw', maxHeight: 360, overflowY: 'auto' }, className: 'panel-scroll' } }}
      >
        <List dense disablePadding aria-label="Оглавление книги">
          {toc.map((entry, index) => {
            const label = entry.label.trim() || 'Без названия';
            const current = index === chapterIndex;
            return (
              <ListItemButton
                key={`${index}#${entry.target ?? entry.href}`}
                selected={current}
                aria-current={current ? 'true' : undefined}
                disabled={entry.target == null}
                title={entry.target == null ? `${label} (раздел недоступен)` : label}
                onClick={() => goChapterByIndex(index)}
                sx={{ pl: 2 + Math.min(entry.depth, 4) * 2 }}
              >
                <ListItemText
                  primary={label}
                  primaryTypographyProps={{ noWrap: true, variant: 'body2' }}
                />
              </ListItemButton>
            );
          })}
        </List>
      </Popover>
      {navError != null && (
        <Alert severity="warning" sx={{ py: 0.25, mx: 1 }} onClose={() => setNavError(null)}>
          {navError}
        </Alert>
      )}
      {restoreNotice && (
        <Alert severity="info" sx={{ py: 0.25, mx: 1 }} onClose={() => setRestoreNotice(false)}>
          Не удалось восстановить сохранённую позицию — открыто доступное место в книге.
        </Alert>
      )}
      {phase === 'error' ? (
        <Typography variant="body2" color="error" sx={{ px: 1, py: 1 }}>
          {errorText ?? 'Не удалось открыть EPUB-книгу'}
        </Typography>
      ) : (
        <Box
          ref={viewerWrapRef}
          data-testid="lesson-epub-rendition"
          sx={{ flex: 1, minWidth: 0, minHeight: 0, overflow: 'hidden', position: 'relative' }}
        >
          {phase === 'loading' && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, p: 1 }}>
              <CircularProgress size={20} />
              <Typography variant="body2" color="text.secondary">
                Загрузка книги…
              </Typography>
            </Box>
          )}
        </Box>
      )}
    </Box>
  );

  // The inline anchor is PERMANENTLY hidden: a closed block renders as a
  // compact strip (placeholder + controls) matching the layout math, so a
  // never-expanded EPUB can never overlap its neighbours. The viewer parks
  // invisibly here whenever it is not in the dock — closed AND collapsed
  // alike (the same proven parked mode) — and keeps its full runtime
  // (book, position, TOC) across close/open cycles without remount or
  // re-download.
  return (
    <>
      <Box ref={setInlineEl} data-testid="lesson-epub-inline-target" sx={{ display: 'none' }} />
      {createPortal(viewer, portalBox)}
    </>
  );
}
