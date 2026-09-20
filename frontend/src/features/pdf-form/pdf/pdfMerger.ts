import { PDFDocument } from 'pdf-lib';

/**
 * Merges source PDF pages into target PDF (client-side via pdf-lib).
 * Returns merged PDF bytes and new page count.
 * Neither input buffer is mutated.
 */
export async function mergePdfBuffers(
  targetBuffer: ArrayBuffer | Uint8Array,
  sourceBuffer: ArrayBuffer | Uint8Array
): Promise<{ mergedBytes: Uint8Array; mergedPageCount: number; addedPageCount: number }> {
  const targetBytes = targetBuffer instanceof Uint8Array ? targetBuffer : new Uint8Array(targetBuffer);
  const sourceBytes = sourceBuffer instanceof Uint8Array ? sourceBuffer : new Uint8Array(sourceBuffer);

  if (targetBytes.length < 5 || sourceBytes.length < 5) {
    throw new Error('Invalid PDF: file too small');
  }

  // Quick header validation
  const header = String.fromCharCode(...sourceBytes.slice(0, 5));
  if (!header.startsWith('%PDF-')) {
    throw new Error('Selected file is not a valid PDF');
  }

  const targetPdf = await PDFDocument.load(targetBytes.slice(0) as Uint8Array);
  const sourcePdf = await PDFDocument.load(sourceBytes.slice(0) as Uint8Array);

  const addedPageCount = sourcePdf.getPageCount();
  if (addedPageCount === 0) {
    throw new Error('Selected PDF contains no pages');
  }

  const copiedPages = await targetPdf.copyPages(sourcePdf, sourcePdf.getPageIndices());
  copiedPages.forEach((p) => targetPdf.addPage(p));

  const mergedBytes = await targetPdf.save();
  return {
    mergedBytes,
    mergedPageCount: targetPdf.getPageCount(),
    addedPageCount,
  };
}

export async function mergePdfBuffersSelected(
  targetBuffer: ArrayBuffer | Uint8Array,
  sourceBuffer: ArrayBuffer | Uint8Array,
  selectedIndices: number[]
): Promise<{ mergedBytes: Uint8Array; mergedPageCount: number; addedPageCount: number }> {
  const targetBytes = targetBuffer instanceof Uint8Array ? targetBuffer : new Uint8Array(targetBuffer);
  const sourceBytes = sourceBuffer instanceof Uint8Array ? sourceBuffer : new Uint8Array(sourceBuffer);

  if (targetBytes.length < 5 || sourceBytes.length < 5) {
    throw new Error('Invalid PDF: file too small');
  }

  const header = String.fromCharCode(...sourceBytes.slice(0, 5));
  if (!header.startsWith('%PDF-')) {
    throw new Error('Selected file is not a valid PDF');
  }

  const targetPdf = await PDFDocument.load(targetBytes.slice(0) as Uint8Array);
  const sourcePdf = await PDFDocument.load(sourceBytes.slice(0) as Uint8Array);

  const sourcePageCount = sourcePdf.getPageCount();
  if (sourcePageCount === 0) {
    throw new Error('Selected PDF contains no pages');
  }

  if (selectedIndices.length === 0) {
    throw new Error('No pages selected');
  }

  // Validate and normalize selected indices (sorted ascending, unique)
  const normalized = Array.from(new Set(selectedIndices)).sort((a, b) => a - b);
  for (const idx of normalized) {
    if (idx < 0 || idx >= sourcePageCount) {
      throw new Error(`Selected page index out of bounds: ${idx}`);
    }
  }

  const copiedPages = await targetPdf.copyPages(sourcePdf, normalized);
  copiedPages.forEach((p) => targetPdf.addPage(p));

  const mergedBytes = await targetPdf.save();
  return {
    mergedBytes,
    mergedPageCount: targetPdf.getPageCount(),
    addedPageCount: normalized.length,
  };
}
