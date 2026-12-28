/**
 * Visible-page detection for scrollable PDF embeds (no pagination controls).
 *
 * `PdfViewer` renders every logical page in VIEW mode and tags each wrapper
 * with `data-pdf-page-index` (relative logical page index). When a toolbar
 * command needs a target page without an explicit click point (e.g. instant
 * text placement / fallback placement), the page with the largest visible area
 * inside the nearest scroll container is the page the user is actually looking
 * at — never a hardcoded page 0.
 *
 * Returns `null` when no measurable page is visible (e.g. jsdom without layout
 * or the viewer has not mounted pages yet), so callers can fall back to their
 * own logical current-page state.
 */
export function getMostVisiblePageIndex(host: HTMLElement | null): number | null {
  if (!host) return null;
  const pages = Array.from(host.querySelectorAll<HTMLElement>('[data-pdf-page-index]'));
  if (pages.length === 0) return null;

  const viewportRect = findViewportRect(host, pages[0]);
  if (!viewportRect || viewportRect.width <= 0 || viewportRect.height <= 0) return null;

  let bestIndex: number | null = null;
  let bestArea = 0;
  for (const page of pages) {
    const rawIndex = page.dataset.pdfPageIndex;
    if (rawIndex == null) continue;
    const pageIndex = Number(rawIndex);
    if (!Number.isInteger(pageIndex) || pageIndex < 0) continue;
    const rect = page.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    const overlapWidth = Math.max(0, Math.min(rect.right, viewportRect.right) - Math.max(rect.left, viewportRect.left));
    const overlapHeight = Math.max(0, Math.min(rect.bottom, viewportRect.bottom) - Math.max(rect.top, viewportRect.top));
    const visibleArea = overlapWidth * overlapHeight;
    if (visibleArea > bestArea) {
      bestArea = visibleArea;
      bestIndex = pageIndex;
    }
  }
  return bestIndex;
}

function findViewportRect(host: HTMLElement, firstPage: HTMLElement): Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom' | 'width' | 'height'> | null {
  let node: HTMLElement | null = firstPage.parentElement;
  while (node) {
    if (node !== host && node.contains(firstPage)) {
      const style = typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
        ? window.getComputedStyle(node)
        : null;
      const overflowY = style?.overflowY ?? '';
      const overflowX = style?.overflowX ?? '';
      if ((overflowY === 'auto' || overflowY === 'scroll' || overflowX === 'auto' || overflowX === 'scroll') && node.clientHeight > 0) {
        const rect = node.getBoundingClientRect();
        if (rect.width > 0 || rect.height > 0) return rect;
      }
    }
    node = node.parentElement;
  }
  const hostRect = host.getBoundingClientRect();
  if (hostRect.width > 0 && hostRect.height > 0) return hostRect;
  return null;
}
