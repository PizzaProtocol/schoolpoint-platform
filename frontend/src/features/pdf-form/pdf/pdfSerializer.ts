import fontkit from '@pdf-lib/fontkit';
import {
  PDFDocument,
  PDFName,
  PDFArray,
  PDFDict,
  PDFPage,
  PDFContext,
  PDFRef,
  rgb,
  degrees,
  pushGraphicsState,
  popGraphicsState,
  setGraphicsState,
  setLineWidth,
  setLineCap,
  setLineJoin,
  LineCapStyle,
  LineJoinStyle,
  moveTo,
  lineTo,
  stroke,
  setStrokingColor,
  setFillingColor,
  rectangle,
  fill,
} from 'pdf-lib';
import type { PDFFont } from 'pdf-lib';
import type { EditorSnapshot } from '../model/types';
import { DEFAULT_PDF_FIELD_FONT_SIZE_PT } from '../model/types';
import { isMultilineTextField } from '../model/fieldConstraints';
import type { PdfAnnotation } from '../model/annotationTypes';
import PT_SANS_REGULAR_URL from '../assets/fonts/PT-Sans-Regular.ttf?url';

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
 * Soft-wrap only overlong unbroken tokens with hard newlines for the
 * multiline appearance stream. Explicit newlines and normal word wrapping stay
 * untouched (pdf-lib wraps on spaces itself). The stored field value is
 * restored afterwards, so /V keeps the original user text.
 */
function wrapLongMultilineTokensForAppearance(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
): string {
  if (!text || !Number.isFinite(maxWidth) || maxWidth <= 0) return text;
  const lines = text.split(/\r\n|\r|\n|\f|\u000B/);
  const out: string[] = [];
  for (const line of lines) {
    const tokens = line.match(/\S+|\s+/g) ?? [];
    const transformed = tokens.map((token) => {
      if (/^\s+$/.test(token)) return token;
      if (font.widthOfTextAtSize(token, fontSize) <= maxWidth) return token;
      const chunks: string[] = [];
      let current = '';
      for (const ch of Array.from(token)) {
        if (current && font.widthOfTextAtSize(current + ch, fontSize) > maxWidth) {
          chunks.push(current);
          current = ch;
        } else {
          current += ch;
        }
      }
      if (current) chunks.push(current);
      return chunks.join('\n');
    }).join('');
    out.push(transformed);
  }
  return out.join('\n');
}

/**
 * Парсит textColor из модели (#RRGGBB, а также #RGB, если допускается в UI)
 * в нормализованный pdf-lib Color [0..1] (rgb(r, g, b)).
 *
 * Если textColor не задан (null / undefined / "") или невалиден — возвращает
 * безопасный дефолт rgb(0, 0, 0) (чёрный), чтобы экспорт не падал.
 */
function parseTextColor(
  textColor: string | undefined | null
): ReturnType<typeof rgb> {
  if (!textColor) return rgb(0, 0, 0);

  let c = textColor.trim();
  if (!c.startsWith('#')) c = '#' + c;

  const hex = c.slice(1).replace(/[^0-9a-fA-F]/g, '');

  if (hex.length === 3) {
    // #RGB → #RRGGBB
    const expanded = hex.split('').map((ch) => ch + ch).join('');
    return rgb(
      parseInt(expanded.slice(0, 2), 16) / 255,
      parseInt(expanded.slice(2, 4), 16) / 255,
      parseInt(expanded.slice(4, 6), 16) / 255,
    );
  }

  if (hex.length === 6) {
    return rgb(
      parseInt(hex.slice(0, 2), 16) / 255,
      parseInt(hex.slice(2, 4), 16) / 255,
      parseInt(hex.slice(4, 6), 16) / 255,
    );
  }

  // Невалидный цвет → дефолт чёрный
  return rgb(0, 0, 0);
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
  /** Optional authored annotations (canonical source-page indices). */
  annotations?: readonly PdfAnnotation[];
}

function assertFiniteNumber(value: unknown, label: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(
      `Invalid PDF export snapshot: ${label} must be a finite number (got ${String(value)})`
    );
  }
}

function assertPositiveNumber(value: unknown, label: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(
      `Invalid PDF export snapshot: ${label} must be a finite positive number (got ${String(value)})`
    );
  }
}

function validateSourcePageIndices(
  pageCount: number,
  sourcePageIndices: readonly number[] | null
): Map<number, number> | null {
  if (sourcePageIndices == null) return null;
  if (!Array.isArray(sourcePageIndices) || sourcePageIndices.length === 0) {
    throw new Error(
      'Invalid sourcePageIndices: page selection must contain at least one page (empty page list is not allowed)'
    );
  }
  const indexMap = new Map<number, number>();
  for (let i = 0; i < sourcePageIndices.length; i++) {
    const sourceIndex = sourcePageIndices[i];
    if (!Number.isInteger(sourceIndex)) {
      throw new Error(
        `Invalid sourcePageIndices: page index at position ${i} must be an integer (got ${String(sourceIndex)})`
      );
    }
    if (sourceIndex < 0 || sourceIndex >= pageCount) {
      throw new Error(
        `Invalid sourcePageIndices: page index ${sourceIndex} is out of range 0..${pageCount - 1}`
      );
    }
    if (indexMap.has(sourceIndex)) {
      throw new Error(
        `Invalid sourcePageIndices: duplicate page index ${sourceIndex}`
      );
    }
    indexMap.set(sourceIndex, i);
  }
  return indexMap;
}

function assertValidPageIndex(
  pageIndex: unknown,
  label: string,
  pageCount: number,
  indexMap: Map<number, number> | null
): asserts pageIndex is number {
  if (!Number.isInteger(pageIndex)) {
    throw new Error(
      `Invalid PDF export snapshot: ${label} has non-integer pageIndex ${String(pageIndex)}`
    );
  }
  const index = pageIndex as number;
  if (index < 0 || index >= pageCount) {
    throw new Error(
      `Invalid PDF export snapshot: ${label} has invalid pageIndex ${index} (document has ${pageCount} pages)`
    );
  }
  if (indexMap != null && !indexMap.has(index)) {
    throw new Error(
      `Invalid PDF export snapshot: ${label} has pageIndex ${index} which is not included in sourcePageIndices`
    );
  }
}

function validateFieldsBeforeMutation(
  fields: readonly EditorSnapshot['fields'][number][],
  pageCount: number,
  indexMap: Map<number, number> | null
): void {
  const seenIds = new Set<string>();
  for (const field of fields) {
    const label = `field "${String(field?.name ?? field?.id ?? '?')}"`;
    if (typeof field?.id !== 'string' || field.id.length === 0) {
      throw new Error(`Invalid PDF export snapshot: ${label} has an empty id`);
    }
    if (seenIds.has(field.id)) {
      throw new Error(`Duplicate field ID detected in snapshot: ${field.id}`);
    }
    seenIds.add(field.id);
    if (field.type !== 'TEXT' && field.type !== 'CHECKBOX' && field.type !== 'TRUE_FALSE') {
      throw new Error(
        `Invalid PDF export snapshot: ${label} has unsupported type "${String(field.type)}"`
      );
    }
    assertValidPageIndex(field.pageIndex, label, pageCount, indexMap);
    if (!field.rect || typeof field.rect !== 'object') {
      throw new Error(`Invalid PDF export snapshot: ${label} has no rect`);
    }
    assertFiniteNumber(field.rect.x, `${label} rect.x`);
    assertFiniteNumber(field.rect.y, `${label} rect.y`);
    assertPositiveNumber(field.rect.width, `${label} rect.width`);
    assertPositiveNumber(field.rect.height, `${label} rect.height`);
    if (field.fontSize != null) {
      assertFiniteNumber(field.fontSize, `${label} fontSize`);
      if (field.fontSize <= 0) {
        throw new Error(
          `Invalid PDF export snapshot: ${label} fontSize must be positive (got ${field.fontSize})`
        );
      }
    }
  }
}

function validateAnnotationsBeforeMutation(
  annotations: readonly PdfAnnotation[],
  pageCount: number,
  indexMap: Map<number, number> | null
): void {
  const seenIds = new Set<string>();
  for (const annotation of annotations) {
    const label = `annotation "${String(annotation?.id ?? '?')}"`;
    if (typeof annotation?.id !== 'string' || annotation.id.length === 0) {
      throw new Error(`Invalid PDF export snapshot: ${label} has an empty id`);
    }
    if (seenIds.has(annotation.id)) {
      throw new Error(`Duplicate annotation ID detected in snapshot: ${annotation.id}`);
    }
    seenIds.add(annotation.id);
    assertValidPageIndex(annotation.pageIndex, label, pageCount, indexMap);
    if (typeof annotation.color !== 'string' || annotation.color.trim().length === 0) {
      throw new Error(`Invalid PDF export snapshot: ${label} has an empty color`);
    }
    assertFiniteNumber(annotation.opacity, `${label} opacity`);
    if (annotation.opacity < 0 || annotation.opacity > 1) {
      throw new Error(
        `Invalid PDF export snapshot: ${label} opacity must be within 0..1 (got ${annotation.opacity})`
      );
    }
    assertFiniteNumber(annotation.sortOrder, `${label} sortOrder`);

    if (annotation.type === 'PENCIL' || annotation.type === 'BRUSH') {
      if (!Array.isArray(annotation.points) || annotation.points.length < 2) {
        throw new Error(
          `Invalid PDF export snapshot: ${label} ${annotation.type} requires at least 2 points`
        );
      }
      annotation.points.forEach((point, index) => {
        assertFiniteNumber(point?.x, `${label} points[${index}].x`);
        assertFiniteNumber(point?.y, `${label} points[${index}].y`);
      });
      assertPositiveNumber(annotation.width, `${label} width`);
    } else if (annotation.type === 'HIGHLIGHT') {
      if (!Array.isArray(annotation.rects) || annotation.rects.length === 0) {
        throw new Error(
          `Invalid PDF export snapshot: ${label} HIGHLIGHT requires at least one rect`
        );
      }
      annotation.rects.forEach((rect, index) => {
        assertFiniteNumber(rect?.x, `${label} rects[${index}].x`);
        assertFiniteNumber(rect?.y, `${label} rects[${index}].y`);
        assertPositiveNumber(rect?.width, `${label} rects[${index}].width`);
        assertPositiveNumber(rect?.height, `${label} rects[${index}].height`);
      });
    } else if (annotation.type === 'TEXT_BOX') {
      if (typeof annotation.text !== 'string') {
        throw new Error(`Invalid PDF export snapshot: ${label} TEXT_BOX requires text`);
      }
      assertFiniteNumber(annotation.fontSize, `${label} fontSize`);
      if (annotation.fontSize <= 0) {
        throw new Error(
          `Invalid PDF export snapshot: ${label} fontSize must be positive (got ${annotation.fontSize})`
        );
      }
      if (!Array.isArray(annotation.points) || annotation.points.length < 1) {
        throw new Error(
          `Invalid PDF export snapshot: ${label} TEXT_BOX requires an anchor point`
        );
      }
      annotation.points.forEach((point, index) => {
        assertFiniteNumber(point?.x, `${label} points[${index}].x`);
        assertFiniteNumber(point?.y, `${label} points[${index}].y`);
      });
      if (annotation.rects != null) {
        if (!Array.isArray(annotation.rects)) {
          throw new Error(`Invalid PDF export snapshot: ${label} rects must be an array`);
        }
        annotation.rects.forEach((rect, index) => {
          assertFiniteNumber(rect?.x, `${label} rects[${index}].x`);
          assertFiniteNumber(rect?.y, `${label} rects[${index}].y`);
          assertPositiveNumber(rect?.width, `${label} rects[${index}].width`);
          assertPositiveNumber(rect?.height, `${label} rects[${index}].height`);
        });
      }
    } else {
      throw new Error(
        `Invalid PDF export snapshot: ${label} has unsupported type "${String((annotation as { type?: unknown }).type)}"`
      );
    }
  }
}

function applyPageSelection(
  pdfDoc: PDFDocument,
  sourcePageIndices: readonly number[] | null
): void {
  if (sourcePageIndices == null) return;
  const pageCount = pdfDoc.getPageCount();
  const isIdentity =
    sourcePageIndices.length === pageCount &&
    sourcePageIndices.every((sourceIndex, index) => sourceIndex === index);
  if (isIdentity) return;

  const pages = pdfDoc.getPages();
  const selectedPages = sourcePageIndices.map((sourceIndex) => pages[sourceIndex]);
  // Remove from highest index to keep catalog page-tree operations stable, then
  // re-insert in the requested (possibly reordered) order.
  for (let i = pages.length - 1; i >= 0; i--) {
    pdfDoc.removePage(i);
  }
  for (let i = 0; i < selectedPages.length; i++) {
    pdfDoc.insertPage(i, selectedPages[i]);
  }
}

const TEXT_BOX_LINE_HEIGHT_RATIO = 1.25;

function normalizePageRotationDegrees(angle: number): number {
  const value = Number.isFinite(angle) ? angle : 0;
  const rounded = Math.round(value / 90) * 90;
  return ((rounded % 360) + 360) % 360;
}

/**
 * Form widget appearances are generated in unrotated PDF user space. On a
 * page with /Rotate 90|180|270 the whole page (including the widget) is
 * rotated for display, so the widget's own appearance must be counter-rotated
 * via /MK /R to keep its text/labels upright and laid out along the visual
 * (rotated) dimensions. /Rect stays canonical in unrotated user space.
 */
function applyPageRotationToWidgets(
  widgets: ReadonlyArray<{
    getOrCreateAppearanceCharacteristics(): { setRotation(rotation: number): void };
  }>,
  page: PDFPage,
): void {
  const pageRotation = normalizePageRotationDegrees(page.getRotation().angle);
  if (pageRotation === 0) return;
  for (const widget of widgets) {
    widget.getOrCreateAppearanceCharacteristics().setRotation(pageRotation);
  }
}

function wrapTextBoxLines(
  text: string,
  fontSize: number,
  maxWidth: number | null,
  font: PDFFont
): string[] {
  const normalized = text.replace(/\r\n?/g, '\n');
  const paragraphs = normalized.split('\n');
  const lines: string[] = [];
  const widthOf = (value: string) => font.widthOfTextAtSize(value, fontSize);

  for (const paragraph of paragraphs) {
    if (maxWidth == null || !Number.isFinite(maxWidth) || maxWidth <= 0) {
      lines.push(paragraph);
      continue;
    }
    if (paragraph.length === 0) {
      lines.push('');
      continue;
    }
    if (widthOf(paragraph) <= maxWidth) {
      lines.push(paragraph);
      continue;
    }
    const words = paragraph.trim().split(/\s+/).filter((word) => word.length > 0);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = '';
    const flush = () => {
      if (current.length > 0) {
        lines.push(current);
        current = '';
      }
    };
    for (const rawWord of words) {
      const candidate = current.length === 0 ? rawWord : `${current} ${rawWord}`;
      if (widthOf(candidate) <= maxWidth) {
        current = candidate;
        continue;
      }
      flush();
      if (widthOf(rawWord) <= maxWidth) {
        current = rawWord;
        continue;
      }
      // Break an overlong word by characters so it never overflows the frame.
      let chunk = '';
      for (const ch of Array.from(rawWord)) {
        const next = chunk + ch;
        if (chunk.length === 0 || widthOf(next) <= maxWidth) {
          chunk = next;
        } else {
          lines.push(chunk);
          chunk = ch;
        }
      }
      current = chunk;
    }
    flush();
  }
  return lines;
}

function opacityGraphicsStateOperators(
  page: PDFPage,
  context: PDFContext,
  opacity: number
): ReturnType<typeof setGraphicsState>[] {
  if (opacity >= 1) return [];
  const gsKey = page.node.newExtGState(
    'GS',
    context.obj({ Type: 'ExtGState', ca: opacity, CA: opacity })
  );
  return [setGraphicsState(gsKey)];
}

function renderAnnotation(
  page: PDFPage,
  context: PDFContext,
  annotation: PdfAnnotation,
  font: PDFFont
): void {
  const color = parseTextColor(annotation.color);

  if (annotation.type === 'PENCIL' || annotation.type === 'BRUSH') {
    const points = annotation.points ?? [];
    const width = annotation.width ?? 1.5;
    if (points.length < 2) return;
    page.pushOperators(
      pushGraphicsState(),
      ...opacityGraphicsStateOperators(page, context, annotation.opacity),
      setStrokingColor(color),
      setLineWidth(width),
      setLineCap(LineCapStyle.Round),
      setLineJoin(LineJoinStyle.Round),
      moveTo(points[0].x, points[0].y),
      ...points.slice(1).map((point) => lineTo(point.x, point.y)),
      stroke(),
      popGraphicsState()
    );
    return;
  }

  if (annotation.type === 'HIGHLIGHT') {
    const rects = annotation.rects ?? [];
    if (rects.length === 0) return;
    page.pushOperators(
      pushGraphicsState(),
      ...opacityGraphicsStateOperators(page, context, annotation.opacity),
      setFillingColor(color),
      ...rects.map((rect) => rectangle(rect.x, rect.y, rect.width, rect.height)),
      fill(),
      popGraphicsState()
    );
    return;
  }

  if (annotation.type === 'TEXT_BOX') {
    const anchor = annotation.points?.[0];
    const fontSize = annotation.fontSize ?? 16;
    const text = annotation.text ?? '';
    if (!anchor || text.length === 0) return;

    const frame = annotation.rects && annotation.rects.length > 0 ? annotation.rects[0] : null;
    const maxWidth = frame && frame.width > 0 ? frame.width : null;
    const lines = wrapTextBoxLines(text, fontSize, maxWidth, font);
    const lineHeight = fontSize * TEXT_BOX_LINE_HEIGHT_RATIO;
    const maxLines = frame && frame.height > 0
      ? Math.max(1, Math.floor(frame.height / lineHeight))
      : lines.length;

    const pageRotation = normalizePageRotationDegrees(page.getRotation().angle);
    const radians = (pageRotation * Math.PI) / 180;
    // Visual "screen-down" direction expressed in unrotated PDF user space.
    const downX = Math.sin(radians);
    const downY = -Math.cos(radians);

    for (let i = 0; i < Math.min(lines.length, maxLines); i++) {
      const line = lines[i];
      if (line.length === 0) continue;
      const baselineOffset = fontSize + i * lineHeight;
      page.drawText(line, {
        x: anchor.x + downX * baselineOffset,
        y: anchor.y + downY * baselineOffset,
        size: fontSize,
        font,
        color,
        opacity: annotation.opacity,
        rotate: degrees(pageRotation),
      });
    }
  }
}

function renderAnnotations(
  pdfDoc: PDFDocument,
  annotations: readonly PdfAnnotation[],
  font: PDFFont
): void {
  if (annotations.length === 0) return;
  const sorted = [...annotations].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id)
  );
  // Mirror UI stacking: ink/highlights below text boxes.
  const drawOrder = [
    ...sorted.filter((annotation) => annotation.type !== 'TEXT_BOX'),
    ...sorted.filter((annotation) => annotation.type === 'TEXT_BOX'),
  ];
  for (const annotation of drawOrder) {
    const page = pdfDoc.getPage(annotation.pageIndex);
    renderAnnotation(page, pdfDoc.context, annotation, font);
  }
}

/**
 * Загружает байты встраиваемого шрифта PT Sans.
 *
 * В браузере шрифт загружается через fetch по публичному URL (витс-бандл
 * копирует файл в assets и выдаёт путь). В Node.js (vitest) в качестве
 * надёжного резерва читается файл напрямую через fs, поскольку в изолированном
 * тестовом окружении нет HTTP-сервера для fetch.
 *
 * Выбрасывает ошибку с понятным сообщением, если шрифт недоступен.
 */
const FONT_FILE_PATH = (() => {
  try {
    return new URL(
      '../assets/fonts/PT-Sans-Regular.ttf',
      import.meta.url
    ).pathname;
  } catch {
    return '';
  }
})();

const FONT_RELATIVE_PATH = 'src/features/pdf-form/assets/fonts/PT-Sans-Regular.ttf';

/**
 * Загружает байты встраиваемого шрифта PT Sans.
 *
 * В браузере шрифт загружается через fetch по публичному URL, который
 * vite-бандл резолвит в скопированный в assets файл. В тестовом
 * окружении (vitest/jsdom) fetch может быть недоступен для локальных
 * файлов — в этом случае выбрасывается понятная ошибка.
 */
async function loadPtSansFontBytes(): Promise<Uint8Array> {
  if (typeof fetch === 'undefined') {
    throw new Error(
      'Не удалось загрузить встраиваемый шрифт PT Sans: fetch не поддерживается в текущем окружении'
    );
  }

  try {
    const response = await fetch(PT_SANS_REGULAR_URL);
    if (!response.ok) {
      throw new Error(
        `Не удалось загрузить файл шрифта PT Sans: ${response.status} ${response.statusText}`
      );
    }
    const buffer = await response.arrayBuffer();
    return new Uint8Array(buffer);
  } catch (err) {
    throw new Error(
      `Не удалось загрузить встраиваемый шрифт PT Sans: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }
}

export async function serializePdf(
  originalBuffer: ArrayBuffer | Uint8Array,
  snapshot: SerializeSnapshot,
  mode: ExportMode
): Promise<Uint8Array> {
  const clonedBuffer = structuredClone(originalBuffer);
  let pdfDoc: PDFDocument;
  try {
    pdfDoc = await PDFDocument.load(clonedBuffer);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (/encrypt/i.test(message) || (err instanceof Error && /encrypt/i.test(err.name))) {
      throw new Error(
        'Не удалось экспортировать PDF: документ защищён паролем или зашифрован (encrypted PDF is not supported)'
      );
    }
    throw err;
  }
  if ((pdfDoc as unknown as { isEncrypted?: boolean }).isEncrypted) {
    throw new Error(
      'Не удалось экспортировать PDF: документ защищён паролем или зашифрован (encrypted PDF is not supported)'
    );
  }

  const context = pdfDoc.context;
  const originalPageCount = pdfDoc.getPageCount();
  if (originalPageCount === 0) {
    throw new Error('Invalid PDF export snapshot: document has no pages');
  }

  // ── Validate BEFORE mutating the PDF ──
  const sourcePageIndices = snapshot.sourcePageIndices;
  const indexMap = validateSourcePageIndices(originalPageCount, sourcePageIndices);
  const snapshotAnnotations = snapshot.annotations ?? [];
  validateFieldsBeforeMutation(snapshot.fields, originalPageCount, indexMap);
  validateAnnotationsBeforeMutation(snapshotAnnotations, originalPageCount, indexMap);

  // ── Page selection/order: source index → final output index ──
  applyPageSelection(pdfDoc, sourcePageIndices);
  const resolveOutputPageIndex = (sourceIndex: number): number =>
    indexMap ? indexMap.get(sourceIndex)! : sourceIndex;

  let fieldsToProcess = snapshot.fields.map((field) => ({
    ...field,
    pageIndex: resolveOutputPageIndex(field.pageIndex),
  }));
  const annotationsToProcess = snapshotAnnotations.map((annotation) => ({
    ...annotation,
    pageIndex: resolveOutputPageIndex(annotation.pageIndex),
  }));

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

  // Зарегистрировать fontkit и внедрить шрифт PT Sans с поддержкой кириллицы
  pdfDoc.registerFontkit(fontkit);
  const fontBytes = await loadPtSansFontBytes();
  const ptSans = await pdfDoc.embedFont(fontBytes, { subset: true });

  // Аннотации рисуются в content stream текущих страниц (до flatten, чтобы
  // поля формы оставались поверх). Координаты — canonical PDF user space.
  renderAnnotations(pdfDoc, annotationsToProcess, ptSans);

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
      const textColor = parseTextColor(field.textColor);
      const textField = form.createTextField(pdfName);
      textField.addToPage(page, {
        x: field.rect.x,
        y: field.rect.y,
        width: field.rect.width,
        height: field.rect.height,
        borderWidth: 1,
        font: ptSans,
        textColor,
      });
      applyPageRotationToWidgets(textField.acroField.getWidgets(), page);

      const fontSizePt = field.fontSize ?? DEFAULT_PDF_FIELD_FONT_SIZE_PT;
      const originalText = String(field.value ?? '');
      // On pages with /Rotate 90|270 the widget's canonical /Rect has its
      // visual width and height swapped (see /MK /R above). Multiline
      // detection and appearance wrapping must use the visual dimensions,
      // otherwise a wide visual field is treated as narrow and long text is
      // hard-wrapped into multiple lines.
      const pageRotation = normalizePageRotationDegrees(page.getRotation().angle);
      const visualRect =
        pageRotation === 90 || pageRotation === 270
          ? { ...field.rect, width: field.rect.height, height: field.rect.width }
          : field.rect;
      const multiline = isMultilineTextField({ ...field, rect: visualRect });
      textField.setFontSize(fontSizePt);
      if (multiline) {
        textField.enableMultiline();
      }
      textField.updateAppearances(ptSans);
      if (multiline) {
        // Appearance wraps long unbroken Cyrillic tokens safely; after the
        // stream is generated restore the canonical original value in /V.
        const appearanceText = wrapLongMultilineTokensForAppearance(
          originalText,
          ptSans,
          fontSizePt,
          Math.max(1, visualRect.width - 4),
        );
        textField.setText(appearanceText);
        textField.updateAppearances(ptSans);
        if (appearanceText !== originalText) {
          textField.setText(originalText);
          // setText marks the field dirty; clear it so save()/flatten() reuse
          // our PT Sans appearance instead of regenerating with Helvetica.
          (textField as unknown as { markAsClean: () => void }).markAsClean();
        }
      } else {
        textField.setText(originalText);
        textField.updateAppearances(ptSans);
      }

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
      applyPageRotationToWidgets(checkBox.acroField.getWidgets(), page);

      if (field.value === true) {
        checkBox.check();
      } else {
        checkBox.uncheck();
      }
      checkBox.updateAppearances();

      if (field.required) checkBox.enableRequired();
      if (field.readOnly) checkBox.enableReadOnly();
    } else if (field.type === 'TRUE_FALSE') {
      // TRUE_FALSE — это один логический переключатель в одном rect с тремя
      // состояниями: '' (не отвечено) → 'T' → 'F' (см. TrueFalseSelector и
      // PdfFieldWidget на фронтенде). Одному rect соответствует одно
      // AcroForm-поле → PDFCheckBox (Вариант 1), а не PDFRadioGroup с двумя
      // опциями (UI не имеет отдельных зон/кнопок True и False).
      //
      // Нормализация значения следует canonical model (trueFalse.ts):
      // '' / 'false' / 'F' → не отмечено; 'true' / 'T' → отмечено. Пустое
      // значение '' не должно падать — это валидное состояние "не отвечено".
      const checkBox = form.createCheckBox(pdfName);
      checkBox.addToPage(page, {
        x: field.rect.x,
        y: field.rect.y,
        width: field.rect.width,
        height: field.rect.height,
        borderWidth: 1,
      });
      applyPageRotationToWidgets(checkBox.acroField.getWidgets(), page);

      const tfValue = String(field.value ?? '')
        .trim()
        .toUpperCase();
      if (tfValue === 'TRUE' || tfValue === 'T') {
        checkBox.check();
      } else {
        // '' (пусто), 'FALSE', 'F', '0' и любое иное значение → unchecked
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
