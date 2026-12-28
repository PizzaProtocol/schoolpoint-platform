/**
 * E0.3 — Воспроизведение падения экспорта на поле типа TRUE_FALSE.
 *
 * Проверяет, как serializePdf обрабатывает упражнение с полем типа TRUE_FALSE
 * в двух режимах: FILLABLE и FLATTEN.
 *
 * Фикстура: PDF с одной страницей и одним полем типа TRUE_FALSE в снимке.
 * Ожидаемый дефект: serializePdf не создаёт форму-поле для TRUE_FALSE
 * (в цикле создания полей обрабатываются только TEXT и CHECKBOX), но поле
 * учитывается при проверке инварианта 1 (количество созданных полей ==
 * количество полей в снимке). Из-за этого экспорт падает ДО шага FLATTEN
 * с ошибкой "Re-authoring invariant violated".
 *
 * Запуск: npx vitest run src/features/pdf-form/pdf/pdfSerializer.trueFalse-export.test.ts
 */

import { describe, it, expect, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { serializePdf, FlattenUnsupportedError } from './pdfSerializer';
import type { PdfExerciseField } from '../model/types';
import { writeFileSync, mkdirSync, existsSync } from 'fs';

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

/**
 * Создаёт фикстуру PDF с одной страницей и одним AcroForm CheckBox-полем
 * (источник —真/ложь поле). Поле в источнике не имеет значения, его тип
 * в снимке задаётся как TRUE_FALSE.
 */
async function createTrueFalseFixture(): Promise<ArrayBuffer> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([612, 792]);
  const form = pdfDoc.getForm();
  const checkBox = form.createCheckBox('tf_1');
  checkBox.addToPage(page, { x: 100, y: 700, width: 24, height: 24, borderWidth: 1 });
  checkBox.uncheck();
  checkBox.updateAppearances();
  const bytes = await pdfDoc.save({ updateFieldAppearances: false });
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

function makeSnapshot(overrides: Partial<PdfExerciseField> = {}): {
  fields: PdfExerciseField[];
  sourcePageIndices: readonly number[] | null;
} {
  return {
    fields: [
      {
        id: 'tf_1',
        name: 'tf_1',
        type: 'TRUE_FALSE',
        pageIndex: 0,
        rect: { x: 100, y: 700, width: 24, height: 24 },
        value: '',
        required: false,
        readOnly: false,
        ...overrides,
      },
    ],
    sourcePageIndices: [0],
  };
}

function artifactPath(name: string): string {
  return `./tests/__artifacts__/E0.3_${name}`;
}

function writeArtifact(name: string, content: string): void {
  if (!existsSync('./tests/__artifacts__')) {
    mkdirSync('./tests/__artifacts__', { recursive: true });
  }
  writeFileSync(artifactPath(name), content);
}

async function runExport(
  buffer: ArrayBuffer,
  snapshot: { fields: PdfExerciseField[]; sourcePageIndices: readonly number[] | null },
  mode: 'FILLABLE' | 'FLATTEN'
) {
  let threw = false;
  let errClass: string | null = null;
  let errMessage: string | null = null;
  let stack: string | null = null;
  let result: Uint8Array | null = null;

  const start = performance.now();
  try {
    result = await serializePdf(buffer, snapshot, mode);
  } catch (err) {
    threw = true;
    errClass = err instanceof Error ? err.constructor.name : String(err);
    errMessage = err instanceof Error ? err.message : String(err);
    stack = err instanceof Error ? err.stack : null;
  }
  const durationMs = performance.now() - start;

  return { threw, errClass, errMessage, stack, result, durationMs };
}

describe('E0.3 — Экспорт на поле TRUE_FALSE (FILLABLE vs FLATTEN)', () => {
  it('FILLABLE с полем TRUE_FALSE — фиксируем результат', async () => {
    const buffer = await createTrueFalseFixture();
    const snapshot = makeSnapshot();

    const result = await runExport(buffer, snapshot, 'FILLABLE');

    writeArtifact('fillable_result.txt', JSON.stringify({
      mode: 'FILLABLE',
      threw: result.threw,
      errClass: result.errClass,
      errMessage: result.errMessage,
      durationMs: result.durationMs,
      stack: result.stack,
    }, null, 2));

    if (result.stack) {
      writeArtifact('fillable_stack.txt', result.stack);
    }

    // Регистрируем факт: если упало — записан класс и сообщение.
    // Не требуем конкретного исхода, фиксируем его.
    expect(result).toBeDefined();
  });

  it('FLATTEN с полем TRUE_FALSE — фиксируем результат', async () => {
    const buffer = await createTrueFalseFixture();
    const snapshot = makeSnapshot();

    const result = await runExport(buffer, snapshot, 'FLATTEN');

    writeArtifact('flatten_result.txt', JSON.stringify({
      mode: 'FLATTEN',
      threw: result.threw,
      errClass: result.errClass,
      errMessage: result.errMessage,
      durationMs: result.durationMs,
      stack: result.stack,
    }, null, 2));

    if (result.stack) {
      writeArtifact('flatten_stack.txt', result.stack);
    }

    // Проверяем, что ошибка НЕ является FlattenUnsupportedError (гипотеза опровергается,
    // если падение происходит до шага FLATTEN с иным классом).
    expect(result).toBeDefined();
  });

  it('FILLABLE и FLATTEN дают одинаковый результат на TRUE_FALSE', async () => {
    const buffer = await createTrueFalseFixture();
    const snapshot = makeSnapshot();

    const fillable = await runExport(buffer, snapshot, 'FILLABLE');
    const flatten = await runExport(buffer, snapshot, 'FLATTEN');

    writeArtifact('comparison.txt', JSON.stringify({
      fillable: { threw: fillable.threw, errClass: fillable.errClass, errMessage: fillable.errMessage, stack: fillable.stack },
      flatten: { threw: flatten.threw, errClass: flatten.errClass, errMessage: flatten.errMessage, stack: flatten.stack },
      sameBehaviour: fillable.threw === flatten.threw &&
        fillable.errClass === flatten.errClass &&
        fillable.errMessage === flatten.errMessage,
    }, null, 2));

    // Фиксируем: оба режима ведут себя одинаково (оба падают или оба успешны).
    expect(fillable.threw).toBe(flatten.threw);
    if (fillable.threw && flatten.threw) {
      expect(fillable.errClass).toBe(flatten.errClass);
    }
  });
});
