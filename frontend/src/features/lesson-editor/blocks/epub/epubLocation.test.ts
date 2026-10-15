import { describe, expect, it } from 'vitest';
import {
  buildSpineFallbackToc,
  chapterNeighborIndex,
  classifySpineItem,
  coverLandmarkHrefs,
  flattenToc,
  isUsableLocation,
  resolveCurrentChapterIndex,
  resolveTocTargets,
  restoreCandidates,
  shouldUseSpineFallback,
} from './epubLocation';
import type { FlatTocEntry } from './epubLocation';

/**
 * PREPARED, NOT RUN (verification scope forbids test execution):
 * `npx vitest run src/features/lesson-editor/blocks/epub/epubLocation.test.ts`.
 *
 * Pure restore-priority helpers: saved progress → author position → start.
 * Pointwise assertions, no JSON stringify, no epub.js runtime.
 */
describe('epubLocation — restore priority', () => {
  it('isUsableLocation accepts non-blank strings within the backend cap', () => {
    expect(isUsableLocation('epubcfi(/6/2!/4/2/1:0)')).toBe(true);
    expect(isUsableLocation('OEBPS/ch1.xhtml')).toBe(true);
    expect(isUsableLocation('x'.repeat(2048))).toBe(true);
  });

  it('isUsableLocation rejects blank, overlong and non-string values', () => {
    expect(isUsableLocation('')).toBe(false);
    expect(isUsableLocation('x'.repeat(2049))).toBe(false);
    expect(isUsableLocation(null)).toBe(false);
    expect(isUsableLocation(undefined)).toBe(false);
    expect(isUsableLocation(42)).toBe(false);
  });

  it('restoreCandidates prefers saved progress, then author, then start', () => {
    expect(restoreCandidates('epubcfi(/6/2)', true, 'epubcfi(/6/4)')).toEqual([
      'epubcfi(/6/2)',
      'epubcfi(/6/4)',
      undefined,
    ]);
  });

  it('restoreCandidates drops the saved slot when the doc is not open', () => {
    expect(restoreCandidates('epubcfi(/6/2)', false, 'epubcfi(/6/4)')).toEqual([
      undefined,
      'epubcfi(/6/4)',
      undefined,
    ]);
  });

  it('restoreCandidates falls back to start when nothing is usable', () => {
    expect(restoreCandidates(null, true, undefined)).toEqual([undefined, undefined, undefined]);
    expect(restoreCandidates('', true, '')).toEqual([undefined, undefined, undefined]);
  });
});

describe('epubLocation — TOC flattening', () => {
  it('flattens nested chapters with depth', () => {
    const flat = flattenToc([
      { id: '1', href: 'ch1.xhtml', label: 'Глава 1', subitems: [{ id: '1.1', href: 'ch1-1.xhtml', label: 'Раздел 1.1' }] },
      { id: '2', href: 'ch2.xhtml', label: 'Глава 2' },
    ]);
    expect(flat).toEqual([
      { href: 'ch1.xhtml', label: 'Глава 1', depth: 0 },
      { href: 'ch1-1.xhtml', label: 'Раздел 1.1', depth: 1 },
      { href: 'ch2.xhtml', label: 'Глава 2', depth: 0 },
    ]);
  });

  it('handles a missing TOC', () => {
    expect(flattenToc([])).toEqual([]);
  });

  it('flattens deeply nested chapters (3 levels, document order)', () => {
    const flat = flattenToc([
      {
        id: 'start',
        href: 'start.xhtml',
        label: 'Начать',
        subitems: [
          {
            id: '1',
            href: 'ch1.xhtml',
            label: 'Chapter 1',
            subitems: [{ id: '1.1', href: 'ch1.xhtml#s1', label: 'Section 1.1' }],
          },
          { id: '2', href: 'ch2.xhtml', label: 'Chapter 2' },
        ],
      },
    ]);
    expect(flat).toEqual([
      { href: 'start.xhtml', label: 'Начать', depth: 0 },
      { href: 'ch1.xhtml', label: 'Chapter 1', depth: 1 },
      { href: 'ch1.xhtml#s1', label: 'Section 1.1', depth: 2 },
      { href: 'ch2.xhtml', label: 'Chapter 2', depth: 1 },
    ]);
  });

  it('tolerates malformed navigation payloads without throwing', () => {
    expect(flattenToc(null as unknown as [])).toEqual([]);
    expect(flattenToc(undefined as unknown as [])).toEqual([]);
    const flat = flattenToc([
      null,
      { id: 'x', href: null, label: undefined, subitems: 'nope' },
      { id: 'ok', href: 'ch1.xhtml', label: 'Глава 1' },
    ] as unknown as Parameters<typeof flattenToc>[0]);
    expect(flat).toEqual([
      { href: '', label: '', depth: 0 },
      { href: 'ch1.xhtml', label: 'Глава 1', depth: 0 },
    ]);
  });
});

describe('epubLocation — TOC target resolution (nav-relative → spine)', () => {
  const SPINE = ['OEBPS/ch1.xhtml', 'OEBPS/ch2.xhtml'];

  function entry(href: string, label = 'L'): FlatTocEntry {
    return { href, label, depth: 0 };
  }

  it('resolves nav-relative hrefs against OPF-relative spine hrefs', () => {
    const resolved = resolveTocTargets([entry('ch1.xhtml', 'Глава 1'), entry('ch2.xhtml', 'Глава 2')], SPINE);
    expect(resolved.map((e) => e.target)).toEqual(['OEBPS/ch1.xhtml', 'OEBPS/ch2.xhtml']);
  });

  it('preserves the original fragment on the resolved spine path', () => {
    const resolved = resolveTocTargets([entry('ch1.xhtml#sec2')], SPINE);
    expect(resolved[0]?.target).toBe('OEBPS/ch1.xhtml#sec2');
  });

  it('marks blank hrefs and spine misses as unresolvable (explicit error path)', () => {
    const resolved = resolveTocTargets([entry(''), entry('missing.xhtml'), entry('ch1.xhtml')], SPINE);
    expect(resolved.map((e) => e.target)).toEqual([null, null, 'OEBPS/ch1.xhtml']);
  });

  it('does not confuse partial names (segment boundary required)', () => {
    const resolved = resolveTocTargets([entry('1.xhtml')], ['OEBPS/ch1.xhtml']);
    expect(resolved[0]?.target).toBeNull();
  });

  it('matches either side carrying the directory prefix', () => {
    const resolved = resolveTocTargets([entry('OEBPS/ch2.xhtml')], ['ch2.xhtml']);
    expect(resolved[0]?.target).toBe('ch2.xhtml');
  });
});

describe('epubLocation — current chapter from reading position', () => {
  const ENTRIES = resolveTocTargets(
    [
      { href: 'ch1.xhtml', label: 'Глава 1', depth: 0 },
      { href: 'ch1.xhtml#s1', label: 'Раздел 1.1', depth: 1 },
      { href: 'ch2.xhtml', label: 'Глава 2', depth: 0 },
    ],
    ['OEBPS/ch1.xhtml', 'OEBPS/ch2.xhtml'],
  );

  it('matches the live section href (fragment-insensitive)', () => {
    expect(resolveCurrentChapterIndex(ENTRIES, 'OEBPS/ch2.xhtml')).toBe(2);
    expect(resolveCurrentChapterIndex(ENTRIES, 'OEBPS/ch1.xhtml#s9')).toBe(0);
  });

  it('returns null for unknown positions (neutral state, never stale)', () => {
    expect(resolveCurrentChapterIndex(ENTRIES, '')).toBeNull();
    expect(resolveCurrentChapterIndex(ENTRIES, 'OEBPS/cover.xhtml')).toBeNull();
    expect(resolveCurrentChapterIndex([], 'OEBPS/ch1.xhtml')).toBeNull();
  });
});

describe('epubLocation — sequential chapter stepping (nested included)', () => {
  const ENTRIES = resolveTocTargets(
    [
      { href: 'ch1.xhtml', label: 'Глава 1', depth: 0 },
      { href: 'ch1.xhtml#s1', label: 'Раздел 1.1', depth: 1 },
      { href: 'broken.xhtml', label: 'Битая', depth: 0 },
      { href: 'ch2.xhtml', label: 'Глава 2', depth: 0 },
    ],
    ['OEBPS/ch1.xhtml', 'OEBPS/ch2.xhtml'],
  );

  it('steps through nested entries in flat document order', () => {
    expect(chapterNeighborIndex(ENTRIES, 0, 'next')).toBe(1);
    expect(chapterNeighborIndex(ENTRIES, 1, 'prev')).toBe(0);
  });

  it('skips unresolvable entries while stepping', () => {
    expect(chapterNeighborIndex(ENTRIES, 1, 'next')).toBe(3);
    expect(chapterNeighborIndex(ENTRIES, 3, 'prev')).toBe(1);
  });

  it('returns null at the boundaries and for unknown positions', () => {
    expect(chapterNeighborIndex(ENTRIES, 0, 'prev')).toBeNull();
    expect(chapterNeighborIndex(ENTRIES, 3, 'next')).toBeNull();
    expect(chapterNeighborIndex(ENTRIES, null, 'next')).toBeNull();
    expect(chapterNeighborIndex(ENTRIES, 99, 'next')).toBeNull();
    expect(chapterNeighborIndex([], 0, 'next')).toBeNull();
  });
});

describe('epubLocation — spine fallback for degenerate TOCs', () => {
  it('triggers only for 0–1 TOC entries with several spine sections', () => {
    expect(shouldUseSpineFallback(0, 3)).toBe(true);
    expect(shouldUseSpineFallback(1, 3)).toBe(true);
    expect(shouldUseSpineFallback(2, 3)).toBe(false);
    expect(shouldUseSpineFallback(1, 1)).toBe(false);
    expect(shouldUseSpineFallback(0, 0)).toBe(false);
  });

  it('generates one chapter per linear spine section in spine order', () => {
    const fallback = buildSpineFallbackToc([
      { href: 'OEBPS/ch1.xhtml', linear: true },
      { href: 'OEBPS/ch2.xhtml' },
      { href: 'OEBPS/ch3.xhtml#s1', linear: 'yes' },
    ]);
    expect(fallback).toEqual([
      { href: 'OEBPS/ch1.xhtml', label: 'Глава 1', depth: 0 },
      { href: 'OEBPS/ch2.xhtml', label: 'Глава 2', depth: 0 },
      { href: 'OEBPS/ch3.xhtml#s1', label: 'Глава 3', depth: 0 },
    ]);
  });

  it('lists the cover as «Обложка» and numbers chapters from the first content section', () => {
    const fallback = buildSpineFallbackToc([
      { href: 'OEBPS/cover.xhtml', linear: true },
      { href: 'OEBPS/ch1.xhtml', linear: true },
      { href: 'OEBPS/ch2.xhtml', linear: true },
    ]);
    expect(fallback).toEqual([
      { href: 'OEBPS/cover.xhtml', label: 'Обложка', depth: 0 },
      { href: 'OEBPS/ch1.xhtml', label: 'Глава 1', depth: 0 },
      { href: 'OEBPS/ch2.xhtml', label: 'Глава 2', depth: 0 },
    ]);
  });

  it('drops non-linear and nav service pages from the chapter list', () => {
    const fallback = buildSpineFallbackToc([
      { href: 'OEBPS/nav.xhtml', linear: false, properties: ['nav'] },
      { href: 'OEBPS/ch1.xhtml', linear: true },
      { href: 'OEBPS/ch2.xhtml', linear: 'yes' },
    ]);
    expect(fallback.map((entry) => entry.href)).toEqual(['OEBPS/ch1.xhtml', 'OEBPS/ch2.xhtml']);
    expect(fallback.map((entry) => entry.label)).toEqual(['Глава 1', 'Глава 2']);
  });

  it('prefers extracted section titles over the «Глава N» default', () => {
    const fallback = buildSpineFallbackToc(
      [
        { href: 'OEBPS/cover.xhtml', linear: true },
        { href: 'OEBPS/ch1.xhtml', linear: true },
        { href: 'OEBPS/ch2.xhtml', linear: true },
      ],
      'Глава',
      { titles: { 'OEBPS/ch1.xhtml': 'Chapter One: School and Football', 'OEBPS/ch2.xhtml': '  ' } },
    );
    expect(fallback).toEqual([
      { href: 'OEBPS/cover.xhtml', label: 'Обложка', depth: 0 },
      { href: 'OEBPS/ch1.xhtml', label: 'Chapter One: School and Football', depth: 0 },
      { href: 'OEBPS/ch2.xhtml', label: 'Глава 2', depth: 0 },
    ]);
  });

  it('resolves fallback entries against the spine (targets usable for display)', () => {
    const spine = ['OEBPS/cover.xhtml', 'OEBPS/ch1.xhtml', 'OEBPS/ch2.xhtml'];
    const fallback = buildSpineFallbackToc(spine.map((href) => ({ href })));
    const resolved = resolveTocTargets(fallback, spine);
    expect(resolved.map((entry) => entry.target)).toEqual(spine);
    // The toolbar shows «Обложка» on the cover, chapters map to text pages.
    expect(resolveCurrentChapterIndex(resolved, 'OEBPS/cover.xhtml')).toBe(0);
    expect(resolveCurrentChapterIndex(resolved, 'OEBPS/ch1.xhtml')).toBe(1);
    expect(chapterNeighborIndex(resolved, 0, 'next')).toBe(1);
    expect(chapterNeighborIndex(resolved, 1, 'prev')).toBe(0);
  });

  it('returns an empty list for degenerate spine payloads', () => {
    expect(buildSpineFallbackToc([])).toEqual([]);
    expect(buildSpineFallbackToc(null as unknown as [])).toEqual([]);
    expect(buildSpineFallbackToc([{ href: '' }, { href: null }])).toEqual([]);
  });

  it('keeps the raw spine order when classification leaves ≤1 row of several sections', () => {
    const fallback = buildSpineFallbackToc([
      { href: 'OEBPS/s1.xhtml', linear: 'no' },
      { href: 'OEBPS/s2.xhtml', linear: 'no' },
      { href: 'OEBPS/s3.xhtml', linear: 'no' },
    ]);
    expect(fallback.map((entry) => entry.label)).toEqual(['Глава 1', 'Глава 2', 'Глава 3']);
  });
});

describe('epubLocation — spine item classification', () => {
  it('marks covers via manifest properties', () => {
    expect(classifySpineItem({ href: 'OEBPS/p1.xhtml', properties: ['cover-image'] })).toBe('cover');
    expect(classifySpineItem({ href: 'OEBPS/p1.xhtml', properties: ['COVer'] })).toBe('cover');
  });

  it('marks covers via cover/title-page landmarks (either path direction)', () => {
    const landmarks = coverLandmarkHrefs([
      { href: 'cover.xhtml', type: 'cover' },
      { href: 'OEBPS/titlepage.xhtml', type: 'title-page' },
      { href: 'OEBPS/toc.xhtml', type: 'toc' },
    ]);
    expect(landmarks).toEqual(['cover.xhtml', 'OEBPS/titlepage.xhtml']);
    expect(classifySpineItem({ href: 'OEBPS/cover.xhtml' }, landmarks)).toBe('cover');
    expect(classifySpineItem({ href: 'titlepage.xhtml' }, landmarks)).toBe('cover');
    expect(classifySpineItem({ href: 'OEBPS/ch1.xhtml' }, landmarks)).toBe('content');
  });

  it('marks covers via file-name signal (href, id, idref)', () => {
    expect(classifySpineItem({ href: 'OEBPS/cover-image.xhtml' })).toBe('cover');
    expect(classifySpineItem({ href: 'Text/TitlePage.xhtml' })).toBe('cover');
    expect(classifySpineItem({ href: 'OEBPS/copyright.xhtml' })).toBe('cover');
    expect(classifySpineItem({ href: 'OEBPS/ch1.xhtml', idref: 'title_page' })).toBe('cover');
    expect(classifySpineItem({ href: 'OEBPS/ch1.xhtml' })).toBe('content');
  });

  it('cover wins over the non-linear flag; nav and non-linear pages are skipped', () => {
    expect(classifySpineItem({ href: 'OEBPS/cover.xhtml', linear: 'no' })).toBe('cover');
    expect(classifySpineItem({ href: 'OEBPS/cover.xhtml', linear: false })).toBe('cover');
    expect(classifySpineItem({ href: 'OEBPS/nav.xhtml', linear: true, properties: ['nav'] })).toBe(
      'skip',
    );
    expect(classifySpineItem({ href: 'OEBPS/back.xhtml', linear: 'no' })).toBe('skip');
    expect(classifySpineItem(null as unknown as { href: string })).toBe('skip');
  });

  it('ignores malformed landmarks', () => {
    expect(coverLandmarkHrefs(null)).toEqual([]);
    expect(coverLandmarkHrefs([{ href: '', type: 'cover' }, { href: 'x.xhtml' }])).toEqual([]);
  });
});
