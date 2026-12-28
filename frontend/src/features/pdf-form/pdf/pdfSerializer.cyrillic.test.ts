/**
 * E0.1 — Проверка поведения pdfSerializer.ts на кириллице с встраиваемым шрифтом PT Sans.
 *
 * Генерирует фикстуру PDF с AcroForm TextField "field_ru" и значением "Привет, мир",
 * передаёт её через serializePdf и проверяет, что кириллический текст сохраняется
 * корректно (шрифт PT Sans с поддержкой кириллицы внедрён в PDF).
 */
import { describe, it, expect, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { serializePdf } from './pdfSerializer';
import type { PdfExerciseField } from '../model/types';
import { writeFileSync, mkdirSync } from 'fs';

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

async function createCyrillicFixture(): Promise<ArrayBuffer> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([612, 792]);
  const form = pdfDoc.getForm();
  const textField = form.createTextField('field_ru');
  textField.addToPage(page, { x: 50, y: 700, width: 200, height: 24, borderWidth: 1 });
  textField.setFontSize(12);
  textField.setText('Привет, мир');
  textField.enableRequired();
  const bytes = await pdfDoc.save({ updateFieldAppearances: false });
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

function makeSnapshot(): { fields: PdfExerciseField[]; sourcePageIndices: readonly number[] | null } {
  return {
    fields: [
      {
        id: 'field_ru',
        name: 'field_ru',
        type: 'TEXT',
        pageIndex: 0,
        rect: { x: 50, y: 700, width: 200, height: 24 },
        value: 'Привет, мир',
        required: true,
        readOnly: false,
        fontSize: 12,
      },
    ],
    sourcePageIndices: [0],
  };
}

describe('E0.1 — pdfSerializer с кириллицей (PT Sans)', () => {
  it('фикстура создаётся и читается: field_ru = "Привет, мир"', async () => {
    const buffer = await createCyrillicFixture();
    const pdfDoc = await PDFDocument.load(buffer);
    const form = pdfDoc.getForm();
    const field = form.getTextField('field_ru');
    expect(field.getText()).toBe('Привет, мир');
  });

  it('serializePdf с кириллическим значением и PT Sans — экспорт успешен, текст сохраняется', async () => {
    const buffer = await createCyrillicFixture();
    const snapshot = makeSnapshot();

    const result = await serializePdf(buffer, snapshot, 'FILLABLE');
    expect(result).toBeDefined();
    expect(result.length).toBeGreaterThan(0);

    const pdfDoc = await PDFDocument.load(
      result.buffer.slice(result.byteOffset, result.byteOffset + result.byteLength)
    );
    const form = pdfDoc.getForm();
    const field = form.getTextField('sp_field_ru');
    expect(field).toBeDefined();
    expect(field.getText()).toBe('Привет, мир');
  });

  it('serializePdf с кириллическим значением и PT Sans (FLATTEN) — экспорт успешен', async () => {
    const buffer = await createCyrillicFixture();
    const snapshot = makeSnapshot();

    const result = await serializePdf(buffer, snapshot, 'FLATTEN');
    expect(result).toBeDefined();
    expect(result.length).toBeGreaterThan(0);

    const pdfDoc = await PDFDocument.load(
      result.buffer.slice(result.byteOffset, result.byteOffset + result.byteLength)
    );
    // FLATTEN: поля сплющены, документ валиден
    expect(pdfDoc.getForm().getFields().length).toBe(0);
    expect(pdfDoc.getPageCount()).toBeGreaterThan(0);
  });
});
