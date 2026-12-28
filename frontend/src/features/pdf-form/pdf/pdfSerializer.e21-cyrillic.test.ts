/**
 * E2.1.4 — Экспорт PDF с русским текстом во всех типах полей.
 *
 * Проверяет, что serializePdf с встраиваемым шрифтом PT Sans
 * (subset: true) корректно обрабатывает кириллицу во всех
 * поддерживаемых типах полей: TEXT, CHECKBOX, TRUE_FALSE.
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

function makeSnapshot(fields: PdfExerciseField[]): {
  fields: PdfExerciseField[];
  sourcePageIndices: readonly number[] | null;
} {
  return { fields, sourcePageIndices: [0] };
}

async function loadResult(result: Uint8Array) {
  return PDFDocument.load(
    result.buffer.slice(result.byteOffset, result.byteLength)
  );
}

const RUSSIAN_TEXT = 'Привет, мир! export PDF';

function makeTextField(overrides: Partial<PdfExerciseField> = {}): PdfExerciseField {
  return {
    id: 'txt_ru',
    name: 'txt_ru',
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 50, y: 700, width: 300, height: 24 },
    value: RUSSIAN_TEXT,
    required: false,
    readOnly: false,
    fontSize: 14,
    ...overrides,
  };
}

describe('E2.1.4 — Экспорт с кириллицей во всех типах полей (PT Sans, subset)', () => {
  it('TEXT поле с русским текстом экспортируется успешно (FILLABLE)', async () => {
    const buffer = await createBlankPage();
    const field = makeTextField();
    const snapshot = makeSnapshot([field]);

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
    expect(result!.length).toBeGreaterThan(0);

    const pdfDoc = await loadResult(result!);
    const form = pdfDoc.getForm();
    const textField = form.getTextField('sp_txt_ru');
    expect(textField).toBeDefined();
    expect(textField.getText()).toBe(RUSSIAN_TEXT);
  });

  it('TEXT поле с русским текстом экспортируется успешно (FLATTEN)', async () => {
    const buffer = await createBlankPage();
    const field = makeTextField();
    const snapshot = makeSnapshot([field]);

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
    // FLATTEN: поля сплющены, документ валиден
    expect(pdfDoc.getForm().getFields().length).toBe(0);
    expect(pdfDoc.getPageCount()).toBeGreaterThan(0);
  });

  it('Смешанный документ: TEXT (кириллица) + CHECKBOX + TRUE_FALSE (FILLABLE)', async () => {
    const buffer = await createBlankPage();
    const fields: PdfExerciseField[] = [
      makeTextField({ id: 'txt_ru', value: 'Ответ: А' }),
      {
        id: 'cb_ru',
        name: 'cb_ru',
        type: 'CHECKBOX',
        pageIndex: 0,
        rect: { x: 50, y: 650, width: 24, height: 24 },
        value: true,
        required: false,
        readOnly: false,
      },
      {
        id: 'tf_ru',
        name: 'tf_ru',
        type: 'TRUE_FALSE',
        pageIndex: 0,
        rect: { x: 100, y: 650, width: 24, height: 24 },
        value: 'true',
        required: false,
        readOnly: false,
      },
    ];
    const snapshot = makeSnapshot(fields);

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
    const fields_ = form.getFields();

    // Invariant 1: ровно 3 поля
    expect(fields_.length).toBe(3);

    // TEXT с кириллицей
    const textField = form.getTextField('sp_txt_ru');
    expect(textField.getText()).toBe('Ответ: А');

    // CHECKBOX
    const checkBox = form.getCheckBox('sp_cb_ru');
    expect(checkBox.isChecked()).toBe(true);

    // TRUE_FALSE
    const tfBox = form.getCheckBox('sp_tf_ru');
    expect(tfBox.isChecked()).toBe(true);
  });

  it('Размер PDF в разумных пределах (subset-шрифт)', async () => {
    const buffer = await createBlankPage();
    const field = makeTextField();
    const snapshot = makeSnapshot([field]);

    const result = await serializePdf(buffer, snapshot, 'FILLABLE');

    // PDF не должен быть пустым и не должен превышать 2 МБ
    expect(result.length).toBeGreaterThan(1000);
    expect(result.length).toBeLessThan(2 * 1024 * 1024); // ≤ 2 МБ
    console.log(`PDF size with subset PT Sans: ${result.length} bytes`);
  });
});
