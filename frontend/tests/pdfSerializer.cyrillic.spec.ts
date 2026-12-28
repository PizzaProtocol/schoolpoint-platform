/**
 * E0.1 — Проверка поведения pdfSerializer.ts:265-271 на кириллице.
 *
 * Генерирует фикстуру PDF с AcroForm TextField "field_ru" и значением "Привет, мир",
 * передаёт её через serializePdf с StandardFonts.Helvetica и фиксирует, падает ли вызов.
 */
import { describe, it, expect, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { serializePdf } from '../src/features/pdf-form/pdf/pdfSerializer';
import type { PdfExerciseField } from '../src/features/pdf-form/model/types';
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

describe('E0.1 — pdfSerializer с кириллицей (Helvetica)', () => {
  it('фикстура создаётся и читается: field_ru = "Привет, мир"', async () => {
    const buffer = await createCyrillicFixture();
    const pdfDoc = await PDFDocument.load(buffer);
    const form = pdfDoc.getForm();
    const field = form.getTextField('field_ru');
    expect(field.getText()).toBe('Привет, мир');
  });

  it('serializePdf с кириллическим значением и Helvetica — фиксируем падение', async () => {
    const buffer = await createCyrillicFixture();
    const snapshot = makeSnapshot();

    let threw = false;
    let errClass: string | null = null;
    let errMessage: string | null = null;
    let stackFileLine: string | null = null;
    let stackHasPdfSerializer265271 = false;

    try {
      await serializePdf(buffer, snapshot, 'FILLABLE');
    } catch (err) {
      threw = true;
      errClass = err instanceof Error ? err.constructor.name : String(err);
      errMessage = err instanceof Error ? err.message : String(err);
      const stack = err instanceof Error ? err.stack : undefined;
      if (stack) {
        const pdfSerializerFrame = stack
          .split('\n')
          .find((line) => line.includes('pdfSerializer.ts'));
        stackFileLine = pdfSerializerFrame ?? null;
        stackHasPdfSerializer265271 =
          stackFileLine !== null &&
          /pdfSerializer\.ts:2(6[5-9]|7[0-1])/.test(stackFileLine);
      }
      // Сохраняем stack в артефакт
      try {
        mkdirSync('./tests/__artifacts__', { recursive: true });
        writeFileSync('./tests/__artifacts__/E0.1.stack.txt', stack ?? '(no stack)');
      } catch {}
    }

    expect.assertions(threw ? 4 : 1);
    if (threw) {
      expect(errClass).toBeTruthy();
      expect(errMessage).toBeTruthy();
      expect(stackFileLine).toBeTruthy();
      expect(stackHasPdfSerializer265271).toBe(true);
      console.log(`E0.1 error class: ${errClass}`);
      console.log(`E0.1 error message: ${errMessage}`);
      console.log(`E0.1 stack frame: ${stackFileLine}`);
      console.log(
        `E0.1 stack points to pdfSerializer.ts:265-271: ${stackHasPdfSerializer265271}`,
      );
    } else {
      expect(threw).toBe(true); // ожидаем падение
    }
  });
});
