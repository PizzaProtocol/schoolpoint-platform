import {
  PDFDocument,
  StandardFonts,
  PDFName,
  PDFArray,
  PDFDict,
  PDFPage,
  PDFContext,
  PDFRef,
} from 'pdf-lib';
import type { EditorSnapshot } from '../model/types';
import { DEFAULT_PDF_FIELD_FONT_SIZE_PT } from '../model/types';

export type ExportMode = 'FILLABLE' | 'FLATTEN';

export class FlattenUnsupportedError extends Error {
  constructor(message: string) {
    super(`FLATTEN_UNSUPPORTED_ERROR: ${message}`);
    this.name = 'FlattenUnsupportedError';
  }
}

function generatePdfFieldName(fieldId: string): string {
  return `sp_${fieldId.replace(/-/g, '')}`;
}

/**
 * Удаляет все виджеты AcroForm из массива /Annots страницы,
 * сохраняя абсолютно все non-Widget аннотации (Link, Text, Highlight и т.д.).
 */
function stripWidgetAnnotationsFromPage(
  page: PDFPage,
  pageIndex: number,
  context: PDFContext
): void {
  const annotsRefOrArray = page.node.get(PDFName.of('Annots'));
  if (!annotsRefOrArray) return;

  const annots = context.lookup(annotsRefOrArray);
  if (!(annots instanceof PDFArray)) {
    throw new Error(
      `Invalid PDF structure: /Annots on page ${pageIndex} is not a PDFArray`
    );
  }

  const retainedAnnots = PDFArray.withContext(context);

  for (let i = 0; i < annots.size(); i++) {
    const itemRefOrDict = annots.get(i);
    const itemDict = context.lookup(itemRefOrDict);

    if (itemDict instanceof PDFDict) {
      const subtype = itemDict.get(PDFName.of('Subtype'));
      // Удаляем ТОЛЬКО виджеты AcroForm
      if (subtype instanceof PDFName && subtype.asString() === '/Widget') {
        continue;
      }
    }

    retainedAnnots.push(itemRefOrDict);
  }

  if (retainedAnnots.size() > 0) {
    page.node.set(PDFName.of('Annots'), retainedAnnots);
  } else {
    page.node.delete(PDFName.of('Annots'));
  }
}

/**
 * Рекурсивно собирает ВСЕ PDFRef, достижимые из графа AcroForm.
 * Выполняет исчерпывающий структурный обход всех ключей и массивов,
 * исключая только /P (ссылка на страницу), предотвращая утечку в дерево страниц.
 * Защищен от циклических ссылок через visitedRefs.
 */
function collectEntireAcroFormGraph(pdfDoc: PDFDocument): Set<PDFRef> {
  const context = pdfDoc.context;
  const graphRefs = new Set<PDFRef>();

  const root = context.lookup(context.trailerInfo.Root);
  if (!(root instanceof PDFDict)) return graphRefs;

  const acroFormRefOrDict = root.get(PDFName.of('AcroForm'));
  if (!acroFormRefOrDict) return graphRefs; // Плоский PDF без формы — норма

  // Валидация корня формы: если ключ есть, он обязан быть словарем
  const resolvedAcroForm = context.lookup(acroFormRefOrDict);
  if (!(resolvedAcroForm instanceof PDFDict)) {
    throw new Error(
      'Malformed PDF structure: Catalog /AcroForm is present but is not a PDFDict'
    );
  }

  const visitedRefs = new Set<PDFRef>();

  function traverse(entry: unknown): void {
    if (!entry) return;

    if (entry instanceof PDFRef) {
      if (visitedRefs.has(entry)) return;
      visitedRefs.add(entry);
      graphRefs.add(entry);
      const resolved = context.lookup(entry);
      traverse(resolved);
      return;
    }

    if (entry instanceof PDFDict) {
      const entries = entry.entries();
      for (const [key, val] of entries) {
        // Исключаем /P (указатель на страницу), чтобы обход оставался внутри формы
        if (key instanceof PDFName && key.asString() === '/P') {
          continue;
        }
        traverse(val);
      }
      return;
    }

    if (entry instanceof PDFArray) {
      for (let i = 0; i < entry.size(); i++) {
        traverse(entry.get(i));
      }
    }
  }

  traverse(acroFormRefOrDict);
  return graphRefs;
}

/**
 * Полностью сбрасывает старый корень /AcroForm из каталога документа.
 */
function purgeOldAcroForm(pdfDoc: PDFDocument): void {
  const root = pdfDoc.context.lookup(pdfDoc.context.trailerInfo.Root);
  if (root instanceof PDFDict) {
    root.delete(PDFName.of('AcroForm'));
  }
}

/**
 * Подсчитывает суммарное количество виджетов (/Subtype /Widget) на всех страницах.
 */
function countTotalPageWidgets(pdfDoc: PDFDocument): number {
  const context = pdfDoc.context;
  const pageCount = pdfDoc.getPageCount();
  let totalWidgets = 0;

  for (let i = 0; i < pageCount; i++) {
    const page = pdfDoc.getPage(i);
    const annotsRef = page.node.get(PDFName.of('Annots'));
    if (!annotsRef) continue;

    const annots = context.lookup(annotsRef);
    if (annots instanceof PDFArray) {
      for (let j = 0; j < annots.size(); j++) {
        const dict = context.lookup(annots.get(j));
        if (dict instanceof PDFDict) {
          const subtype = dict.get(PDFName.of('Subtype'));
          if (subtype instanceof PDFName && subtype.asString() === '/Widget') {
            totalWidgets++;
          }
        }
      }
    }
  }

  return totalWidgets;
}

export interface SerializeSnapshot {
  fields: EditorSnapshot['fields'];
  sourcePageIndices: readonly number[] | null;
}

export async function serializePdf(
  originalBuffer: ArrayBuffer | Uint8Array,
  snapshot: SerializeSnapshot,
  mode: ExportMode
): Promise<Uint8Array> {
  const clonedBuffer = structuredClone(originalBuffer);
  const pdfDoc = await PDFDocument.load(clonedBuffer);
  const context = pdfDoc.context;
  const pageCount = pdfDoc.getPageCount();

  // ── Page selection: remove pages not in the exercise ──
  const sourcePageIndices = snapshot.sourcePageIndices;
  let fieldsToProcess = snapshot.fields;

  if (sourcePageIndices != null && sourcePageIndices.length < pageCount) {
    // Build mapping: sourcePageIndex → newPageIndex
    const indexMap = new Map<number, number>();
    sourcePageIndices.forEach((srcIdx, newIdx) => {
      indexMap.set(srcIdx, newIdx);
    });

    // Remove pages in reverse order to preserve indices
    const pagesToRemove: number[] = [];
    for (let i = 0; i < pageCount; i++) {
      if (!sourcePageIndices.includes(i)) {
        pagesToRemove.push(i);
      }
    }
    // Remove from highest index to lowest to keep indices stable
    for (let i = pagesToRemove.length - 1; i >= 0; i--) {
      pdfDoc.removePage(pagesToRemove[i]);
    }

    // Remap field pageIndex values
    fieldsToProcess = snapshot.fields.map((field) => {
      const newPageIndex = indexMap.get(field.pageIndex);
      if (newPageIndex === undefined) {
        // Field is on a deleted page — skip it
        return null;
      }
      return { ...field, pageIndex: newPageIndex };
    }).filter((f): f is NonNullable<typeof f> => f !== null);
  }

  const finalPageCount = pdfDoc.getPageCount();

  // 1. Исчерпывающий структурный сбор ВСЕХ ссылок старого графа AcroForm ДО очистки
  const oldAcroFormRefs = collectEntireAcroFormGraph(pdfDoc);

  // 2. Очистка Widget-аннотаций со всех страниц (non-Widget аннотации сохраняются)
  for (let i = 0; i < finalPageCount; i++) {
    const page = pdfDoc.getPage(i);
    stripWidgetAnnotationsFromPage(page, i, context);
  }

  // 3. Полный сброс корня /AcroForm из каталога документа
  purgeOldAcroForm(pdfDoc);

  // 4. Создание чистой AcroForm с нуля
  const form = pdfDoc.getForm();
  const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const expectedFieldNames = new Set<string>();

  // 5. Создание полей строго по каноническому снимку
  for (const field of fieldsToProcess) {
    if (field.pageIndex < 0 || field.pageIndex >= finalPageCount) {
      throw new Error(
        `Field "${field.name}" has invalid pageIndex ${field.pageIndex} (document has ${finalPageCount} pages)`
      );
    }

    const page = pdfDoc.getPage(field.pageIndex);
    const pdfName = generatePdfFieldName(field.id);

    // Защита от дубликатов ID
    if (expectedFieldNames.has(pdfName)) {
      throw new Error(`Duplicate field ID detected in snapshot: ${field.id}`);
    }
    expectedFieldNames.add(pdfName);

    if (field.type === 'TEXT') {
      const textField = form.createTextField(pdfName);
      textField.addToPage(page, {
        x: field.rect.x,
        y: field.rect.y,
        width: field.rect.width,
        height: field.rect.height,
        borderWidth: 1,
        font: helvetica,
      });

      textField.setFontSize(field.fontSize ?? DEFAULT_PDF_FIELD_FONT_SIZE_PT);
      textField.updateAppearances(helvetica);
      textField.setText(String(field.value ?? ''));
      textField.updateAppearances(helvetica);

      if (field.required) textField.enableRequired();
      if (field.readOnly) textField.enableReadOnly();
    } else if (field.type === 'CHECKBOX') {
      const checkBox = form.createCheckBox(pdfName);
      checkBox.addToPage(page, {
        x: field.rect.x,
        y: field.rect.y,
        width: field.rect.width,
        height: field.rect.height,
        borderWidth: 1,
      });

      if (field.value === true) {
        checkBox.check();
      } else {
        checkBox.uncheck();
      }
      checkBox.updateAppearances();

      if (field.required) checkBox.enableRequired();
      if (field.readOnly) checkBox.enableReadOnly();
    }
  }

  // 6. ИНВАРИАНТ 1: Проверка точной идентичности полей формы (множество Set)
  const finalFields = form.getFields();
  const finalFieldNames = new Set(finalFields.map((f) => f.getName()));

  if (finalFields.length !== fieldsToProcess.length) {
    throw new Error(
      `Re-authoring invariant violated: expected ${fieldsToProcess.length} fields, but AcroForm contains ${finalFields.length}`
    );
  }

  for (const expectedName of expectedFieldNames) {
    if (!finalFieldNames.has(expectedName)) {
      throw new Error(
        `Re-authoring invariant violated: expected field "${expectedName}" was not created in final AcroForm`
      );
    }
  }

  for (const finalName of finalFieldNames) {
    if (!expectedFieldNames.has(finalName)) {
      throw new Error(
        `Re-authoring invariant violated: unexpected residual field "${finalName}" found in AcroForm`
      );
    }
  }

  // 7. ИНВАРИАНТ 2: Проверка отсутствия висячих виджетов на страницах
  const totalPageWidgets = countTotalPageWidgets(pdfDoc);
  if (totalPageWidgets !== fieldsToProcess.length) {
    throw new Error(
      `Re-authoring invariant violated: expected exactly ${fieldsToProcess.length} page widgets, but found ${totalPageWidgets} on pages`
    );
  }

  // 8. ИНВАРИАНТ 3: Доказательство полной изоляции графов (newRefs ∩ oldRefs === ∅)
  if (oldAcroFormRefs.size > 0) {
    const newAcroFormRefs = collectEntireAcroFormGraph(pdfDoc);
    for (const newRef of newAcroFormRefs) {
      if (oldAcroFormRefs.has(newRef)) {
        throw new Error(
          `Re-authoring invariant violated: new AcroForm graph leaks reference to old object (${newRef.toString()})`
        );
      }
    }
  }

  // 9. Стратегия FLATTEN
  if (mode === 'FLATTEN') {
    try {
      form.flatten();
    } catch (err) {
      console.error('Flatten failed:', err);
      const error = new FlattenUnsupportedError(
        err instanceof Error ? err.message : 'Unknown flattening error'
      );
      throw error;
    }
  }

  return pdfDoc.save();
}

export function createDownloadBlob(data: Uint8Array, filename: string): void {
  const blob = new Blob([new Uint8Array(data)], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}