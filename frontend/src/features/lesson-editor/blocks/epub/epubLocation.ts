import type { NavItem } from 'epubjs';
import { MAX_EPUB_LOCATION_LENGTH } from '../../model/types';

/**
 * Pure EPUB location helpers (no React, no store, no epub.js runtime).
 *
 * Restore priority (spec §2.7): saved personal progress → author's
 * `initialEpubLocation` → book start. Everything crossing this module is a
 * plain string — the CFI/href format itself is owned by epub.js; here only
 * shape guards (non-blank, backend length cap) live.
 */

export interface FlatTocEntry {
  href: string;
  label: string;
  depth: number;
}

/** Flatten a nested book TOC for a chapter selector (depth = indent). */
export function flattenToc(items: readonly NavItem[], depth = 0): FlatTocEntry[] {
  const out: FlatTocEntry[] = [];
  // Degenerate navigation payloads (null TOC, null rows from a malformed
  // NCX/nav document) flatten to an empty list — never throw here, the
  // spine fallback below owns the no-TOC case.
  if (!Array.isArray(items)) return out;
  const level = Number.isFinite(depth) && depth > 0 ? Math.floor(depth) : 0;
  for (const item of items) {
    if (item == null || typeof item !== 'object') continue;
    const href = typeof item.href === 'string' ? item.href : '';
    const label = typeof item.label === 'string' ? item.label : '';
    out.push({ href, label, depth: level });
    const subitems: unknown = (item as { subitems?: unknown }).subitems;
    if (Array.isArray(subitems) && subitems.length > 0) {
      out.push(...flattenToc(subitems as readonly NavItem[], level + 1));
    }
  }
  return out;
}

/** Shape guard for a restorable location (saved progress or author value). */
export function isUsableLocation(value: unknown): value is string {
  return (
    typeof value === 'string' && value.length > 0 && value.length <= MAX_EPUB_LOCATION_LENGTH
  );
}

/**
 * Ordered restore candidates for the initial `rendition.display()`: the
 * saved personal progress (only when this document is the open one),
 * the author's `initialEpubLocation`, then the book start (`undefined`).
 * The caller tries them in order and falls through on display failure.
 */
export function restoreCandidates(
  savedLocation: string | null,
  isOpenDoc: boolean,
  authorLocation: string | undefined,
): Array<string | undefined> {
  const saved = isOpenDoc && isUsableLocation(savedLocation) ? savedLocation : undefined;
  const author = isUsableLocation(authorLocation) ? authorLocation : undefined;
  return [saved, author, undefined];
}

/* ── Chapter navigation (TOC ↔ spine matching) ─────────────────────────── */

/**
 * Why matching is needed: TOC hrefs are raw nav-document-relative paths
 * (`ch1.xhtml`, possibly with `#fragment`), while spine hrefs are
 * OPF-relative (`OEBPS/ch1.xhtml`). The engine's `spine.get()` strips
 * fragments and tries exact/encoded variants only — a nav-relative href
 * that differs by directory prefix resolves to NO section ("No Section
 * Found"). So TOC targets are resolved against the loaded spine once per
 * book, and `display()` always receives a spine-relative href.
 */

export interface ResolvedTocEntry extends FlatTocEntry {
  /**
   * Display-ready href: spine-relative path + the entry's original fragment
   * (the engine scrolls to the fragment after resolving the section), or
   * `null` when no spine item matches (broken entry — explicit error path,
   * never a blind display call).
   */
  target: string | null;
}

/** Split `path#fragment` (fragment may be absent). */
function splitFragment(href: string): { path: string; fragment: string | null } {
  const hash = href.indexOf('#');
  if (hash < 0) return { path: href, fragment: null };
  return { path: href.slice(0, hash), fragment: href.slice(hash + 1) || null };
}

/** Normalize a path for comparison: trim, drop leading `./`/`/`, decode. */
function normalizePath(path: string): string {
  let out = path.trim().replace(/^\.\//, '').replace(/^\/+/, '');
  try {
    out = decodeURI(out);
  } catch {
    /* malformed escapes stay verbatim — still comparable */
  }
  return out;
}

/**
 * Segment-aware suffix match: `ch1.xhtml` matches `OEBPS/ch1.xhtml`, but
 * `1.xhtml` does NOT match `ch1.xhtml` (boundary must fall on `/`).
 * Either side may carry the prefix.
 */
function pathsMatch(a: string, b: string): boolean {
  const left = normalizePath(a);
  const right = normalizePath(b);
  if (left === '' || right === '') return false;
  if (left === right) return true;
  return (
    (left.length > right.length && left.endsWith(`/${right}`)) ||
    (right.length > left.length && right.endsWith(`/${left}`))
  );
}

/**
 * Resolve every TOC entry against the loaded spine hrefs (OPF-relative).
 * First spine match in spine order wins; duplicates in TOC keep their own
 * rows (keys stay index-based at the call site). Entries with a blank path
 * or no spine match resolve to `target: null`.
 */
export function resolveTocTargets(
  items: readonly FlatTocEntry[],
  spineHrefs: readonly string[],
): ResolvedTocEntry[] {
  const spinePaths = spineHrefs
    .filter((href): href is string => typeof href === 'string' && normalizePath(splitFragment(href).path) !== '');
  return items.map((entry) => {
    const raw = typeof entry.href === 'string' ? entry.href : '';
    const { path, fragment } = splitFragment(raw);
    if (normalizePath(path) === '') return { ...entry, target: null };
    const match = spinePaths.find((spineHref) => pathsMatch(path, splitFragment(spineHref).path));
    if (match == null) return { ...entry, target: null };
    const spinePath = splitFragment(match).path;
    return { ...entry, target: fragment != null ? `${spinePath}#${fragment}` : spinePath };
  });
}

/**
 * Spine fallback for degenerate TOCs (e.g. a single «Начать» wrapper whose
 * chapters live in `subitems` that never reached the nav, or books with no
 * nav document at all) while `spine.items` physically holds several
 * sections.
 *
 * Minimal shape of an epub.js spine Section needed here: `href` plus the
 * optional `linear` flag, manifest `properties` (already merged into the
 * Section by epub.js at unpack — no separate manifest fetch needed) and the
 * manifest id (`idref`) for filename-style matching.
 */
export interface SpineFallbackItem {
  href?: unknown;
  id?: unknown;
  idref?: unknown;
  linear?: unknown;
  properties?: unknown;
}

/** Minimal shape of an epub.js nav landmark (`navigation.landmarks`). */
export interface SpineLandmark {
  href?: unknown;
  type?: unknown;
}

/** Landmark types that mark a cover / title page (EPUB3 nav landmarks). */
const COVER_LANDMARK_TYPES = new Set(['cover', 'title-page']);

/**
 * File-name signal for covers and front-matter service pages.
 * NOTE: OPF `<guide>` is NOT parsed by epub.js 0.3.93 (no guide support in
 * `Packaging`), so EPUB2 guide entries are covered by this name signal plus
 * the `linear` flag instead of a dedicated guide lookup.
 */
const COVER_FILENAME_RE = /(cover|titlepage|title_page|copyright)/i;

/** Non-linear spine items (nav doc & co.) are not chapters. Absent flag = linear. */
function isLinearSpineItem(item: SpineFallbackItem): boolean {
  const linear: unknown = item?.linear;
  if (linear == null) return true;
  if (typeof linear === 'boolean') return linear;
  if (typeof linear === 'string') return linear.toLowerCase() !== 'no' && linear !== 'false';
  return true;
}

/** Lower-cased manifest/spine properties of the item (never throws). */
function spineItemProperties(item: SpineFallbackItem): string[] {
  const raw: unknown = item?.properties;
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry === 'string' && entry !== '') out.push(entry.toLowerCase());
  }
  return out;
}

/** Hrefs of landmarks typed as cover/title-page (nav-relative or absolute). */
export function coverLandmarkHrefs(landmarks: readonly SpineLandmark[] | null | undefined): string[] {
  if (!Array.isArray(landmarks)) return [];
  const out: string[] = [];
  for (const landmark of landmarks) {
    if (landmark == null || typeof landmark !== 'object') continue;
    if (typeof landmark.type !== 'string' || !COVER_LANDMARK_TYPES.has(landmark.type.toLowerCase())) {
      continue;
    }
    if (typeof landmark.href !== 'string' || normalizePath(splitFragment(landmark.href).path) === '') {
      continue;
    }
    out.push(landmark.href);
  }
  return out;
}

/** Segment-aware match of one href against any candidate (fragment-insensitive). */
function matchesAnyHref(href: string, candidates: readonly string[]): boolean {
  const { path } = splitFragment(href);
  if (normalizePath(path) === '') return false;
  return candidates.some((candidate) => {
    if (typeof candidate !== 'string') return false;
    return pathsMatch(path, splitFragment(candidate).path);
  });
}

export type SpineItemKind = 'cover' | 'skip' | 'content';

/**
 * Classify a spine item for the chapter list:
 * - `skip` — nav document or non-linear service page: not a chapter, not listed;
 * - `cover` — cover / title page: listed as «Обложка», never numbered;
 * - `content` — a real readable section.
 *
 * Cover wins over the `linear` flag (covers are commonly `linear="no"` but
 * still readable in the rendition); the nav document is never a chapter even
 * when linear.
 */
export function classifySpineItem(
  item: SpineFallbackItem,
  coverHrefs: readonly string[] = [],
): SpineItemKind {
  if (item == null || typeof item !== 'object') return 'skip';
  const properties = spineItemProperties(item);
  if (properties.includes('nav')) return 'skip';
  const href = typeof item.href === 'string' ? item.href : '';
  const id = typeof item.id === 'string' ? item.id : '';
  const idref = typeof item.idref === 'string' ? item.idref : '';
  const isCover =
    properties.includes('cover-image') ||
    properties.includes('cover') ||
    matchesAnyHref(href, coverHrefs) ||
    COVER_FILENAME_RE.test(href) ||
    (id !== '' && COVER_FILENAME_RE.test(id)) ||
    (idref !== '' && COVER_FILENAME_RE.test(idref));
  if (isCover) return 'cover';
  if (!isLinearSpineItem(item)) return 'skip';
  return 'content';
}

export interface SpineFallbackOptions {
  /** Label for cover rows (default `«Обложка»`). */
  coverLabel?: string;
  /**
   * Pre-resolved section titles by exact spine href (see
   * `epubSectionTitle.extractSectionTitle`). A non-blank entry wins over the
   * `«Глава N»` default; numbering still counts content sections only.
   */
  titles?: Readonly<Record<string, string>>;
  /** Landmark hrefs typed as cover/title-page (see `coverLandmarkHrefs`). */
  coverHrefs?: readonly string[];
}

/**
 * Build a flat chapter list from the loaded spine in spine order:
 * covers become `«Обложка»` rows (resolvable — the cover IS in the spine, so
 * the toolbar shows «Обложка» while reading it), content sections use their
 * extracted title when available and `«Глава N»` otherwise — numbered from
 * the first content section, so «Глава 1» is always the first text page and
 * never the cover image.
 */
export function buildSpineFallbackToc(
  spineItems: readonly SpineFallbackItem[],
  labelPrefix = 'Глава',
  options: SpineFallbackOptions = {},
): FlatTocEntry[] {
  if (!Array.isArray(spineItems)) return [];
  const coverLabel = options.coverLabel ?? 'Обложка';
  const coverHrefs = Array.isArray(options.coverHrefs) ? options.coverHrefs : [];
  const titles = options.titles ?? {};
  const rows: FlatTocEntry[] = [];
  let chapterNumber = 0;
  let rawUsableCount = 0;
  for (const item of spineItems) {
    if (item == null || typeof item !== 'object') continue;
    if (typeof item.href !== 'string') continue;
    if (normalizePath(splitFragment(item.href).path) === '') continue;
    rawUsableCount += 1;
    const kind = classifySpineItem(item, coverHrefs);
    if (kind === 'skip') continue;
    if (kind === 'cover') {
      rows.push({ href: item.href, label: coverLabel, depth: 0 });
      continue;
    }
    const extracted = titles[item.href];
    const label =
      typeof extracted === 'string' && extracted.trim() !== ''
        ? extracted.trim()
        : `${labelPrefix} ${chapterNumber + 1}`;
    chapterNumber += 1;
    rows.push({ href: item.href, label, depth: 0 });
  }
  // Classification must never produce a worse TOC: when it leaves ≤1 row
  // while the raw spine holds several sections (e.g. a broken OPF with
  // everything marked non-linear), keep the raw spine order with plain
  // numbering — chapters with approximate labels beat a dead «Начать».
  if (rows.length <= 1 && rawUsableCount > rows.length) {
    const raw: string[] = [];
    for (const item of spineItems) {
      if (item == null || typeof item !== 'object') continue;
      if (typeof item.href !== 'string') continue;
      if (normalizePath(splitFragment(item.href).path) === '') continue;
      raw.push(item.href);
    }
    if (raw.length > rows.length) {
      return raw.map((href, index) => ({ href, label: `${labelPrefix} ${index + 1}`, depth: 0 }));
    }
  }
  return rows;
}

/**
 * The fallback owns the TOC only when the nav TOC is empty or degenerate
 * (0–1 entries, e.g. a lone «Начать») while the spine physically holds
 * several sections. A healthy multi-entry TOC always wins, even when some
 * of its entries are unresolvable (explicit error path, never silent
 * replacement).
 */
export function shouldUseSpineFallback(flatTocCount: number, spineSectionCount: number): boolean {
  return flatTocCount <= 1 && spineSectionCount > 1;
}

/**
 * Current chapter from the live reading position (NOT from the last clicked
 * item): first TOC entry whose resolved target matches the rendition's
 * current section href. `null` = unknown (never a stale title — the caller
 * renders a neutral state).
 */
export function resolveCurrentChapterIndex(
  entries: readonly ResolvedTocEntry[],
  currentHref: string,
): number | null {
  const { path } = splitFragment(typeof currentHref === 'string' ? currentHref : '');
  if (normalizePath(path) === '') return null;
  for (let index = 0; index < entries.length; index += 1) {
    const target = entries[index]?.target;
    if (target == null) continue;
    if (pathsMatch(splitFragment(target).path, path)) return index;
  }
  return null;
}

export type ChapterStepDirection = 'prev' | 'next';

/**
 * Sequential chapter stepping over the flattened TOC (nested items included
 * in document order — the documented nested strategy). Entries without a
 * usable target are SKIPPED while stepping (they cannot be displayed; an
 * explicit click on such an entry reports an error instead). `null` = at
 * the boundary (caller disables the command) or unknown position.
 */
export function chapterNeighborIndex(
  entries: readonly ResolvedTocEntry[],
  currentIndex: number | null,
  direction: ChapterStepDirection,
): number | null {
  if (currentIndex == null || currentIndex < 0 || currentIndex >= entries.length) return null;
  const step = direction === 'next' ? 1 : -1;
  for (let index = currentIndex + step; index >= 0 && index < entries.length; index += step) {
    if (entries[index]?.target != null) return index;
  }
  return null;
}
