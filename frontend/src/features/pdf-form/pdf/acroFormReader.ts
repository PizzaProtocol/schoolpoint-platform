import {
  PDFDocument,
  PDFRef,
  PDFArray,
  PDFDict,
  PDFName,
  PDFPage,
  PDFTextField,
  PDFCheckBox,
} from 'pdf-lib';
import type {
  PdfExerciseField,
  PdfExtractionResult,
  PdfImportDiagnostics,
  PdfRect,
} from '../model/types';

export class AcroFormPageResolutionError extends Error {
  constructor(fieldName: string) {
    super(
      `Unable to reliably resolve page index for field: "${fieldName}". PDF structure is non-standard.`
    );
    this.name = 'AcroFormPageResolutionError';
  }
}

/**
 * Детерминированно разрешает страницу виджета через цепочку pdf-lib.
 * Никогда не падает молча на страницу 0 или fallback.
 */
function resolveWidgetPageIndex(
  doc: PDFDocument,
  widgetDict: PDFDict,
  pages: PDFPage[]
): number {
  const context = doc.context;
  const widgetRef = context.getObjectRef(widgetDict);

  // ШАГ 1: Официальный метод pdf-lib через getObjectRef
  if (widgetRef instanceof PDFRef) {
    const foundPage = doc.findPageForAnnotationRef(widgetRef);
    if (foundPage) {
      const idx = pages.indexOf(foundPage);
      if (idx !== -1) return idx;
    }
  }

  // ШАГ 2: Fallback через прямую ссылку /P виджета
  const pRef = widgetDict.get(PDFName.of('P'));
  if (pRef instanceof PDFRef) {
    const idx = pages.findIndex((p) => p.ref === pRef);
    if (idx !== -1) return idx;
  }

  // ШАГ 3: Fallback через обход массивов /Annots страниц
  for (let pIdx = 0; pIdx < pages.length; pIdx++) {
    const annotsRefOrArray = pages[pIdx].node.get(PDFName.of('Annots'));
    if (!annotsRefOrArray) continue;

    const annots = context.lookup(annotsRefOrArray);
    if (annots instanceof PDFArray) {
      for (let aIdx = 0; aIdx < annots.size(); aIdx++) {
        const item = annots.get(aIdx);
        if (item === widgetRef || context.lookup(item) === widgetDict) {
          return pIdx;
        }
      }
    }
  }

  return -1;
}

/**
 * Извлекает размер шрифта из строки /DA (Default Appearance) текстового поля.
 */
function parseFontSizeFromDA(daString: string | undefined): number | undefined {
  if (!daString) return undefined;
  // Стандартный формат /DA: /FontName fontSize Tf ...
  const match = daString.match(/\/([^\s]+)\s+([0-9.]+)\s+Tf/);
  if (match && match[2]) {
    const parsed = parseFloat(match[2]);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return undefined;
}

export async function extractAcroFieldsRobust(
  pdfBytes: ArrayBuffer | Uint8Array
): Promise<PdfExtractionResult> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: false });
  const form = doc.getForm();
  const rawFields = form.getFields();

  const diagnostics: PdfImportDiagnostics = {
    unsupportedFields: [],
  };

  if (rawFields.length === 0) {
    return { fields: [], diagnostics };
  }

  const pages = doc.getPages();
  const extractedFields: PdfExerciseField[] = [];

  for (const field of rawFields) {
    const rawFieldName = field.getName();
    const isText = field instanceof PDFTextField;
    const isCheck = field instanceof PDFCheckBox;

    // 1. Отсев неподдерживаемых типов (Choice, Signature, Radio) в диагностику
    if (!isText && !isCheck) {
      diagnostics.unsupportedFields.push({
        pageIndex: 0,
        fieldName: rawFieldName,
        type: field.constructor.name,
        reason: 'Unsupported field type in Phase 1 (only Text and CheckBox are supported)',
      });
      continue;
    }

    const widgets = field.acroField.getWidgets();

    // 2. Инвариант Multi-Widget: поле бракуется ЦЕЛИКОМ, ни один виджет не попадает в fields
    if (widgets.length > 1) {
      diagnostics.unsupportedFields.push({
        pageIndex: 0,
        fieldName: rawFieldName,
        type: 'UNSUPPORTED_MULTI_WIDGET',
        reason: 'Multiple widgets for one logical AcroForm field are not supported in Phase 1',
      });
      continue;
    }

    if (widgets.length === 0) {
      continue;
    }

    const widget = widgets[0];

    // 3. Валидация прямоугольника (защита от NaN / отрицательных размеров)
    const rawRect = widget.getRectangle();
    if (
      !Number.isFinite(rawRect.x) ||
      !Number.isFinite(rawRect.y) ||
      !Number.isFinite(rawRect.width) ||
      !Number.isFinite(rawRect.height) ||
      rawRect.width <= 0 ||
      rawRect.height <= 0
    ) {
      diagnostics.unsupportedFields.push({
        pageIndex: 0,
        fieldName: rawFieldName,
        type: 'INVALID_RECT',
        reason: `Field has invalid geometry: x=${rawRect.x}, y=${rawRect.y}, w=${rawRect.width}, h=${rawRect.height}`,
      });
      continue;
    }

    const rect: PdfRect = {
      x: rawRect.x,
      y: rawRect.y,
      width: rawRect.width,
      height: rawRect.height,
    };

    // 4. Детерминированное разрешение страницы через pdf-lib
    const pageIndex = resolveWidgetPageIndex(doc, widget.dict, pages);
    if (pageIndex === -1) {
      throw new AcroFormPageResolutionError(rawFieldName);
    }

    // 5. Извлечение значения и параметров оформления
    let value: string | boolean = '';
    let fontSize: number | undefined;

    if (isText) {
      const tf = field as PDFTextField;
      value = tf.getText() || '';
      try {
        const da = tf.acroField.getDefaultAppearance();
        fontSize = parseFontSizeFromDA(da);
      } catch {
        // Игнорируем ошибки парсинга DA
      }
    } else if (isCheck) {
      value = (field as PDFCheckBox).isChecked();
    }

    extractedFields.push({
      id: crypto.randomUUID(),
      name: rawFieldName,
      type: isText ? 'TEXT' : 'CHECKBOX',
      pageIndex,
      rect,
      value,
      required: field.isRequired(),
      readOnly: field.isReadOnly(),
      fontSize,
      importedFromAcroForm: true,
      detectionSource: 'ACROFORM',
    });
  }

  return { fields: extractedFields, diagnostics };
}

// Алиас для обратной совместимости вызовов
export const readAcroFormFields = extractAcroFieldsRobust;
