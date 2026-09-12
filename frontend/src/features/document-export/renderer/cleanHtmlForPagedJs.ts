/**
 * cleanHtmlForPagedJs — Removes empty nodes that cause layout issues in Paged.js.
 *
 * Rich-text editors often leave behind:
 * - <p><br></p> (empty paragraphs with line break)
 * - <p></p> (completely empty paragraphs)
 * - <div><br></div> (empty divs with line break)
 * - Whitespace-only text nodes
 * - Consecutive empty elements at the start of content
 *
 * These empty nodes take up physical height in Paged.js multi-column layout,
 * causing content to shift down on the first page.
 *
 * Usage: Call before passing HTML to Paged.js (in htmlRenderer or DocumentPreview).
 */

/** Matches empty paragraphs: <p><br></p>, <p></p>, <p> </p>, <p>&nbsp;</p> */
const EMPTY_PARAGRAPH_RE = /<p[^>]*>\s*(?:<br\s*\/?>|&nbsp;|\s)*<\/p>/gi;

/** Matches empty divs WITHOUT class names: <div><br></div>, <div></div> */
const EMPTY_DIV_NO_CLASS_RE = /<div(?:\s+(?!class=)[^>]*)?>\s*(?:<br\s*\/?>|\s)*<\/div>/gi;

/** Matches empty spans WITHOUT class names: <span><br></span>, <span></span> */
const EMPTY_SPAN_NO_CLASS_RE = /<span(?!\s+class=)[^>]*>\s*(?:<br\s*\/?>|&nbsp;|\s)*<\/span>/gi;

/** Matches standalone <br> tags at the start of content */
const LEADING_BR_RE = /^\s*(?:<br\s*\/?>\s*)+/i;

/** Matches trailing <br> tags at the end of content */
const TRAILING_BR_RE = /(?:<br\s*\/?>\s*)+\s*$/i;

/**
 * Remove empty nodes from HTML string.
 *
 * This is a regex-based approach that works on the serialized HTML string.
 * For DOM-based cleaning, use cleanHtmlNodes() instead.
 *
 * @param html - Raw HTML string from the editor
 * @returns Cleaned HTML with empty nodes removed
 */
export function cleanHtmlForPagedJs(html: string): string {
  let cleaned = html;

  // Step 1: Remove empty paragraphs and divs (multiple passes for nested empties)
  // NOTE: Only remove elements WITHOUT class names — classed elements are structural
  for (let i = 0; i < 5; i++) {
    const before = cleaned;
    cleaned = cleaned.replace(EMPTY_PARAGRAPH_RE, '');
    cleaned = cleaned.replace(EMPTY_DIV_NO_CLASS_RE, '');
    cleaned = cleaned.replace(EMPTY_SPAN_NO_CLASS_RE, '');
    if (cleaned === before) break;
  }

  // Step 2: Remove leading <br> tags (they create empty space at top)
  cleaned = cleaned.replace(LEADING_BR_RE, '');

  // Step 3: Remove trailing <br> tags
  cleaned = cleaned.replace(TRAILING_BR_RE, '');

  // Step 4: Collapse multiple whitespace/newlines into single space
  cleaned = cleaned.replace(/\n\s*\n/g, '\n');

  return cleaned.trim();
}

/**
 * Clean empty nodes from a DOM tree.
 *
 * Use this when you have access to a Document/Element (e.g., inside the iframe).
 * More reliable than regex-based cleaning because it understands the DOM structure.
 *
 * @param root - The root element to clean (e.g., .export-root or <article>)
 */
export function cleanEmptyDomNodes(root: Element): void {
  // Remove empty paragraphs: <p><br></p>, <p></p>, <p> </p>
  const emptyParagraphs = root.querySelectorAll('p');
  emptyParagraphs.forEach((p) => {
    const text = p.textContent?.trim() ?? '';
    const hasOnlyBr = p.innerHTML.trim().match(/^(<br\s*\/?>|\s)*$/i);
    if (text === '' || hasOnlyBr) {
      p.remove();
    }
  });

  // Remove empty divs (but not divs with class names that might be structural)
  const emptyDivs = root.querySelectorAll('div');
  emptyDivs.forEach((div) => {
    const text = div.textContent?.trim() ?? '';
    const hasOnlyBr = div.innerHTML.trim().match(/^(<br\s*\/?>|\s)*$/i);
    const hasClass = div.classList.length > 0;
    if ((text === '' || hasOnlyBr) && !hasClass) {
      div.remove();
    }
  });

  // Remove leading <br> from the first child
  const firstChild = root.firstElementChild;
  if (firstChild && firstChild.tagName === 'BR') {
    firstChild.remove();
  }
}

/**
 * Remove empty leading nodes from the beginning of an article/document.
 *
 * This specifically targets the problem where rich-text editors leave
 * empty paragraphs at the start of the document, causing the title
 * to appear lower on the page.
 *
 * @param article - The <article> element containing document content
 */
export function cleanLeadingEmptyNodes(article: Element): void {
  const children = Array.from(article.children);

  for (const child of children) {
    const text = child.textContent?.trim() ?? '';
    const isBrOnly = child.innerHTML?.trim().match(/^(<br\s*\/?>|\s)*$/i);

    if (text === '' || isBrOnly) {
      child.remove();
    } else {
      // Stop at the first non-empty element (the title or first real content)
      break;
    }
  }
}
