import type { Book } from 'epubjs';

/**
 * Honest section titles for the spine fallback (no blind `Глава N`).
 *
 * When the nav TOC is degenerate, a content section's own document is the
 * only title source left: `<title>`, the first `<h1>` / `<h2>`, an element
 * with the chapter-title class, or an `epub:type="chapter"|"title"` / ARIA
 * landmark. Everything here is best-effort — any failure resolves to `null`
 * and the caller keeps the `«Глава N»` default.
 *
 * epub.js 0.3.93 runtime (`src/section.js`): `Section.load()` returns a
 * promise of the section Element (cached after the first load) and stores
 * the parsed XML on `section.document`. The bytes come from the already
 * opened archive — no new network, no credentials, no book JavaScript.
 */

const MAX_SECTION_TITLE_LENGTH = 140;

/** Collapse whitespace, drop empties, cap runaway headings. */
function cleanTitleText(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.replace(/\s+/g, ' ').trim();
  if (text === '') return null;
  if (text.length <= MAX_SECTION_TITLE_LENGTH) return text;
  return `${text.slice(0, MAX_SECTION_TITLE_LENGTH).trimEnd()}…`;
}

/** First non-blank `textContent` among the selectors, in priority order. */
function titleFromDocument(doc: unknown): string | null {
  if (doc == null || typeof doc !== 'object') return null;
  const query = doc as { querySelector?: unknown; getElementsByTagName?: unknown };
  if (typeof query.querySelector !== 'function') return null;
  const querySelector = query.querySelector as (selectors: string) => { textContent?: unknown } | null;
  for (const selectors of ['title', 'h1', 'h2', '.chapter-title']) {
    try {
      const found = querySelector(selectors);
      const title = cleanTitleText(found?.textContent);
      if (title != null) return title;
    } catch {
      /* a selector the parser cannot handle must not kill the fallback */
    }
  }
  // `epub:type` carries a namespace colon — scan attributes instead of
  // building an escaped selector, and accept the ARIA landmark as well.
  try {
    if (typeof query.getElementsByTagName !== 'function') return null;
    const all = query.getElementsByTagName.call(doc, '*') as unknown as ArrayLike<{
      getAttribute?: unknown;
      textContent?: unknown;
    }>;
    const length = typeof all?.length === 'number' ? all.length : 0;
    for (let index = 0; index < length; index += 1) {
      const element = all[index];
      if (element == null || typeof element.getAttribute !== 'function') continue;
      let kind: string | null = null;
      try {
        kind = element.getAttribute('epub:type') ?? element.getAttribute('role');
      } catch {
        kind = null;
      }
      if (kind !== 'chapter' && kind !== 'title') continue;
      const title = cleanTitleText(element.textContent);
      if (title != null) return title;
    }
  } catch {
    /* best-effort only */
  }
  return null;
}

interface LoadableSection {
  load?: unknown;
  document?: unknown;
}

interface SectionBook {
  section?: unknown;
  spine?: { get?: unknown };
}

/**
 * Extract the display title of one spine section (`<title>` → `<h1>` →
 * `<h2>` → `.chapter-title` → `[epub:type]`). Returns `null` when the
 * section cannot be loaded or carries no usable heading.
 */
export async function extractSectionTitle(
  book: Book | null | undefined,
  href: string,
): Promise<string | null> {
  try {
    if (book == null || typeof href !== 'string' || href === '') return null;
    const candidate = book as unknown as SectionBook;
    const getSection =
      typeof candidate.section === 'function'
        ? candidate.section
        : typeof candidate.spine?.get === 'function'
          ? candidate.spine.get
          : null;
    if (getSection == null) return null;
    const section = getSection.call(candidate.spine ?? book, href) as LoadableSection | null;
    if (section == null || typeof section !== 'object' || typeof section.load !== 'function') {
      return null;
    }
    const contents = (await (section.load as () => unknown)()) as {
      ownerDocument?: unknown;
    } | null;
    const doc = section.document ?? contents?.ownerDocument ?? null;
    return titleFromDocument(doc);
  } catch {
    return null;
  }
}
