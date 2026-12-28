import { describe, it, expect } from 'vitest';
import { PDFDocument, degrees } from 'pdf-lib';
import {
  extractPdfPageGeometry,
  extractPdfPageGeometryFromBytes,
} from './pdfPageGeometry';

describe('extractPdfPageGeometry (pdf.js proxy)', () => {
  it('extracts non-zero CropBox offset and rotation 90/270 per page', async () => {
    const pages = [
      { view: [50, 50, 550, 750], rotate: 90 },
      { view: [0, 0, 612, 792], rotate: 270 },
      { view: [10, 20, 310, 520], rotate: 0 },
    ];
    const geometry = await extractPdfPageGeometry({
      numPages: pages.length,
      getPage: async (n: number) => pages[n - 1],
    });
    expect(geometry).toEqual([
      {
        pageIndex: 0, widthPt: 500, heightPt: 700, rotation: 90,
        cropBoxX: 50, cropBoxY: 50, cropBoxWidth: 500, cropBoxHeight: 700,
      },
      {
        pageIndex: 1, widthPt: 612, heightPt: 792, rotation: 270,
        cropBoxX: 0, cropBoxY: 0, cropBoxWidth: 612, cropBoxHeight: 792,
      },
      {
        pageIndex: 2, widthPt: 300, heightPt: 500, rotation: 0,
        cropBoxX: 10, cropBoxY: 20, cropBoxWidth: 300, cropBoxHeight: 500,
      },
    ]);
  });

  it('rejects malformed page view bounds', async () => {
    await expect(extractPdfPageGeometry({
      numPages: 1,
      getPage: async () => ({ view: [0, 0, 0, 100], rotate: 0 }),
    })).rejects.toThrow('Invalid PDF page bounds');
    await expect(extractPdfPageGeometry({
      numPages: 1,
      getPage: async () => ({ rotate: 0 }),
    })).rejects.toThrow('Invalid PDF page view');
  });
});

describe('extractPdfPageGeometryFromBytes (pdf-lib fallback for add pages)', () => {
  it('extracts CropBox dimensions/offset and rotation from PDF bytes', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    page.setCropBox(50, 50, 500, 700);
    page.setRotation(degrees(90));
    const bytes = await doc.save();

    const geometry = await extractPdfPageGeometryFromBytes(bytes);
    expect(geometry).toHaveLength(1);
    expect(geometry[0]).toMatchObject({
      pageIndex: 0,
      rotation: 90,
      cropBoxX: 50,
      cropBoxY: 50,
      widthPt: 500,
      heightPt: 700,
      cropBoxWidth: 500,
      cropBoxHeight: 700,
    });
  });
});
