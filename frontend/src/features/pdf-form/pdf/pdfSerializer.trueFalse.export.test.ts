/**
 * E1.3 — Поддержка TRUE_FALSE в экспорте pdfSerializer (FILLABLE + FLATTEN).
 *
 * Проверяет, что поле типа TRUE_FALSE (единый переключатель в одном rect,
 * см. TrueFalseSelector / PdfFieldWidget) корректно экспортируется в оба
 * режима: FILLABLE (PDFCheckBox) и FLATTEN (form.flatten() не падает, поля
 * сплющиваются).
 *
 * Тесты загружают результирующий PDF обратно через PDFDocument.load(...),
 * а не просто проверяют «не упало».
 */
import { describe, it, expect, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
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

function makeField(overrides: Partial<PdfExerciseField> = {}): PdfExerciseField {
  return {
    id: 'tf_1',
    name: 'tf_1',
    type: 'TRUE_FALSE',
    pageIndex: 0,
    rect: { x: 100, y: 700, width: 24, height: 24 },
    value: '',
    required: false,
    readOnly: false,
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

describe('E1.3 — Экспорт TRUE_FALSE (FILLABLE)', () => {
  it.each([
    ['', false],
    ['true', true],
    ['false', false],
    ['T', true],
    ['F', false],
  ])('value=%s → PDFCheckBox sp_tf_1, checked=%s', async (rawValue, expectedChecked) => {
    const buffer = await createBlankPage();
    const snapshot = makeSnapshot([makeField({ value: rawValue })]);

    let threw = false;
    let errMessage: string | null = null;
    let result: Uint8Array | null = null;
    try {
      result = await serializePdf(buffer, snapshot, 'FILLABLE');
    } catch (_err) {
      threw = true;
      errMessage = _err instanceof Error ? _err.message : String(_err);
    }

    expect(threw).toBe(false);
    expect(errMessage).toBeNull();
    expect(result).not.toBeNull();

    const pdfDoc = await loadResult(result!);
    const form = pdfDoc.getForm();
    const fields = form.getFields();
    // Invariant 1: ровно одно AcroForm-поле
    expect(fields.length).toBe(1);

    const checkBox = form.getCheckBox('sp_tf_1');
    expect(checkBox).toBeDefined();
    expect(checkBox.getName()).toBe('sp_tf_1');
    expect(checkBox.isChecked()).toBe(expectedChecked);
  });

  it('readOnly TRUE_FALSE экспортируется в FILLABLE как readOnly-поле', async () => {
    const buffer = await createBlankPage();
    const snapshot = makeSnapshot([makeField({ value: 'true', readOnly: true })]);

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
    const checkBox = form.getCheckBox('sp_tf_1');
    expect(checkBox.isReadOnly()).toBe(true);
    expect(checkBox.isChecked()).toBe(true);
  });
});

describe('E1.3 — Экспорт TRUE_FALSE (FLATTEN)', () => {
  it.each(['', 'true', 'false'])('value=%s → flatten не падает, поля сплющиваются', async (rawValue) => {
    const buffer = await createBlankPage();
    const snapshot = makeSnapshot([makeField({ value: rawValue })]);

    let threw = false;
    let errMessage: string | null = null;
    let result: Uint8Array | null = null;
    try {
      result = await serializePdf(buffer, snapshot, 'FLATTEN');
    } catch (_err) {
      threw = true;
      errMessage = _err instanceof Error ? _err.message : String(_err);
    }

    expect(threw).toBe(false);
    expect(errMessage).toBeNull();
    expect(result).not.toBeNull();

    const pdfDoc = await loadResult(result!);
    // Результат — валидный PDF, AcroForm-поля сплющены
    expect(pdfDoc.getForm().getFields().length).toBe(0);
    // Страница сохранилась
    expect(pdfDoc.getPageCount()).toBeGreaterThan(0);
  });
});

describe('E1.3 — Смешанный документ (TEXT + CHECKBOX + TRUE_FALSE)', () => {
  function mixedSnapshot(): {
    fields: PdfExerciseField[];
    sourcePageIndices: readonly number[] | null;
  } {
    return makeSnapshot([
      {
        id: 'txt_1',
        name: 'txt_1',
        type: 'TEXT',
        pageIndex: 0,
        rect: { x: 50, y: 700, width: 200, height: 24 },
        value: 'Hello',
        required: false,
        readOnly: false,
        fontSize: 12,
      },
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
      makeField({ id: 'tf_1', value: 'true' }),
    ]);
  }

  it.each([['FILLABLE'], ['FLATTEN']])('режим %s — invariant 1 соблюдён, все 3 поля созданы', async (mode) => {
    const buffer = await createBlankPage();
    const snapshot = mixedSnapshot();

    let threw = false;
    let errMessage: string | null = null;
    let result: Uint8Array | null = null;
    try {
      result = await serializePdf(buffer, snapshot, mode as 'FILLABLE' | 'FLATTEN');
    } catch (_err) {
      threw = true;
      errMessage = _err instanceof Error ? _err.message : String(_err);
    }

    expect(threw).toBe(false);
    expect(errMessage).toBeNull();
    expect(result).not.toBeNull();

    const pdfDoc = await loadResult(result!);
    const form = pdfDoc.getForm();
    const fields = form.getFields();

    if (mode === 'FILLABLE') {
      // Invariant 1: ровно 3 AcroForm-поля
      expect(fields.length).toBe(3);
      expect(form.getTextField('sp_txt_1').getText()).toBe('Hello');
      expect(form.getCheckBox('sp_cb_1').isChecked()).toBe(true);
      expect(form.getCheckBox('sp_tf_1').isChecked()).toBe(true);
    } else {
      // FLATTEN: поля сплющены
      expect(fields.length).toBe(0);
      expect(pdfDoc.getPageCount()).toBeGreaterThan(0);
    }
  });
});
