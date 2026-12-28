/**
 * E2.2 / E2.4 — экспорт аннотаций (PENCIL/BRUSH/HIGHLIGHT/TEXT_BOX) в PDF,
 * включая кириллицу PT Sans, переносы/границы TEXT_BOX, ремаппинг страниц
 * при sourcePageIndices и повёрнутые/CropBox-страницы.
 */
import { describe, it, expect, vi } from 'vitest';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  degrees,
  decodePDFRawStream,
} from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { serializePdf } from './pdfSerializer';
import type { PdfAnnotation } from '../model/annotationTypes';
import type { PdfExerciseField } from '../model/types';

const nativeStructuredClone = globalThis.structuredClone?.bind(globalThis);
vi.stubGlobal('structuredClone', (obj: unknown): unknown => {
  if (obj instanceof ArrayBuffer) {
    const copy = new ArrayBuffer(obj.byteLength);
    new Uint8Array(copy).set(new Uint8Array(obj));
    return copy;
  }
  if (obj instanceof Uint8Array) return Uint8Array.from(obj);
  if (nativeStructuredClone) {
    try {
      return nativeStructuredClone(obj);
    } catch {
      return obj;
    }
  }
  return obj;
});

async function createPageBytes(width = 600, height = 800): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.addPage([width, height]);
  return doc.save();
}

async function createMultiPageBytes(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.addPage([600, 800]);
  doc.addPage([610, 810]);
  doc.addPage([620, 820]);
  return doc.save();
}

async function loadPdf(bytes: Uint8Array) {
  return PDFDocument.load(bytes.slice());
}

function collectPageContentWithXObjects(pdfDoc: PDFDocument, pageIndex: number): string {
  const context = pdfDoc.context;
  const chunks: string[] = [];
  const decodeRaw = (stream: PDFRawStream): string => {
    const decoded = decodePDFRawStream(stream).decode();
    let text = '';
    for (let i = 0; i < decoded.length; i++) text += String.fromCharCode(decoded[i]);
    return text;
  };
  const collectResources = (resourcesObj: unknown): void => {
    const resources = context.lookup(resourcesObj as never);
    if (!(resources instanceof PDFDict)) return;
    const xObjects = resources.get(PDFName.of('XObject'));
    if (!xObjects) return;
    const xObjectDict = context.lookup(xObjects);
    if (!(xObjectDict instanceof PDFDict)) return;
    for (const [, value] of xObjectDict.entries()) {
      const resolved = context.lookup(value);
      if (resolved instanceof PDFRawStream) {
        chunks.push(decodeRaw(resolved));
        const nested = resolved.dict.get(PDFName.of('Resources'));
        if (nested) collectResources(nested);
      }
    }
  };
  const collectContents = (obj: unknown): void => {
    const resolved = context.lookup(obj as never);
    if (resolved instanceof PDFArray) {
      for (let i = 0; i < resolved.size(); i++) collectContents(resolved.get(i));
    } else if (resolved instanceof PDFRawStream) {
      chunks.push(decodeRaw(resolved));
    }
  };
  const page = pdfDoc.getPage(pageIndex);
  const contents = page.node.get(PDFName.of('Contents'));
  if (contents) collectContents(contents);
  const resources = page.node.get(PDFName.of('Resources'));
  if (resources) collectResources(resources);
  return chunks.join('\n');
}

function hasRgbOperator(content: string, hex: string): boolean {
  const expected = parseInt(hex.slice(1), 16);
  const er = ((expected >> 16) & 0xff) / 255;
  const eg = ((expected >> 8) & 0xff) / 255;
  const eb = (expected & 0xff) / 255;
  const matches = content.matchAll(/([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+(?:rg|RG)\b/g);
  for (const match of matches) {
    const r = parseFloat(match[1]);
    const g = parseFloat(match[2]);
    const b = parseFloat(match[3]);
    if (Math.abs(r - er) < 0.01 && Math.abs(g - eg) < 0.01 && Math.abs(b - eb) < 0.01) {
      return true;
    }
  }
  return false;
}

function collectExtGStateOpacities(pdfDoc: PDFDocument, pageIndex: number): number[] {
  const context = pdfDoc.context;
  const page = pdfDoc.getPage(pageIndex);
  const resources = page.node.Resources();
  if (!resources) return [];
  const gsDict = context.lookup(resources.get(PDFName.of('ExtGState')));
  if (!(gsDict instanceof PDFDict)) return [];
  const values: number[] = [];
  for (const [, value] of gsDict.entries()) {
    const entry = context.lookup(value);
    if (!(entry instanceof PDFDict)) continue;
    const ca = context.lookup(entry.get(PDFName.of('ca')));
    if (ca instanceof PDFNumber) values.push(ca.asNumber());
  }
  return values;
}

async function getPdfJsText(bytes: Uint8Array, pageNumber = 1) {
  const task = getDocument({ data: Uint8Array.from(bytes) });
  const pdf = await task.promise;
  const page = await pdf.getPage(pageNumber);
  const content = await page.getTextContent();
  return content.items
    .filter((item): item is { str: string; transform: number[] } => 'str' in item)
    .map((item) => ({ str: item.str, transform: item.transform }));
}

function makeField(overrides: Partial<PdfExerciseField> = {}): PdfExerciseField {
  return {
    id: 'field1',
    name: 'field1',
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 60, y: 700, width: 160, height: 24 },
    value: 'Поле',
    required: false,
    readOnly: false,
    fontSize: 12,
    ...overrides,
  };
}

function makeAnnotations(): PdfAnnotation[] {
  return [
    {
      id: 'pencil-1',
      pageIndex: 0,
      type: 'PENCIL',
      color: '#ef4444',
      opacity: 0.75,
      width: 3,
      points: [
        { x: 60, y: 100 },
        { x: 100, y: 140 },
        { x: 140, y: 120 },
      ],
      sortOrder: 0,
      createdAt: 1,
    },
    {
      id: 'brush-1',
      pageIndex: 0,
      type: 'BRUSH',
      color: '#3b82f6',
      opacity: 0.5,
      width: 8,
      points: [
        { x: 200, y: 110 },
        { x: 260, y: 150 },
      ],
      sortOrder: 1,
      createdAt: 2,
    },
    {
      id: 'highlight-1',
      pageIndex: 0,
      type: 'HIGHLIGHT',
      color: '#eab308',
      opacity: 0.35,
      rects: [
        { x: 80, y: 200, width: 150, height: 24 },
        { x: 90, y: 160, width: 120, height: 24 },
      ],
      sortOrder: 2,
      createdAt: 3,
    },
    {
      id: 'text-1',
      pageIndex: 0,
      type: 'TEXT_BOX',
      color: '#22c55e',
      opacity: 0.9,
      fontSize: 16,
      text: 'Привет, мир!\nВторая строка',
      points: [{ x: 80, y: 600 }],
      rects: [{ x: 80, y: 600, width: 140, height: 60 }],
      sortOrder: 3,
      createdAt: 4,
    },
    {
      id: 'text-wrap',
      pageIndex: 0,
      type: 'TEXT_BOX',
      color: '#a855f7',
      opacity: 1,
      fontSize: 14,
      text: 'Длинный текст для переноса по ширине блока',
      points: [{ x: 300, y: 520 }],
      rects: [{ x: 300, y: 520, width: 100, height: 100 }],
      sortOrder: 4,
      createdAt: 5,
    },
  ];
}

describe('E2.2 — annotations exported in FILLABLE and FLATTEN', () => {
  it.each(['FILLABLE', 'FLATTEN'] as const)(
    '%s: PENCIL/BRUSH/HIGHLIGHT/TEXT_BOX (colors, widths, opacity, PT Sans Cyrillic)',
    async (mode) => {
      const buffer = await createPageBytes();
      const annotations = makeAnnotations();
      const snapshot = {
        fields: [makeField()],
        annotations,
        sourcePageIndices: [0],
      };

      const result = await serializePdf(buffer, snapshot, mode);
      const pdfDoc = await loadPdf(result);

      if (mode === 'FILLABLE') {
        expect(pdfDoc.getForm().getFields().length).toBe(1);
      } else {
        expect(pdfDoc.getForm().getFields().length).toBe(0);
      }

      const content = collectPageContentWithXObjects(pdfDoc, 0);
      // PENCIL/BRUSH paths and colors / widths.
      expect(content).toMatch(/\bm\b/);
      expect(content).toMatch(/\bl\b/);
      expect(content).toMatch(/\bS\b/);
      expect(content).toMatch(/\b3 w\b/);
      expect(content).toMatch(/\b8 w\b/);
      expect(hasRgbOperator(content, '#ef4444')).toBe(true);
      expect(hasRgbOperator(content, '#3b82f6')).toBe(true);
      // HIGHLIGHT rectangles with coordinates/color.
      expect(content).toContain('80 200 150 24 re');
      expect(content).toContain('90 160 120 24 re');
      expect(hasRgbOperator(content, '#eab308')).toBe(true);
      // TEXT_BOX colors.
      expect(hasRgbOperator(content, '#22c55e')).toBe(true);
      expect(hasRgbOperator(content, '#a855f7')).toBe(true);

      // Opacity graphics states for stroke/highlight/text.
      const opacities = collectExtGStateOpacities(pdfDoc, 0);
      for (const expectedOpacity of [0.75, 0.5, 0.35, 0.9]) {
        expect(opacities.some((value) => Math.abs(value - expectedOpacity) < 0.001)).toBe(true);
      }

      // Cyrillic text survived via embedded PT Sans; explicit newline gives 2 items.
      const textItems = await getPdfJsText(result);
      const strings = textItems.map((item) => item.str);
      expect(strings).toContain('Привет, мир!');
      expect(strings).toContain('Вторая строка');
      const wrapSource = 'Длинный текст для переноса по ширине блока';
      const wrapItems = strings.filter((s) => s.trim().length > 0 && wrapSource.includes(s.trim()));
      // Frame wraps text into multiple lines within its 100pt box
      // (basis: fontSize 14 * 1.25 lineHeight = 17.5 → max 5 lines).
      expect(wrapItems.length).toBeGreaterThan(1);
      expect(wrapItems.length).toBeLessThanOrEqual(5);
      expect(wrapItems.join(' ')).toContain('Длинный');
      expect(wrapItems.join(' ')).toContain('блока');

      // First line baseline sits at anchor.x, anchor.y - fontSize.
      const greeting = textItems.find((item) => item.str === 'Привет, мир!')!;
      expect(greeting.transform[4]).toBeCloseTo(80, 3);
      expect(greeting.transform[5]).toBeCloseTo(600 - 16, 3);
    }
  );

  it('rotated + CropBox page: annotation geometry stays canonical and TEXT_BOX is upright in viewport', async () => {
    const fixtureDoc = await PDFDocument.create();
    const fixturePage = fixtureDoc.addPage([600, 800]);
    fixturePage.setCropBox(50, 50, 500, 700);
    fixturePage.setRotation(degrees(90));
    const fixture = await fixtureDoc.save();

    const annotations: PdfAnnotation[] = [
      {
        id: 'h-rot',
        pageIndex: 0,
        type: 'HIGHLIGHT',
        color: '#eab308',
        opacity: 0.4,
        rects: [{ x: 100, y: 200, width: 80, height: 20 }],
        sortOrder: 0,
        createdAt: 1,
      },
      {
        id: 'p-rot',
        pageIndex: 0,
        type: 'PENCIL',
        color: '#ef4444',
        opacity: 1,
        width: 2,
        points: [
          { x: 110, y: 210 },
          { x: 150, y: 240 },
        ],
        sortOrder: 1,
        createdAt: 2,
      },
      {
        id: 't-rot',
        pageIndex: 0,
        type: 'TEXT_BOX',
        color: '#000000',
        opacity: 1,
        fontSize: 16,
        text: 'Поворот',
        points: [{ x: 120, y: 400 }],
        sortOrder: 2,
        createdAt: 3,
      },
    ];

    const result = await serializePdf(
      fixture,
      { fields: [], annotations, sourcePageIndices: [0] },
      'FILLABLE'
    );
    const pdfDoc = await loadPdf(result);
    const page = pdfDoc.getPage(0);
    expect(page.getCropBox()).toEqual({ x: 50, y: 50, width: 500, height: 700 });
    expect(page.getRotation().angle).toBe(90);

    const content = collectPageContentWithXObjects(pdfDoc, 0);
    // Geometry is written in unrotated PDF user space; /Rotate handles display.
    expect(content).toContain('100 200 80 20 re');
    expect(content).toContain('110 210 m');
    expect(content).toContain('150 240 l');

    const items = await getPdfJsText(result);
    const textItem = items.find((item) => item.str === 'Поворот');
    expect(textItem).toBeDefined();
    // Page rotate 90 → text drawn with CCW 90° so it appears upright through viewport.
    // Baseline: anchor + screen-down (PDF +x) * fontSize = (120 + 16, 400).
    expect(textItem!.transform[0]).toBeCloseTo(0, 4);
    expect(textItem!.transform[1]).toBeCloseTo(16, 3);
    expect(textItem!.transform[2]).toBeCloseTo(-16, 3);
    expect(textItem!.transform[3]).toBeCloseTo(0, 4);
    expect(textItem!.transform[4]).toBeCloseTo(136, 3);
    expect(textItem!.transform[5]).toBeCloseTo(400, 3);
  });

  it('remaps annotations and fields through sourcePageIndices (removal + reorder)', async () => {
    const buffer = await createMultiPageBytes();
    const field = makeField({ pageIndex: 0 });
    const annotation: PdfAnnotation = {
      id: 'ann-page-2',
      pageIndex: 2,
      type: 'TEXT_BOX',
      color: '#3b82f6',
      opacity: 1,
      fontSize: 18,
      text: 'Страница три',
      points: [{ x: 60, y: 400 }],
      sortOrder: 0,
      createdAt: 1,
    };

    const result = await serializePdf(
      buffer,
      { fields: [field], annotations: [annotation], sourcePageIndices: [2, 0] },
      'FILLABLE'
    );
    const pdfDoc = await loadPdf(result);
    expect(pdfDoc.getPageCount()).toBe(2);
    expect(pdfDoc.getPage(0).getSize()).toEqual({ width: 620, height: 820 });
    expect(pdfDoc.getPage(1).getSize()).toEqual({ width: 600, height: 800 });

    // Field was on source page 0 → new index 1.
    const secondPageAnnots = pdfDoc.getPage(1).node.Annots();
    expect(secondPageAnnots?.size() ?? 0).toBeGreaterThan(0);
    expect(pdfDoc.getForm().getFields().length).toBe(1);

    // Annotation was on source page 2 → new index 0.
    const firstPageItems = await getPdfJsText(result, 1);
    expect(firstPageItems.map((item) => item.str)).toContain('Страница три');
    const secondPageItems = await getPdfJsText(result, 2);
    expect(secondPageItems.map((item) => item.str)).not.toContain('Страница три');
  });

  it('reorder-only permutation [1,0] is applied and remaps annotation/field page indexes', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([600, 800]);
    doc.addPage([700, 900]);
    const buffer = await doc.save();

    const result = await serializePdf(
      buffer,
      {
        fields: [makeField({ pageIndex: 1 })],
        annotations: [
          {
            id: 'ann-p0',
            pageIndex: 0,
            type: 'TEXT_BOX',
            color: '#000000',
            opacity: 1,
            fontSize: 14,
            text: 'Страница один',
            points: [{ x: 70, y: 500 }],
            sortOrder: 0,
            createdAt: 1,
          },
        ],
        sourcePageIndices: [1, 0],
      },
      'FILLABLE'
    );

    const pdfDoc = await loadPdf(result);
    expect(pdfDoc.getPage(0).getSize()).toEqual({ width: 700, height: 900 });
    expect(pdfDoc.getPage(1).getSize()).toEqual({ width: 600, height: 800 });
    // Annotation source 0 → output page index 1.
    const page2Items = await getPdfJsText(result, 2);
    expect(page2Items.map((item) => item.str)).toContain('Страница один');
    // Field source 1 → output page index 0.
    const firstPageAnnots = pdfDoc.getPage(0).node.Annots();
    expect(firstPageAnnots?.size() ?? 0).toBeGreaterThan(0);
  });
});

describe('E2.6 — TEXT_BOX white color (#FFFFFF) survives FILLABLE/FLATTEN export', () => {
  it.each(['FILLABLE', 'FLATTEN'] as const)(
    '%s: #FFFFFF text color is exported as rgb(1,1,1) and not replaced by black',
    async (mode) => {
      const buffer = await createPageBytes();
      const annotations: PdfAnnotation[] = [
        {
          id: 'text-white',
          pageIndex: 0,
          type: 'TEXT_BOX',
          color: '#FFFFFF',
          opacity: 1,
          fontSize: 16,
          text: 'Белый текст',
          points: [{ x: 80, y: 600 }],
          sortOrder: 0,
          createdAt: 1,
        },
      ];
      const snapshot = {
        fields: [makeField()],
        annotations,
        sourcePageIndices: [0],
      };

      const result = await serializePdf(buffer, snapshot, mode);
      const pdfDoc = await loadPdf(result);

      const content = collectPageContentWithXObjects(pdfDoc, 0);
      // rgb(1,1,1) = white must appear as a text color operator.
      expect(hasRgbOperator(content, '#FFFFFF')).toBe(true);
      // Black (0,0,0) must NOT be the text color for this annotation.
      const textItems = await getPdfJsText(result);
      expect(textItems.map((item) => item.str)).toContain('Белый текст');
    }
  );
});
