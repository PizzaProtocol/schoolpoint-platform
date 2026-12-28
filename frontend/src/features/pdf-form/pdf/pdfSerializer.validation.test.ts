/**
 * E2.4 — защитные проверки pdfSerializer до мутации PDF:
 * конечность/положительность координат, размеров и fontSize, pageIndex
 * относительно sourcePageIndices, дубли/пустые sourcePageIndices,
 * зашифрованный PDF.
 */
import { describe, it, expect, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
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

async function createPageBytes(pageCount = 1): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) doc.addPage([600, 800]);
  return doc.save();
}

function makeField(overrides: Partial<PdfExerciseField> = {}): PdfExerciseField {
  return {
    id: 'field1',
    name: 'field1',
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 50, y: 100, width: 120, height: 24 },
    value: 'Ответ',
    required: false,
    readOnly: false,
    fontSize: 12,
    ...overrides,
  };
}

function makeAnnotation(overrides: Partial<PdfAnnotation> = {}): PdfAnnotation {
  return {
    id: 'ann1',
    pageIndex: 0,
    type: 'HIGHLIGHT',
    color: '#eab308',
    opacity: 0.35,
    rects: [{ x: 60, y: 200, width: 100, height: 20 }],
    sortOrder: 0,
    createdAt: 1,
    ...overrides,
  };
}

const BASE_SNAPSHOT = {
  fields: [makeField()],
  annotations: [makeAnnotation()],
  sourcePageIndices: [0],
};

describe('E2.4 — sourcePageIndices validation', () => {
  it('rejects empty sourcePageIndices', async () => {
    const buffer = await createPageBytes(1);
    await expect(
      serializePdf(buffer, { fields: [], sourcePageIndices: [] }, 'FILLABLE')
    ).rejects.toThrow(/sourcePageIndices.*(empty|at least one)/i);
  });

  it('rejects duplicate sourcePageIndices', async () => {
    const buffer = await createPageBytes(2);
    await expect(
      serializePdf(buffer, { fields: [], sourcePageIndices: [0, 0] }, 'FILLABLE')
    ).rejects.toThrow(/sourcePageIndices.*duplicate/i);
  });

  it('rejects non-integer and out-of-range sourcePageIndices', async () => {
    const buffer = await createPageBytes(2);
    await expect(
      serializePdf(buffer, { fields: [], sourcePageIndices: [0.5] }, 'FILLABLE')
    ).rejects.toThrow(/sourcePageIndices.*integer/i);
    await expect(
      serializePdf(buffer, { fields: [], sourcePageIndices: [2] }, 'FILLABLE')
    ).rejects.toThrow(/sourcePageIndices.*out of range/i);
    await expect(
      serializePdf(buffer, { fields: [], sourcePageIndices: [-1] }, 'FILLABLE')
    ).rejects.toThrow(/sourcePageIndices.*out of range/i);
  });
});

describe('E2.4 — field geometry / fontSize validation', () => {
  it.each([
    ['x', Number.NaN],
    ['y', Number.POSITIVE_INFINITY],
    ['width', Number.NaN],
    ['height', Number.NEGATIVE_INFINITY],
  ] as const)('rejects non-finite field rect.%s', async (key, value) => {
    const buffer = await createPageBytes(1);
    const field = makeField({
      rect: { x: 50, y: 100, width: 120, height: 24, [key]: value },
    });
    await expect(
      serializePdf(buffer, { ...BASE_SNAPSHOT, fields: [field] }, 'FILLABLE')
    ).rejects.toThrow(/finite/i);
  });

  it('rejects non-positive field width/height', async () => {
    const buffer = await createPageBytes(1);
    await expect(
      serializePdf(
        buffer,
        {
          ...BASE_SNAPSHOT,
          fields: [makeField({ rect: { x: 50, y: 100, width: 0, height: 24 } })],
        },
        'FILLABLE'
      )
    ).rejects.toThrow(/positive/i);
    await expect(
      serializePdf(
        buffer,
        {
          ...BASE_SNAPSHOT,
          fields: [makeField({ rect: { x: 50, y: 100, width: 120, height: -2 } })],
        },
        'FILLABLE'
      )
    ).rejects.toThrow(/positive/i);
  });

  it('rejects non-finite or non-positive field fontSize', async () => {
    const buffer = await createPageBytes(1);
    await expect(
      serializePdf(buffer, { ...BASE_SNAPSHOT, fields: [makeField({ fontSize: Number.NaN })] }, 'FILLABLE')
    ).rejects.toThrow(/fontSize.*finite/i);
    await expect(
      serializePdf(
        buffer,
        { ...BASE_SNAPSHOT, fields: [makeField({ fontSize: Number.POSITIVE_INFINITY })] },
        'FILLABLE'
      )
    ).rejects.toThrow(/fontSize.*finite/i);
    await expect(
      serializePdf(buffer, { ...BASE_SNAPSHOT, fields: [makeField({ fontSize: 0 })] }, 'FILLABLE')
    ).rejects.toThrow(/fontSize.*positive/i);
    await expect(
      serializePdf(buffer, { ...BASE_SNAPSHOT, fields: [makeField({ fontSize: -12 })] }, 'FILLABLE')
    ).rejects.toThrow(/fontSize.*positive/i);
  });

  it('rejects field/annotation pageIndex not included in sourcePageIndices', async () => {
    const buffer = await createPageBytes(2);
    await expect(
      serializePdf(
        buffer,
        { fields: [makeField({ pageIndex: 0 })], sourcePageIndices: [1] },
        'FILLABLE'
      )
    ).rejects.toThrow(/pageIndex 0.*sourcePageIndices/i);

    await expect(
      serializePdf(
        buffer,
        {
          fields: [],
          annotations: [makeAnnotation({ pageIndex: 0 })],
          sourcePageIndices: [1],
        },
        'FILLABLE'
      )
    ).rejects.toThrow(/pageIndex 0.*sourcePageIndices/i);
  });

  it('rejects out-of-range and non-integer field pageIndex', async () => {
    const buffer = await createPageBytes(1);
    await expect(
      serializePdf(
        buffer,
        { fields: [makeField({ pageIndex: 5 })], sourcePageIndices: null },
        'FILLABLE'
      )
    ).rejects.toThrow(/invalid pageIndex 5/i);
    await expect(
      serializePdf(
        buffer,
        { fields: [makeField({ pageIndex: 0.5 })], sourcePageIndices: null },
        'FILLABLE'
      )
    ).rejects.toThrow(/non-integer pageIndex/i);
  });
});

describe('E2.4 — annotation geometry / fontSize validation', () => {
  it('rejects non-finite HIGHLIGHT rect coordinates and dimensions', async () => {
    const buffer = await createPageBytes(1);
    await expect(
      serializePdf(
        buffer,
        {
          fields: [],
          annotations: [
            makeAnnotation({
              rects: [{ x: Number.NaN, y: 200, width: 100, height: 20 }],
            }),
          ],
          sourcePageIndices: [0],
        },
        'FILLABLE'
      )
    ).rejects.toThrow(/rects\[0\]\.x.*finite/i);

    await expect(
      serializePdf(
        buffer,
        {
          fields: [],
          annotations: [
            makeAnnotation({
              rects: [{ x: 60, y: 200, width: Number.POSITIVE_INFINITY, height: 20 }],
            }),
          ],
          sourcePageIndices: [0],
        },
        'FILLABLE'
      )
    ).rejects.toThrow(/rects\[0\]\.width.*finite/i);
  });

  it('rejects non-positive HIGHLIGHT width/height', async () => {
    const buffer = await createPageBytes(1);
    await expect(
      serializePdf(
        buffer,
        {
          fields: [],
          annotations: [
            makeAnnotation({
              rects: [{ x: 60, y: 200, width: 0, height: 20 }],
            }),
          ],
          sourcePageIndices: [0],
        },
        'FILLABLE'
      )
    ).rejects.toThrow(/rects\[0\]\.width.*positive/i);
    await expect(
      serializePdf(
        buffer,
        {
          fields: [],
          annotations: [
            makeAnnotation({
              rects: [{ x: 60, y: 200, width: 100, height: -1 }],
            }),
          ],
          sourcePageIndices: [0],
        },
        'FILLABLE'
      )
    ).rejects.toThrow(/rects\[0\]\.height.*positive/i);
  });

  it('rejects non-finite/zero PENCIL points and width', async () => {
    const buffer = await createPageBytes(1);
    const pencil: Partial<PdfAnnotation> = {
      type: 'PENCIL',
      width: 2,
      points: [
        { x: 10, y: 10 },
        { x: 20, y: 20 },
      ],
      rects: undefined,
    };
    await expect(
      serializePdf(
        buffer,
        {
          fields: [],
          annotations: [
            makeAnnotation({
              ...pencil,
              points: [
                { x: 10, y: 10 },
                { x: Number.NaN, y: 20 },
              ],
            }),
          ],
          sourcePageIndices: [0],
        },
        'FILLABLE'
      )
    ).rejects.toThrow(/points\[1\]\.x.*finite/i);

    await expect(
      serializePdf(
        buffer,
        {
          fields: [],
          annotations: [makeAnnotation({ ...pencil, width: Number.NaN })],
          sourcePageIndices: [0],
        },
        'FILLABLE'
      )
    ).rejects.toThrow(/width.*finite/i);

    await expect(
      serializePdf(
        buffer,
        {
          fields: [],
          annotations: [makeAnnotation({ ...pencil, width: 0 })],
          sourcePageIndices: [0],
        },
        'FILLABLE'
      )
    ).rejects.toThrow(/width.*positive/i);
  });

  it('rejects invalid TEXT_BOX fontSize/points/frame', async () => {
    const buffer = await createPageBytes(1);
    const textBox: Partial<PdfAnnotation> = {
      type: 'TEXT_BOX',
      text: 'Текст',
      fontSize: 16,
      points: [{ x: 100, y: 400 }],
      rects: [{ x: 100, y: 400, width: 100, height: 40 }],
    };
    await expect(
      serializePdf(
        buffer,
        {
          fields: [],
          annotations: [makeAnnotation({ ...textBox, fontSize: Number.NaN })],
          sourcePageIndices: [0],
        },
        'FILLABLE'
      )
    ).rejects.toThrow(/fontSize.*finite/i);

    await expect(
      serializePdf(
        buffer,
        {
          fields: [],
          annotations: [makeAnnotation({ ...textBox, fontSize: 0 })],
          sourcePageIndices: [0],
        },
        'FILLABLE'
      )
    ).rejects.toThrow(/fontSize.*positive/i);

    await expect(
      serializePdf(
        buffer,
        {
          fields: [],
          annotations: [
            makeAnnotation({
              ...textBox,
              points: [{ x: Number.POSITIVE_INFINITY, y: 400 }],
            }),
          ],
          sourcePageIndices: [0],
        },
        'FILLABLE'
      )
    ).rejects.toThrow(/finite/i);

    await expect(
      serializePdf(
        buffer,
        {
          fields: [],
          annotations: [
            makeAnnotation({
              ...textBox,
              rects: [{ x: 100, y: 400, width: 0, height: 40 }],
            }),
          ],
          sourcePageIndices: [0],
        },
        'FILLABLE'
      )
    ).rejects.toThrow(/positive/i);
  });
});

describe('E2.4 — encrypted PDF error', () => {
  it('rejects password-protected/encrypted PDF with a clear error', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([600, 800]);
    const context = doc.context;
    (context.trailerInfo as unknown as Record<string, unknown>).Encrypt = context.obj({
      Filter: 'Standard',
      V: 1,
      Length: 128,
    });
    const encryptedBytes = await doc.save();

    await expect(
      serializePdf(encryptedBytes, { fields: [], sourcePageIndices: null }, 'FILLABLE')
    ).rejects.toThrow(/encrypted|зашифрован/i);
  });
});
