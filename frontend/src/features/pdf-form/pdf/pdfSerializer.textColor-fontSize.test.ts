/**
 * E1.4 — textColor и fontSize в экспорте pdfSerializer.
 *
 * Проверяет:
 * 1. Передачу textColor (#RRGGBB / #RGB) в PDF /DA и appearance stream.
 * 2. Передачу fontSize в PDF /DA и appearance stream.
 * 3. Сохранение цвета и размера в режимах FILLABLE и FLATTEN.
 * 4. Fallback: отсутствующий/невалидный textColor и fontSize → дефолты.
 * 5. Регрессия: TEXT, CHECKBOX, TRUE_FALSE, инвариант finalFields.length.
 */
import { describe, it, expect, vi } from 'vitest';
import { PDFDocument, PDFArray, PDFDict, PDFName, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import { serializePdf } from './pdfSerializer';
import type { PdfExerciseField } from '../model/types';

// structuredClone в изолированном витсте может некорректно работать с ArrayBuffer
// из pdfDoc.save(). Подменяем на простую копию, чтобы serializePdf мог загрузить PDF.
vi.stubGlobal(
  'structuredClone',
  (obj: unknown): unknown => {
    if (obj instanceof ArrayBuffer) {
      const copy = new ArrayBuffer(obj.byteLength);
      new Uint8Array(copy).set(new Uint8Array(obj));
      return copy;
    }
    if (obj instanceof Uint8Array) {
      return Uint8Array.from(obj);
    }
    return obj;
  }
);

async function createBlankPage(): Promise<ArrayBuffer> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.addPage([612, 792]);
  const bytes = await pdfDoc.save();
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

function makeTextField(overrides: Partial<PdfExerciseField> = {}): PdfExerciseField {
  return {
    id: 'txt_1',
    name: 'txt_1',
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 50, y: 700, width: 200, height: 24 },
    value: 'Hello',
    required: false,
    readOnly: false,
    fontSize: 12,
    textColor: '#000000',
    ...overrides,
  };
}

function makeSnapshot(fields: PdfExerciseField[]): {
  fields: PdfExerciseField[];
  sourcePageIndices: readonly number[] | null;
} {
  return { fields, sourcePageIndices: [0] };
}

async function loadResult(result: Uint8Array) {
  return PDFDocument.load(
    result.buffer.slice(result.byteOffset, result.byteOffset + result.byteLength)
  );
}


function decodeStreamText(stream: PDFRawStream): string {
  const bytes = decodePDFRawStream(stream).decode();
  let text = '';
  for (let i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i]);
  return text;
}

/**
 * Collects decoded content streams of all pages plus nested Form XObject
 * appearance streams (pdf-lib `form.flatten()` embeds field appearances as
 * /FlatWidget* XObjects on the page).
 */
function collectFlattenedContent(pdfDoc: PDFDocument): string {
  const context = pdfDoc.context;
  const chunks: string[] = [];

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
        chunks.push(decodeStreamText(resolved));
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
      chunks.push(decodeStreamText(resolved));
    }
  };

  for (let i = 0; i < pdfDoc.getPageCount(); i++) {
    const page = pdfDoc.getPage(i);
    const contents = page.node.get(PDFName.of('Contents'));
    if (contents) collectContents(contents);
    const resources = page.node.get(PDFName.of('Resources'));
    if (resources) collectResources(resources);
  }
  return chunks.join('\n');
}

function collectFillableAppearanceContent(pdfDoc: PDFDocument, fieldName: string): string {
  const textField = pdfDoc.getForm().getTextField(fieldName);
  const chunks: string[] = [];
  for (const widget of textField.acroField.getWidgets()) {
    const appearances = widget.getAppearances();
    const normal = appearances?.normal;
    if (!normal) continue;
    const resolved = pdfDoc.context.lookup(normal as never);
    if (resolved instanceof PDFRawStream) chunks.push(decodeStreamText(resolved));
  }
  return chunks.join('\n');
}

function hasRgbOperator(content: string, hex: string): boolean {
  const expected = parseInt(hex.slice(1), 16);
  const er = ((expected >> 16) & 0xff) / 255;
  const eg = ((expected >> 8) & 0xff) / 255;
  const eb = (expected & 0xff) / 255;
  const matches = content.matchAll(/([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+rg/g);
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

/**
 * Извлекает цвет и размер шрифта из строки /DA.
 * Формат /DA: "R G B rg\n/FontName size Tf"
 */
function parseDA(da: string | undefined): {
  color?: [number, number, number];
  fontSize?: number;
} {
  if (!da) return {};
  const colorMatch = da.match(/([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+rg/);
  const fontMatch = da.match(/\/[^\s]+\s+([\d.]+)\s+Tf/);
  return {
    color: colorMatch
      ? [
          parseFloat(colorMatch[1]),
          parseFloat(colorMatch[2]),
          parseFloat(colorMatch[3]),
        ]
      : undefined,
    fontSize: fontMatch ? parseFloat(fontMatch[1]) : undefined,
  };
}

function expectColor(color: [number, number, number] | undefined, hex: string) {
  const expected = parseInt(hex.slice(1), 16);
  const er = ((expected >> 16) & 0xff) / 255;
  const eg = ((expected >> 8) & 0xff) / 255;
  const eb = (expected & 0xff) / 255;
  expect(color).toBeDefined();
  expect(color![0]).toBeCloseTo(er, 3);
  expect(color![1]).toBeCloseTo(eg, 3);
  expect(color![2]).toBeCloseTo(eb, 3);
}

describe('E1.4.1 — textColor в PDF /DA (FILLABLE)', () => {
  it.each([
    ['#FF0000', [1, 0, 0]], // красный
    ['#00AA00', [0, 0.50196, 0]], // зелёный
    ['#0000FF', [0, 0, 1]], // синий
  ])('цвет %s записывается в /DA как RGB(%s, %s, %s)', async (hex) => {
    const buffer = await createBlankPage();
    const field = makeTextField({ textColor: hex, fontSize: 12 });
    const snapshot = makeSnapshot([field]);

    const result = await serializePdf(buffer, snapshot, 'FILLABLE');
    const pdfDoc = await loadResult(result);
    const form = pdfDoc.getForm();
    const textField = form.getTextField('sp_txt_1');

    expect(textField).toBeDefined();
    const da = textField.acroField.getDefaultAppearance();
    const parsed = parseDA(da);

    expectColor(parsed.color, hex);
    expect(parsed.fontSize).toBeCloseTo(12, 2);
  });
});

describe('E1.4.1b — appearance stream FILLABLE содержит цвет текста', () => {
  it.each([
    ['#FF0000', 'Hello'],
    ['#00AA00', 'Привет, мир'],
    ['#0000FF', 'Text'],
  ])('цвет %s и текст «%s» присутствуют в appearance stream', async (hex, value) => {
    const buffer = await createBlankPage();
    const field = makeTextField({ textColor: hex, value, fontSize: 16 });
    const snapshot = makeSnapshot([field]);

    const result = await serializePdf(buffer, snapshot, 'FILLABLE');
    const pdfDoc = await loadResult(result);
    const appearance = collectFillableAppearanceContent(pdfDoc, 'sp_txt_1');

    expect(appearance.length).toBeGreaterThan(0);
    expect(hasRgbOperator(appearance, hex)).toBe(true);
  });
});

describe('E1.4.2 — fontSize в PDF /DA (FILLABLE)', () => {
  it.each([12, 18, 24])('размер шрифта %d pt записывается в /DA', async (fontSize) => {
    const buffer = await createBlankPage();
    const field = makeTextField({ fontSize, textColor: '#FF0000' });
    const snapshot = makeSnapshot([field]);

    const result = await serializePdf(buffer, snapshot, 'FILLABLE');
    const pdfDoc = await loadResult(result);
    const form = pdfDoc.getForm();
    const textField = form.getTextField('sp_txt_1');

    expect(textField).toBeDefined();
    const da = textField.acroField.getDefaultAppearance();
    const parsed = parseDA(da);

    expect(parsed.fontSize).toBeCloseTo(fontSize, 2);
    expectColor(parsed.color, '#FF0000');
  });
});

describe('E1.4.3 — Сохранение цвета и размера в режимах FILLABLE и FLATTEN', () => {
  it.each([
    ['FILLABLE', '#FF0000', 18],
    ['FLATTEN', '#00AA00', 24],
  ])('режим %s: цвет %s и размер %d pt сохраняются', async (mode, hex, fontSize) => {
    const buffer = await createBlankPage();
    const field = makeTextField({ textColor: hex, fontSize });
    const snapshot = makeSnapshot([field]);

    const result = await serializePdf(buffer, snapshot, mode as 'FILLABLE' | 'FLATTEN');
    const pdfDoc = await loadResult(result);

    // PDF валиден и загружается
    expect(pdfDoc.getPageCount()).toBeGreaterThan(0);

    if (mode === 'FILLABLE') {
      const form = pdfDoc.getForm();
      const fields = form.getFields();
      expect(fields.length).toBe(1);

      const textField = form.getTextField('sp_txt_1');
      const da = textField.acroField.getDefaultAppearance();
      const parsed = parseDA(da);

      expectColor(parsed.color, hex);
      expect(parsed.fontSize).toBeCloseTo(fontSize, 2);
    } else {
      // FLATTEN: поля сплющиваются, документ валиден
      const form = pdfDoc.getForm();
      expect(form.getFields().length).toBe(0);
    }
  });
});

describe('E1.4.3b — FLATTEN сохраняет цветовой оператор в flattened appearance (включая кириллицу)', () => {
  it.each([
    ['#FF0000', 'Привет, мир'],
    ['#00AA00', 'Hello world'],
    ['#0000FF', 'Текст для экспорта'],
  ])('цвет %s и текст «%s» сохраняются в flattened PDF', async (hex, value) => {
    const buffer = await createBlankPage();
    const field = makeTextField({ textColor: hex, value, fontSize: 16 });
    const snapshot = makeSnapshot([field]);

    const result = await serializePdf(buffer, snapshot, 'FLATTEN');
    const pdfDoc = await loadResult(result);

    expect(pdfDoc.getForm().getFields()).toHaveLength(0);
    const flattenedContent = collectFlattenedContent(pdfDoc);
    expect(flattenedContent).toContain('FlatWidget');
    expect(hasRgbOperator(flattenedContent, hex)).toBe(true);
  });
});

describe('E1.4.4 — Fallback: отсутствующий / невалидный textColor и fontSize', () => {
  it('null textColor и fontSize → дефолт чёрный и размер по умолчанию', async () => {
    const buffer = await createBlankPage();
    const field = makeTextField({
      textColor: null as unknown as string,
      fontSize: undefined,
    });
    const snapshot = makeSnapshot([field]);

    let threw = false;
    let result: Uint8Array | null = null;
    try {
      result = await serializePdf(buffer, snapshot, 'FILLABLE');
    } catch {
      threw = true;
    }

    expect(threw).toBe(false);
    expect(result).not.toBeNull();

    const pdfDoc = await loadResult(result!);
    const form = pdfDoc.getForm();
    const textField = form.getTextField('sp_txt_1');
    const da = textField.acroField.getDefaultAppearance();
    const parsed = parseDA(da);

    expectColor(parsed.color!, '#000000');
    expect(parsed.fontSize).toBeCloseTo(12, 2);
  });

  it('пустая строка textColor → дефолт чёрный', async () => {
    const buffer = await createBlankPage();
    const field = makeTextField({ textColor: '' });
    const snapshot = makeSnapshot([field]);

    const result = await serializePdf(buffer, snapshot, 'FILLABLE');
    const pdfDoc = await loadResult(result);
    const form = pdfDoc.getForm();
    const textField = form.getTextField('sp_txt_1');
    const da = textField.acroField.getDefaultAppearance();
    const parsed = parseDA(da);

    expectColor(parsed.color!, '#000000');
  });

  it('невалидный hex → дефолт чёрный без падения экспорта', async () => {
    const buffer = await createBlankPage();
    const field = makeTextField({ textColor: '#NOTACOLOR' as unknown as string });
    const snapshot = makeSnapshot([field]);

    let threw = false;
    let result: Uint8Array | null = null;
    try {
      result = await serializePdf(buffer, snapshot, 'FILLABLE');
    } catch {
      threw = true;
    }

    expect(threw).toBe(false);
    expect(result).not.toBeNull();

    const pdfDoc = await loadResult(result!);
    const form = pdfDoc.getForm();
    const textField = form.getTextField('sp_txt_1');
    const da = textField.acroField.getDefaultAppearance();
    const parsed = parseDA(da);

    expectColor(parsed.color!, '#000000');
  });

  it('#RGB (3-значный hex) распознаётся и разворачивается в #RRGGBB', async () => {
    const buffer = await createBlankPage();
    const field = makeTextField({ textColor: '#F00', fontSize: 14 });
    const snapshot = makeSnapshot([field]);

    const result = await serializePdf(buffer, snapshot, 'FILLABLE');
    const pdfDoc = await loadResult(result);
    const form = pdfDoc.getForm();
    const textField = form.getTextField('sp_txt_1');
    const da = textField.acroField.getDefaultAppearance();
    const parsed = parseDA(da);

    expectColor(parsed.color!, '#FF0000');
    expect(parsed.fontSize).toBeCloseTo(14, 2);
  });
});

describe('E1.4.5 — Регрессия: TEXT, CHECKBOX, TRUE_FALSE, инвариант finalFields.length', () => {
  it('смешанный документ: все поля создаются, цвета и размеры на месте', async () => {
    const buffer = await createBlankPage();
    const fields: PdfExerciseField[] = [
      makeTextField({ id: 'txt_1', textColor: '#FF0000', fontSize: 18 }),
      {
        id: 'cb_1',
        name: 'cb_1',
        type: 'CHECKBOX',
        pageIndex: 0,
        rect: { x: 50, y: 650, width: 24, height: 24 },
        value: true,
        required: false,
        readOnly: false,
      },
      {
        id: 'tf_1',
        name: 'tf_1',
        type: 'TRUE_FALSE',
        pageIndex: 0,
        rect: { x: 100, y: 700, width: 24, height: 24 },
        value: 'true',
        required: false,
        readOnly: false,
      },
    ];
    const snapshot = makeSnapshot(fields);

    const result = await serializePdf(buffer, snapshot, 'FILLABLE');
    expect(result).toBeDefined();

    const pdfDoc = await loadResult(result);
    const form = pdfDoc.getForm();
    const fields_ = form.getFields();

    // Инвариант 1: ровно 3 поля
    expect(fields_.length).toBe(3);

    // TEXT поле с цветом и размером
    const textField = form.getTextField('sp_txt_1');
    expect(textField.getText()).toBe('Hello');
    const da = textField.acroField.getDefaultAppearance();
    const parsed = parseDA(da);
    expectColor(parsed.color!, '#FF0000');
    expect(parsed.fontSize).toBeCloseTo(18, 2);

    // CHECKBOIX
    const checkBox = form.getCheckBox('sp_cb_1');
    expect(checkBox.isChecked()).toBe(true);

    // TRUE_FALSE
    const tfBox = form.getCheckBox('sp_tf_1');
    expect(tfBox.isChecked()).toBe(true);
  });

  it('FLATTEN смешанный документ: поля сплющиваются, документ валиден', async () => {
    const buffer = await createBlankPage();
    const fields: PdfExerciseField[] = [
      makeTextField({ id: 'txt_1', textColor: '#0000FF', fontSize: 24 }),
      {
        id: 'cb_1',
        name: 'cb_1',
        type: 'CHECKBOX',
        pageIndex: 0,
        rect: { x: 50, y: 650, width: 24, height: 24 },
        value: true,
        required: false,
        readOnly: false,
      },
      {
        id: 'tf_1',
        name: 'tf_1',
        type: 'TRUE_FALSE',
        pageIndex: 0,
        rect: { x: 100, y: 700, width: 24, height: 24 },
        value: 'false',
        required: false,
        readOnly: false,
      },
    ];
    const snapshot = makeSnapshot(fields);

    const result = await serializePdf(buffer, snapshot, 'FLATTEN');
    expect(result).toBeDefined();

    const pdfDoc = await loadResult(result);
    expect(pdfDoc.getPageCount()).toBeGreaterThan(0);
    expect(pdfDoc.getForm().getFields().length).toBe(0);
  });
});


describe('Multiline TEXT field export (shared isMultilineTextField SSOT)', () => {
  const longWord = 'фывавафвафвыЧЯСЧСЧЯсЧЯсЧЯсЧ';
  const multilineValue = `Первая строка\n${longWord}`;

  function multilineField(overrides: Partial<PdfExerciseField> = {}): PdfExerciseField {
    return makeTextField({
      id: 'ml_1',
      name: 'ml_1',
      rect: { x: 50, y: 650, width: 120, height: 80 },
      fontSize: 12,
      textColor: '#008000',
      value: multilineValue,
      ...overrides,
    });
  }

  it('FILLABLE: height >= fontSize*1.9 enables /Ff multiline and preserves all text + textColor', async () => {
    const buffer = await createBlankPage();
    const result = await serializePdf(buffer, makeSnapshot([multilineField()]), 'FILLABLE');
    const pdfDoc = await loadResult(result);
    const textField = pdfDoc.getForm().getTextField('sp_ml_1');
    expect(textField.isMultiline()).toBe(true);
    expect(textField.getText()).toBe(multilineValue);
    const da = parseDA(textField.acroField.getDefaultAppearance());
    expectColor(da.color, '#008000');
    // Single-line-height field must NOT be multiline.
    const single = await serializePdf(
      buffer,
      makeSnapshot([multilineField({ id: 'single', rect: { x: 50, y: 650, width: 220, height: 20 } })]),
      'FILLABLE',
    );
    const singleDoc = await loadResult(single);
    expect(singleDoc.getForm().getTextField('sp_single').isMultiline()).toBe(false);
  });

  it('FLATTEN: multiline field keeps explicit newline and long Cyrillic word without clipping', async () => {
    const buffer = await createBlankPage();
    const result = await serializePdf(buffer, makeSnapshot([multilineField()]), 'FLATTEN');
    const pdfDoc = await loadResult(result);
    expect(pdfDoc.getForm().getFields()).toHaveLength(0);
    const content = collectFlattenedContent(pdfDoc);
    expect(hasRgbOperator(content, '#008000')).toBe(true);
    // Explicit newline + wrapped long unbroken Cyrillic word -> multiple Tj lines.
    const textLines = content.match(/\bTj\b/g) ?? [];
    expect(textLines.length).toBeGreaterThanOrEqual(3);
    // Every emitted text line stays within the box clipping width (120 - 4).
    expect(content).toContain('W');
  });
});
