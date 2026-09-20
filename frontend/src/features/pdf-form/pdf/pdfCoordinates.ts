import type { PageViewport } from 'pdfjs-dist';
import type { PdfRect } from '../model/types';

export interface ViewportBounds {
  width: number;
  height: number;
}

export function pdfRectToDomRect(
  rect: PdfRect,
  viewport: PageViewport
): { left: number; top: number; width: number; height: number } {
  const [domX1, domY1] = viewport.convertToViewportPoint(rect.x, rect.y + rect.height);
  const [domX2, domY2] = viewport.convertToViewportPoint(rect.x + rect.width, rect.y);

  return {
    left: Math.min(domX1, domX2),
    top: Math.min(domY1, domY2),
    width: Math.abs(domX2 - domX1),
    height: Math.abs(domY2 - domY1),
  };
}

export function domRectToPdfRect(
  domRect: { left: number; top: number; width: number; height: number },
  viewport: PageViewport
): PdfRect {
  const [pdfX1, pdfY1] = viewport.convertToPdfPoint(domRect.left, domRect.top);
  const [pdfX2, pdfY2] = viewport.convertToPdfPoint(
    domRect.left + domRect.width,
    domRect.top + domRect.height
  );

  return {
    x: Math.min(pdfX1, pdfX2),
    y: Math.min(pdfY1, pdfY2),
    width: Math.abs(pdfX2 - pdfX1),
    height: Math.abs(pdfY2 - pdfY1),
  };
}

export function clampRectToPage(
  rect: PdfRect,
  pageWidth: number,
  pageHeight: number,
  minSize: number = 20
): PdfRect {
  let { x, y, width, height } = rect;
  width = Math.max(width, minSize);
  height = Math.max(height, minSize);
  x = Math.max(0, Math.min(x, pageWidth - width));
  y = Math.max(0, Math.min(y, pageHeight - height));
  return { x, y, width, height };
}

export function getPageDimensions(viewport: PageViewport): ViewportBounds {
  return {
    width: viewport.width,
    height: viewport.height,
  };
}

export function pdfPageDimensions(viewport: PageViewport): ViewportBounds {
  return {
    width: viewport.width / viewport.scale,
    height: viewport.height / viewport.scale,
  };
}

export function domDragToPdfRect(
  domStart: { x: number; y: number },
  domCurrent: { x: number; y: number },
  viewport: PageViewport,
  fieldOffsetPdf: { x: number; y: number }
): PdfRect {
  const [pdfX1, pdfY1] = viewport.convertToPdfPoint(domStart.x, domStart.y);
  const [pdfX2, pdfY2] = viewport.convertToPdfPoint(domCurrent.x, domCurrent.y);
  return {
    x: pdfX2 - fieldOffsetPdf.x,
    y: pdfY2 - fieldOffsetPdf.y,
    width: Math.abs(pdfX2 - pdfX1),
    height: Math.abs(pdfY2 - pdfY1),
  };
}

export function domMoveToPdfRect(
  startPdfRect: PdfRect,
  dxDom: number,
  dyDom: number,
  viewport: PageViewport
): PdfRect {
  const [startDomX, startDomY] = viewport.convertToViewportPoint(
    startPdfRect.x,
    startPdfRect.y + startPdfRect.height
  );

  const [newPdfX, newPdfTopY] = viewport.convertToPdfPoint(
    startDomX + dxDom,
    startDomY + dyDom
  );

  return {
    x: newPdfX,
    y: newPdfTopY - startPdfRect.height,
    width: startPdfRect.width,
    height: startPdfRect.height,
  };
}

export function domResizeToPdfRect(
  startDomRect: { left: number; top: number; width: number; height: number },
  dx: number,
  dy: number,
  handle: string,
  viewport: PageViewport,
  minSizeDom: number = 20
): PdfRect {
  let { left, top, width, height } = startDomRect;
  const right = left + width;
  const bottom = top + height;

  if (handle.includes('e')) {
    width = Math.max(minSizeDom, width + dx);
  } else if (handle.includes('w')) {
    const rawLeft = left + dx;
    const maxLeft = right - minSizeDom;
    left = Math.min(rawLeft, maxLeft);
    width = right - left;
  }

  if (handle.includes('s')) {
    height = Math.max(minSizeDom, height + dy);
  } else if (handle.includes('n')) {
    const rawTop = top + dy;
    const maxTop = bottom - minSizeDom;
    top = Math.min(rawTop, maxTop);
    height = bottom - top;
  }

  return domRectToPdfRect({ left, top, width, height }, viewport);
}
