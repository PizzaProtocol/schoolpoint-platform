import type {
  EditorState,
  EditorAction,
  EditorSnapshot,
  PdfExerciseField,
  PdfPageBounds,
  PdfRect,
} from './types';
import { INITIAL_STATE } from './types';
import { isValidPdfRect } from '../pdf/pdfCoordinates';
import { isValidPdfAnnotation } from './annotationTypes';
import { DEFAULT_PDF_FIELD_FONT_SIZE_PT } from './types';
import { clampFontSizePt } from './pdfFieldConstraints';

import {
  MIN_FIELD_SIZE,
  MIN_FIELD_WIDTH,
  MIN_FIELD_HEIGHT,
  MIN_CHECKBOX_WIDTH,
  MIN_CHECKBOX_HEIGHT,
} from './fieldConstraints';

function snapshot(state: EditorState): EditorSnapshot {
  return {
    fields: structuredClone(state.fields),
    annotations: structuredClone(state.annotations),
    sourcePageIndices: state.sourcePageIndices != null
      ? [...state.sourcePageIndices]
      : null,
  };
}

function fieldRectsIoU(a: PdfRect, b: PdfRect): number {
  const ix0 = Math.max(a.x, b.x);
  const iy0 = Math.max(a.y, b.y);
  const ix1 = Math.min(a.x + a.width, b.x + b.width);
  const iy1 = Math.min(a.y + a.height, b.y + b.height);
  const inter = Math.max(0, ix1 - ix0) * Math.max(0, iy1 - iy0);
  if (inter <= 0) return 0;
  const union = a.width * a.height + b.width * b.height - inter;
  return union > 0 ? inter / union : 0;
}

function isDuplicateField(
  candidate: PdfExerciseField,
  existing: readonly PdfExerciseField[],
  iouThreshold = 0.5,
): boolean {
  return existing.some(
    (f) =>
      f.id === candidate.id ||
      (f.pageIndex === candidate.pageIndex && fieldRectsIoU(f.rect, candidate.rect) >= iouThreshold),
  );
}

/**
 * Доменный валидатор геометрии.
 * Гарантирует минимум ширины 20pt / высоты 8pt (inline 8pt) и неотрицательные координаты.
 * Если размеры страницы известны — удерживает поле в границах страницы.
 * Phase 8: CHECKBOX сохраняет оригинальную геометрию 5-40pt — минимум 5pt, не 20.
 */
type PageDims = { x?: number; y?: number; width: number; height: number };

function dimsToBounds(dims: PageDims | undefined): PdfPageBounds | undefined {
  if (!dims || !Number.isFinite(dims.width) || !Number.isFinite(dims.height)) return undefined;
  if (dims.width <= 0 || dims.height <= 0) return undefined;
  return { x: dims.x ?? 0, y: dims.y ?? 0, width: dims.width, height: dims.height };
}

function resolveReducerBounds(
  pageWidthOrBounds: number | PdfPageBounds | undefined,
  pageHeight: number | undefined,
  pageBounds: PdfPageBounds | undefined,
  isCheckbox: boolean | undefined
): { bounds: PdfPageBounds | null; isCheckbox: boolean | undefined } {
  if (typeof pageWidthOrBounds === 'object' && pageWidthOrBounds !== null) {
    return {
      bounds: pageWidthOrBounds,
      isCheckbox: typeof pageHeight === 'boolean' ? pageHeight : isCheckbox,
    };
  }
  if (pageBounds && Number.isFinite(pageBounds.width) && Number.isFinite(pageBounds.height) && pageBounds.width > 0 && pageBounds.height > 0) {
    return { bounds: pageBounds, isCheckbox };
  }
  if (typeof pageWidthOrBounds === 'number' && typeof pageHeight === 'number' && pageWidthOrBounds > 0 && pageHeight > 0) {
    return { bounds: { x: 0, y: 0, width: pageWidthOrBounds, height: pageHeight }, isCheckbox };
  }
  return { bounds: null, isCheckbox };
}

function clampToPage(
  rect: PdfRect,
  pageWidth?: number | PdfPageBounds,
  pageHeight?: number | boolean,
  isCheckbox?: boolean,
  pageBounds?: PdfPageBounds
): PdfRect {
  const resolved = resolveReducerBounds(
    pageWidth,
    typeof pageHeight === 'number' ? pageHeight : undefined,
    pageBounds,
    isCheckbox
  );
  const bounds = resolved.bounds;
  const checkbox = resolved.isCheckbox;
  const minW = checkbox ? MIN_CHECKBOX_WIDTH : MIN_FIELD_SIZE;
  const minH = checkbox ? MIN_CHECKBOX_HEIGHT : MIN_FIELD_HEIGHT;
  const width = Math.max(minW, rect.width);
  const height = Math.max(minH, rect.height);
  const minX = bounds ? bounds.x : 0;
  const minY = bounds ? bounds.y : 0;
  let x = Math.max(minX, rect.x);
  let y = Math.max(minY, rect.y);

  if (bounds) {
    x = Math.min(x, Math.max(minX, bounds.x + bounds.width - width));
    y = Math.min(y, Math.max(minY, bounds.y + bounds.height - height));
  }

  return { x, y, width, height };
}

/**
 * Валидатор для RESIZE: сохраняет противоположный якорь при clamp к границам страницы.
 * - x<minX → сохраняет right (уменьшает width)
 * - y<minY → сохраняет top (уменьшает height)
 * - x+width>maxX → сохраняет left (уменьшает width)
 * - y+height>maxY → сохраняет bottom (уменьшает height)
 * Это корректно для всех 4 угловых handles (см. domResizeToPdfRect).
 */
function clampResizeToPage(
  rect: PdfRect,
  pageWidth?: number | PdfPageBounds,
  pageHeight?: number | boolean,
  isCheckbox?: boolean,
  pageBounds?: PdfPageBounds
): PdfRect {
  const resolved = resolveReducerBounds(
    pageWidth,
    typeof pageHeight === 'number' ? pageHeight : undefined,
    pageBounds,
    isCheckbox
  );
  const bounds = resolved.bounds;
  const checkbox = resolved.isCheckbox;
  const minW = checkbox ? MIN_CHECKBOX_WIDTH : MIN_FIELD_WIDTH;
  const minH = checkbox ? MIN_CHECKBOX_HEIGHT : MIN_FIELD_HEIGHT;
  let { x, y, width, height } = rect;
  width = Math.max(minW, width);
  height = Math.max(minH, height);

  const minX = bounds ? bounds.x : 0;
  const minY = bounds ? bounds.y : 0;
  const maxX = bounds ? bounds.x + bounds.width : undefined;
  const maxY = bounds ? bounds.y + bounds.height : undefined;

  if (x < minX) {
    width += x - minX; // x negative relative to bounds → shrink width preserving right
    x = minX;
    width = Math.max(width, minW);
  }
  if (y < minY) {
    height += y - minY; // y negative relative to bounds → shrink height preserving top
    y = minY;
    height = Math.max(height, minH);
  }
  if (maxX !== undefined && x + width > maxX) {
    width = maxX - x; // preserve left
    width = Math.max(width, minW);
    if (x + width > maxX) {
      x = Math.max(minX, maxX - width);
    }
  }
  if (maxY !== undefined && y + height > maxY) {
    height = maxY - y; // preserve bottom
    height = Math.max(height, minH);
    if (y + height > maxY) {
      y = Math.max(minY, maxY - height);
    }
  }
  return { x, y, width, height };
}

function normalizeTextColor(color: string): string {
  if (!color) return '#000000';
  let c = color.trim();
  if (!c.startsWith('#')) c = '#' + c;
  const hex = c.slice(1).replace(/[^0-9a-fA-F]/g, '').toLowerCase();
  if (hex.length === 3) return '#' + hex.split('').map((ch) => ch + ch).join('');
  if (hex.length === 6) return '#' + hex;
  if (hex.length > 6) return '#' + hex.slice(0, 6);
  return '#000000';
}

export function editorReducer(
  state: EditorState = INITIAL_STATE,
  action: EditorAction
): EditorState {
  let nextState: EditorState | null;
  let result: EditorState;
  switch (action.type) {
    // -------------------------------------------------------------
    // РЕЖИМЫ И НАВИГАЦИЯ
    // -------------------------------------------------------------
    case 'SET_MODE': {
      const shouldResetTool = action.mode !== 'DESIGN' && (state.annotationTool === 'PENCIL' || state.annotationTool === 'BRUSH' || state.annotationTool === 'ERASER');
      result = {
        ...state,
        mode: action.mode,
        selectedFieldId: null,
        annotationTool: shouldResetTool ? 'SELECT' : state.annotationTool,
      } as EditorState;
      nextState = result;
      break;
    }

    case 'SET_CURRENT_PAGE':
      result = { ...state, currentPageIndex: action.pageIndex };
      nextState = result;
      break;

    case 'SET_TOTAL_PAGES':
      result = { ...state, totalPages: action.totalPages };
      nextState = result;
      break;

    case 'SET_PAGE_DIMENSIONS': {
      const rawBounds: PdfPageBounds | null = action.bounds != null
        ? {
            x: action.bounds.x ?? 0,
            y: action.bounds.y ?? 0,
            width: action.bounds.width,
            height: action.bounds.height,
          }
        : (typeof action.width === 'number' && typeof action.height === 'number'
            ? {
                x: action.x ?? 0,
                y: action.y ?? 0,
                width: action.width,
                height: action.height,
              }
            : null);
      if (
        !rawBounds ||
        !Number.isFinite(rawBounds.x) ||
        !Number.isFinite(rawBounds.y) ||
        !Number.isFinite(rawBounds.width) ||
        !Number.isFinite(rawBounds.height) ||
        rawBounds.width <= 0 ||
        rawBounds.height <= 0
      ) {
        nextState = state;
        break;
      }
      const existing = state.pageDimensions[action.pageIndex];
      const sameDims = existing != null
        && existing.width === rawBounds.width
        && existing.height === rawBounds.height
        && (existing.x ?? 0) === rawBounds.x
        && (existing.y ?? 0) === rawBounds.y;
      if (sameDims) {
        let needNormalize = false;
        for (const f of state.fields) {
          if (f.pageIndex !== action.pageIndex) continue;
          if (!isValidPdfRect(f.rect)) continue;
          const normalized = clampToPage(f.rect, rawBounds, f.type === 'CHECKBOX');
          if (
            normalized.x !== f.rect.x ||
            normalized.y !== f.rect.y ||
            normalized.width !== f.rect.width ||
            normalized.height !== f.rect.height
          ) {
            needNormalize = true;
            break;
          }
        }
        if (!needNormalize) {
          nextState = state;
          break;
        }
      }
      const nextDims = {
        ...state.pageDimensions,
        [action.pageIndex]: {
          x: rawBounds.x,
          y: rawBounds.y,
          width: rawBounds.width,
          height: rawBounds.height,
        },
      };
      const normalizedFields = state.fields.map((f) => {
        if (f.pageIndex !== action.pageIndex) return f;
        if (!isValidPdfRect(f.rect)) return f;
        const normalized = clampToPage(f.rect, rawBounds, f.type === 'CHECKBOX');
        return { ...f, rect: normalized };
      });
      if (sameDims) {
        let fieldsChanged = false;
        for (let i = 0; i < state.fields.length; i++) {
          const a = state.fields[i];
          const b = normalizedFields[i];
          if (a !== b) { fieldsChanged = true; break; }
          if (a.pageIndex === action.pageIndex) {
            if (a.rect.x !== b.rect.x || a.rect.y !== b.rect.y || a.rect.width !== b.rect.width || a.rect.height !== b.rect.height) { fieldsChanged = true; break; }
          }
        }
        if (!fieldsChanged) {
          nextState = state;
          break;
        }
      }
      result = {
        ...state,
        pageDimensions: nextDims,
        fields: normalizedFields,
      };
      nextState = result;
      break;
    }

    case 'DELETE_PAGE': {
      const currentIndices = state.sourcePageIndices != null
        ? [...state.sourcePageIndices]
        : Array.from({ length: state.totalPages }, (_, i) => i);
      if (currentIndices.length <= 1) {
        nextState = state;
        break;
      }
      if (!currentIndices.includes(action.sourcePageIndex)) {
        nextState = state;
        break;
      }
      const snap = snapshot(state);
      const updatedIndices = currentIndices.filter((i) => i !== action.sourcePageIndex);
      const updatedFields = state.fields.filter((f) => f.pageIndex !== action.sourcePageIndex);
      const updatedAnnotations = state.annotations.filter((a) => a.pageIndex !== action.sourcePageIndex);
      const deletedPosition = currentIndices.indexOf(action.sourcePageIndex);
      let newCurrentPageIndex = state.currentPageIndex;
      if (newCurrentPageIndex >= updatedIndices.length) {
        newCurrentPageIndex = updatedIndices.length - 1;
      } else if (newCurrentPageIndex > deletedPosition) {
        newCurrentPageIndex = newCurrentPageIndex - 1;
      }
      result = {
        ...state,
        sourcePageIndices: updatedIndices,
        fields: updatedFields,
        annotations: updatedAnnotations,
        totalPages: updatedIndices.length,
        currentPageIndex: Math.max(0, newCurrentPageIndex),
        selectedFieldId: null,
        undoStack: [...state.undoStack, snap],
        redoStack: [],
      };
      nextState = result;
      break;
    }

    case 'ADD_PAGES': {
      // Snapshot for undo (binary not included — see requirement limitation)
      const snap = snapshot(state);
      // Cleanup pageDimensions for removed pages is not needed; for added pages dimensions will be loaded lazily
      result = {
        ...state,
        sourcePageIndices: action.sourcePageIndices != null ? [...action.sourcePageIndices] : null,
        totalPages: action.totalPages,
        // keep currentPageIndex unchanged; clamp if needed
        currentPageIndex: Math.min(state.currentPageIndex, Math.max(0, action.totalPages - 1)),
        selectedFieldId: null,
        undoStack: [...state.undoStack, snap],
        redoStack: [],
      };
      nextState = result;
      break;
    }

    case 'SELECT_FIELD':
      result = { ...state, selectedFieldId: action.fieldId };
      nextState = result;
      break;

    case 'SET_FIELDS': {
      const validated = action.fields.filter((f) => {
        if (!isValidPdfRect(f.rect)) {
          if (import.meta.env.DEV) {
            console.warn(
              '[pdf-form] SET_FIELDS dropped invalid rect',
              { id: f.id, name: f.name, type: f.type, pageIndex: f.pageIndex, rect: f.rect },
            );
          }
          return false;
        }
        if (!Number.isInteger(f.pageIndex) || f.pageIndex < 0) {
          if (import.meta.env.DEV) {
            console.warn(
              '[pdf-form] SET_FIELDS dropped invalid pageIndex',
              { id: f.id, name: f.name, type: f.type, pageIndex: f.pageIndex, rect: f.rect },
            );
          }
          return false;
        }
        return true;
      }).map((f) => {
        const dims = state.pageDimensions?.[f.pageIndex];
        const isCb = f.type === 'CHECKBOX';
        const bounds = dimsToBounds(dims);
        if (bounds) {
          const normalized = clampToPage(f.rect, bounds, isCb);
          return { ...f, rect: normalized };
        }
        const minW = isCb ? MIN_CHECKBOX_WIDTH : MIN_FIELD_WIDTH;
        const minH = isCb ? MIN_CHECKBOX_HEIGHT : MIN_FIELD_HEIGHT;
        const width = Math.max(minW, f.rect.width);
        const height = Math.max(minH, f.rect.height);
        if (width !== f.rect.width || height !== f.rect.height) {
          return { ...f, rect: { ...f.rect, width, height } };
        }
        return { ...f, rect: { ...f.rect } };
      });
      // Preserve annotations across SET_FIELDS — do not clear them. Existing undo/redo cleared per spec for fields import.
      result = {
        ...state,
        fields: structuredClone(validated),
        selectedFieldId: null,
        // annotations intentionally preserved; undoStack cleared but snapshot included annotations via future ops
        undoStack: [],
        redoStack: [],
      };
      nextState = result;
      break;
    }

    case 'MERGE_DETECTED_FIELDS': {
      const incoming = action.fields ?? [];
      const replaceNonAcroForm = action.replaceNonAcroForm === true;
      if (incoming.length === 0 && !replaceNonAcroForm) {
        nextState = state;
        break;
      }

      const validated = incoming
        .filter((f) => {
          if (!isValidPdfRect(f.rect)) {
            if (import.meta.env.DEV) {
              console.warn(
                '[pdf-form] MERGE_DETECTED_FIELDS dropped invalid rect',
                { id: f.id, name: f.name, type: f.type, pageIndex: f.pageIndex, rect: f.rect },
              );
            }
            return false;
          }
          if (!Number.isInteger(f.pageIndex) || f.pageIndex < 0) {
            if (import.meta.env.DEV) {
              console.warn(
                '[pdf-form] MERGE_DETECTED_FIELDS dropped invalid pageIndex',
                { id: f.id, name: f.name, type: f.type, pageIndex: f.pageIndex, rect: f.rect },
              );
            }
            return false;
          }
          return true;
        })
        .map((f) => {
          const dims = state.pageDimensions?.[f.pageIndex];
          const isCb = f.type === 'CHECKBOX';
          const bounds = dimsToBounds(dims);
          if (bounds) {
            return { ...f, rect: clampToPage(f.rect, bounds, isCb) };
          }
          const minW = isCb ? MIN_CHECKBOX_WIDTH : MIN_FIELD_WIDTH;
          const minH = isCb ? MIN_CHECKBOX_HEIGHT : MIN_FIELD_HEIGHT;
          const width = Math.max(minW, f.rect.width);
          const height = Math.max(minH, f.rect.height);
          return {
            ...f,
            rect: {
              ...f.rect,
              width,
              height,
            },
          };
        });

      const baseFields = replaceNonAcroForm
        ? state.fields.filter((f) => f.importedFromAcroForm === true)
        : state.fields;
      const mergedFields: PdfExerciseField[] = [...baseFields];
      for (const field of validated) {
        if (isDuplicateField(field, mergedFields)) continue;
        mergedFields.push(field);
      }

      const unchanged =
        mergedFields.length === state.fields.length &&
        mergedFields.every((f, idx) => {
          const prev = state.fields[idx];
          return prev != null
            && prev.id === f.id
            && prev.rect.x === f.rect.x
            && prev.rect.y === f.rect.y
            && prev.rect.width === f.rect.width
            && prev.rect.height === f.rect.height;
        });
      if (unchanged && validated.every((f) => isDuplicateField(f, state.fields))) {
        nextState = state;
        break;
      }

      const snap = snapshot(state);
      result = {
        ...state,
        fields: mergedFields,
        selectedFieldId: null,
        undoStack: [...state.undoStack, snap],
        redoStack: [],
      };
      nextState = result;
      break;
    }

    // -------------------------------------------------------------
    // ВВОД ЗНАЧЕНИЙ (СТРОГО FILL; DESIGN — только конструктор, без инпутов ответов)
    // -------------------------------------------------------------
    case 'UPDATE_FIELD_VALUE': {
      if (state.mode !== 'FILL') {
        nextState = state;
        break;
      }

      // Принимаем оба возможных варианта ключа id из экшена для надежности
      const targetId = (action as unknown as { fieldId?: string; id?: string }).fieldId ?? (action as unknown as { fieldId?: string; id?: string }).id;
      if (!targetId) {
        nextState = state;
        break;
      }

      let hasChanges = false;
      const updatedFields = state.fields.map((f) => {
        if (f.id === targetId) {
          // Если значение реально отличается — обновляем
          if (f.value !== action.value) {
            hasChanges = true;
            return { ...f, value: action.value };
          }
        }
        return f;
      });

      // Если ничего не изменилось, возвращаем стейт без лишних рендеров
      if (!hasChanges) {
        nextState = state;
        break;
      }

      result = {
        ...state,
        fields: updatedFields,
      };
      nextState = result;
      break;
    }

    // -------------------------------------------------------------
    // СТРУКТУРНЫЕ ОПЕРАЦИИ (СТРОГО DESIGN РЕЖИМ)
    // -------------------------------------------------------------
    case 'ADD_FIELD': {
      if (state.mode !== 'DESIGN' && !action.allowInAnyMode) {
        nextState = state;
        break;
      }
      if (state.fields.some((f) => f.id === action.field.id)) {
        nextState = state;
        break;
      }
      const pageDims = state.pageDimensions?.[action.field.pageIndex];
      const isCbAdd = action.field.type === 'CHECKBOX';
      const validatedRect = clampToPage(
        action.field.rect,
        dimsToBounds(pageDims),
        isCbAdd
      );
      const fieldToAdd: PdfExerciseField = {
        ...action.field,
        rect: validatedRect,
      };
      const snap = snapshot(state);
      result = {
        ...state,
        fields: [...state.fields, fieldToAdd],
        selectedFieldId: fieldToAdd.id,
        undoStack: [...state.undoStack, snap],
        redoStack: [],
      };
      nextState = result;
      break;
    }

    case 'CONVERT_TEXT_BOX_TO_FIELD': {
      const source = state.annotations.find(
        (a) => a.id === action.annotationId && a.type === 'TEXT_BOX'
      );
      if (!source) {
        nextState = state;
        break;
      }
      if (state.fields.some((f) => f.id === action.field.id)) {
        nextState = state;
        break;
      }
      const dims = state.pageDimensions?.[action.field.pageIndex];
      const validatedRect = clampToPage(
        action.field.rect,
        dimsToBounds(dims),
        action.field.type === 'CHECKBOX'
      );
      const fieldToAdd: PdfExerciseField = { ...action.field, rect: validatedRect };
      const snap = snapshot(state);
      result = {
        ...state,
        fields: [...state.fields, fieldToAdd],
        annotations: state.annotations.filter((a) => a.id !== action.annotationId),
        selectedFieldId: fieldToAdd.id,
        undoStack: [...state.undoStack, snap],
        redoStack: [],
      };
      nextState = result;
      break;
    }

    case 'DELETE_FIELD': {
      if (state.mode === 'VIEW') {
        nextState = state;
        break;
      }
      const target = state.fields.find((f) => f.id === action.fieldId);
      if (!target) {
        nextState = state;
        break;
      }
      // Не удалять импортированные AcroForm поля — immutable
      if (target.importedFromAcroForm) {
        nextState = state;
        break;
      }
      // Разрешить удаление пользовательских полей в DESIGN и в авторском FILL
      if (state.mode !== 'DESIGN' && state.mode !== 'FILL') {
        nextState = state;
        break;
      }
      const snap = snapshot(state);
      result = {
        ...state,
        fields: state.fields.filter((f) => f.id !== action.fieldId),
        selectedFieldId:
          state.selectedFieldId === action.fieldId ? null : state.selectedFieldId,
        undoStack: [...state.undoStack, snap],
        redoStack: [],
      };
      nextState = result;
      break;
    }

    case 'MOVE_FIELD': {
      // FILL move is used by the author-interactive fill layer; VIEW/student
      // never dispatches it (authorInteractiveFields defaults false).
      if (state.mode !== 'DESIGN' && state.mode !== 'FILL') {
        nextState = state;
        break;
      }
      const target = state.fields.find((f) => f.id === action.fieldId);
      if (!target) {
        nextState = state;
        break;
      }
      if (target.importedFromAcroForm) {
        nextState = state;
        break;
      }
      const pageDims = state.pageDimensions?.[target.pageIndex];
      const isCbMove = target.type === 'CHECKBOX';
      const validatedRect = clampToPage(
        action.rect,
        dimsToBounds(pageDims),
        isCbMove
      );
      const snap = snapshot(state);
      result = {
        ...state,
        fields: state.fields.map((f) =>
          f.id === action.fieldId ? { ...f, rect: validatedRect } : f
        ),
        undoStack: [...state.undoStack, snap],
        redoStack: [],
      };
      nextState = result;
      break;
    }

    case 'RESIZE_FIELD':
    case 'UPDATE_FIELD_RECT': {
      const allowFillAuthorResize = action.type === 'UPDATE_FIELD_RECT' && state.mode === 'FILL';
      if (state.mode !== 'DESIGN' && !allowFillAuthorResize) {
        nextState = state;
        break;
      }
      const target = state.fields.find((f) => f.id === action.fieldId);
      if (!target) {
        nextState = state;
        break;
      }
      if (target.importedFromAcroForm) {
        nextState = state;
        break;
      }
      const pageDims = state.pageDimensions?.[target.pageIndex];
      const isCbResize = target.type === 'CHECKBOX';
      const validatedRect = clampResizeToPage(
        action.rect,
        dimsToBounds(pageDims),
        isCbResize
      );
      const snap = snapshot(state);
      result = {
        ...state,
        fields: state.fields.map((f) =>
          f.id === action.fieldId ? { ...f, rect: validatedRect } : f
        ),
        undoStack: [...state.undoStack, snap],
        redoStack: [],
      };
      nextState = result;
      break;
    }

    case 'RENAME_FIELD': {
      if (state.mode !== 'DESIGN') {
        nextState = state;
        break;
      }
      const target = state.fields.find((f) => f.id === action.fieldId);
      if (!target) {
        nextState = state;
        break;
      }
      const snap = snapshot(state);
      result = {
        ...state,
        fields: state.fields.map((f) =>
          f.id === action.fieldId ? { ...f, name: action.name } : f
        ),
        undoStack: [...state.undoStack, snap],
        redoStack: [],
      };
      nextState = result;
      break;
    }

    case 'SET_FIELD_TYPE': {
      if (state.mode !== 'DESIGN') {
        nextState = state;
        break;
      }
      const target = state.fields.find((f) => f.id === action.fieldId);
      if (!target || target.type === action.fieldType) {
        nextState = state;
        break;
      }
      const snap = snapshot(state);
      // Switching type resets the stored value to the type default so stale
      // booleans/strings can never leak into the new variant. Authored
      // correctAnswers are preserved (managed explicitly in the sidebar).
      const defaultValue = action.fieldType === 'CHECKBOX' ? false : '';
      result = {
        ...state,
        fields: state.fields.map((f) =>
          f.id === action.fieldId
            ? { ...f, type: action.fieldType, value: defaultValue }
            : f
        ),
        undoStack: [...state.undoStack, snap],
        redoStack: [],
      };
      nextState = result;
      break;
    }

    case 'SET_FONT_SIZE': {
      if (state.mode !== 'DESIGN') {
        nextState = state;
        break;
      }
      const target = state.fields.find((f) => f.id === action.fieldId);
      if (!target) {
        nextState = state;
        break;
      }
      if (target.importedFromAcroForm) {
        nextState = state;
        break;
      }
      if (target.type !== 'TEXT') {
        nextState = state;
        break;
      }
      if (state.mode !== 'DESIGN') {
        nextState = state;
        break;
      }
      const clampedSize = clampFontSizePt(action.fontSize);
      if ((target.fontSize ?? DEFAULT_PDF_FIELD_FONT_SIZE_PT) === clampedSize) {
        nextState = state;
        break;
      }
      const snap = snapshot(state);
      result = {
        ...state,
        fields: state.fields.map((f) =>
          f.id === action.fieldId ? { ...f, fontSize: clampedSize } : f
        ),
        undoStack: [...state.undoStack, snap],
        redoStack: [],
      };
      nextState = result;
      break;
    }

    case 'SET_TEXT_COLOR': {
      if (state.mode !== 'DESIGN') {
        nextState = state;
        break;
      }
      const target = state.fields.find((f) => f.id === action.fieldId);
      if (!target) {
        nextState = state;
        break;
      }
      if (target.importedFromAcroForm) {
        nextState = state;
        break;
      }
      if (target.type !== 'TEXT') {
        nextState = state;
        break;
      }
      if (state.mode !== 'DESIGN') {
        nextState = state;
        break;
      }
      const normalized = normalizeTextColor(action.textColor);
      if ((target.textColor ?? '#000000').toLowerCase() === normalized.toLowerCase()) {
        nextState = state;
        break;
      }
      const snap = snapshot(state);
      result = {
        ...state,
        fields: state.fields.map((f) =>
          f.id === action.fieldId ? { ...f, textColor: normalized } : f
        ),
        undoStack: [...state.undoStack, snap],
        redoStack: [],
      };
      nextState = result;
      break;
    }

    // -------------------------------------------------------------
    // ANNOTATIONS
    // -------------------------------------------------------------
    case 'SET_ANNOTATIONS': {
      // Backward compat: undefined → []
      const incoming = action.annotations ?? [];
      const validated = incoming.filter((a) => {
        if (!isValidPdfAnnotation(a)) {
          if (import.meta.env.DEV) {
            console.warn(
              '[pdf-form] SET_ANNOTATIONS dropped invalid',
              { id: a.id, sortOrder: a.sortOrder },
            );
          }
          return false;
        }
        return true;
      }).map((a) => ({ ...a, points: a.points ? [...a.points] : undefined, rects: a.rects ? [...a.rects] : undefined }))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
      result = {
        ...state,
        annotations: structuredClone(validated) as unknown as typeof state.annotations,
        undoStack: [],
        redoStack: [],
      };
      nextState = result;
      break;
    }

    case 'ADD_ANNOTATION': {
      const canAddTextBox = action.annotation.type === 'TEXT_BOX' && state.annotationTool === 'TEXT_BOX';
      if (state.mode !== 'DESIGN' && !canAddTextBox) {
        nextState = state;
        break;
      }
      if (!isValidPdfAnnotation(action.annotation)) {
        nextState = state;
        break;
      }
      if (state.annotations.some((a) => a.id === action.annotation.id)) {
        nextState = state;
        break;
      }
      const snap = snapshot(state);
      // Normalize sortOrder: max+1 if not provided coherently
      const maxOrder = state.annotations.reduce((m, a) => Math.max(m, a.sortOrder), -1);
      const toAdd = { ...action.annotation, sortOrder: Number.isInteger(action.annotation.sortOrder) ? action.annotation.sortOrder : maxOrder + 1 };
      result = {
        ...state,
        annotations: [...state.annotations, toAdd].sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id)),
        undoStack: [...state.undoStack, snap],
        redoStack: [],
      };
      nextState = result;
      break;
    }

    case 'DELETE_ANNOTATION': {
      const existing = state.annotations.find((a) => a.id === action.annotationId);
      if (!existing) {
        nextState = state;
        break;
      }
      // TEXT_BOX authoring works in VIEW/FILL/DESIGN even after the one-shot
      // Т tool disarms; strokes/highlights stay DESIGN-only.
      const canDeleteTextBox = existing.type === 'TEXT_BOX';
      if (state.mode !== 'DESIGN' && !canDeleteTextBox) {
        nextState = state;
        break;
      }
      const snap = snapshot(state);
      result = {
        ...state,
        annotations: state.annotations.filter((a) => a.id !== action.annotationId),
        undoStack: [...state.undoStack, snap],
        redoStack: [],
      };
      nextState = result;
      break;
    }

    case 'UPDATE_ANNOTATION': {
      if (!isValidPdfAnnotation(action.annotation)) {
        nextState = state;
        break;
      }
      const index = state.annotations.findIndex((a) => a.id === action.annotation.id);
      if (index < 0) {
        nextState = state;
        break;
      }
      const current = state.annotations[index];
      const canEditTextBox = current.type === 'TEXT_BOX'
        && action.annotation.type === 'TEXT_BOX';
      if (state.mode !== 'DESIGN' && !canEditTextBox) {
        nextState = state;
        break;
      }
      if (current.type !== action.annotation.type || current.pageIndex !== action.annotation.pageIndex) {
        nextState = state;
        break;
      }
      if (JSON.stringify(current) === JSON.stringify(action.annotation)) {
        nextState = state;
        break;
      }
      const snap = snapshot(state);
      const updated = [...state.annotations];
      updated[index] = { ...action.annotation };
      result = {
        ...state,
        annotations: updated.sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id)),
        undoStack: [...state.undoStack, snap],
        redoStack: [],
      };
      nextState = result;
      break;
    }

    case 'CLEAR_PAGE_ANNOTATIONS': {
      if (state.mode !== 'DESIGN') {
        nextState = state;
        break;
      }
      const toRemove = state.annotations.filter((a) => a.pageIndex === action.pageIndex);
      if (toRemove.length === 0) {
        nextState = state;
        break;
      }
      const snap = snapshot(state);
      result = {
        ...state,
        annotations: state.annotations.filter((a) => a.pageIndex !== action.pageIndex),
        undoStack: [...state.undoStack, snap],
        redoStack: [],
      };
      nextState = result;
      break;
    }

    case 'SET_ANNOTATION_TOOL': {
      // Tool is UI state — never goes to undo history. PENCIL/BRUSH/ERASER
      // stay DESIGN-only; TEXT_BOX is the author's 1-click text tool in all
      // modes (VIEW / FILL / DESIGN).
      if ((action.tool === 'PENCIL' || action.tool === 'BRUSH' || action.tool === 'ERASER') && state.mode !== 'DESIGN') {
        nextState = state;
        break;
      }
      if (state.annotationTool === action.tool) {
        nextState = state;
        break;
      }
      result = { ...state, annotationTool: action.tool };
      nextState = result;
      break;
    }

    case 'SET_ANNOTATION_STYLE': {
      // UI preference — not in undo
      const tool = action.tool;
      const current = state.annotationStyles[tool];
      const next: typeof current = {
        color: action.style.color ?? current.color,
        width: action.style.width ?? current.width,
        opacity: action.style.opacity ?? current.opacity,
      };
      if (next.color === current.color && next.width === current.width && next.opacity === current.opacity) {
        nextState = state;
        break;
      }
      // Validate: color non-empty, width positive finite
      if (next.color.length === 0 || !Number.isFinite(next.width) || next.width <= 0) {
        nextState = state;
        break;
      }
      result = {
        ...state,
        annotationStyles: {
          ...state.annotationStyles,
          [tool]: next,
        },
      } as EditorState;
      nextState = result;
      break;
    }

    case 'SET_ERASER_SIZE': {
      if (!Number.isFinite(action.radiusPx) || action.radiusPx <= 0) {
        nextState = state;
        break;
      }
      if (state.eraserRadiusPx === action.radiusPx) {
        nextState = state;
        break;
      }
      result = { ...state, eraserRadiusPx: action.radiusPx };
      nextState = result;
      break;
    }

    // -------------------------------------------------------------
    // RECONCILIATION of temporary local ids with server-generated UUIDs (E1.1)
    // -------------------------------------------------------------
    case 'RECONCILE_IDS': {
      const fieldIdMap = action.fieldIdMap ?? {};
      const annotationIdMap = action.annotationIdMap ?? {};
      const hasFieldMap = Object.keys(fieldIdMap).length > 0;
      const hasAnnotationMap = Object.keys(annotationIdMap).length > 0;
      if (!hasFieldMap && !hasAnnotationMap) {
        nextState = state;
        break;
      }
      const mapField = (f: PdfExerciseField): PdfExerciseField =>
        fieldIdMap[f.id] ? { ...f, id: fieldIdMap[f.id] } : f;
      const mapAnnotation = (a: EditorState['annotations'][number]): EditorState['annotations'][number] =>
        annotationIdMap[a.id] ? { ...a, id: annotationIdMap[a.id] } : a;
      const mapSnapshot = (snap: EditorSnapshot): EditorSnapshot => ({
        fields: hasFieldMap ? snap.fields.map(mapField) : snap.fields,
        annotations: hasAnnotationMap ? snap.annotations.map(mapAnnotation) : snap.annotations,
        sourcePageIndices: snap.sourcePageIndices,
      });
      result = {
        ...state,
        fields: hasFieldMap ? state.fields.map(mapField) : state.fields,
        annotations: hasAnnotationMap ? state.annotations.map(mapAnnotation) : state.annotations,
        selectedFieldId: state.selectedFieldId != null
          ? (fieldIdMap[state.selectedFieldId] ?? state.selectedFieldId)
          : null,
        undoStack: state.undoStack.map(mapSnapshot),
        redoStack: state.redoStack.map(mapSnapshot),
      };
      nextState = result;
      break;
    }

    // -------------------------------------------------------------
    // UNDO / REDO (только для структурных изменений геометрии + annotations)
    // -------------------------------------------------------------
    case 'UNDO': {
      if (state.undoStack.length === 0) {
        nextState = state;
        break;
      }
      const prev = state.undoStack[state.undoStack.length - 1];
      result = {
        ...state,
        fields: structuredClone(prev.fields) as unknown as PdfExerciseField[],
        annotations: structuredClone(prev.annotations) as unknown as typeof state.annotations,
        sourcePageIndices: prev.sourcePageIndices != null
          ? [...prev.sourcePageIndices]
          : null,
        totalPages: prev.sourcePageIndices != null
          ? prev.sourcePageIndices.length
          : state.totalPages,
        selectedFieldId: null,
        undoStack: state.undoStack.slice(0, -1),
        redoStack: [...state.redoStack, snapshot(state)],
      };
      nextState = result;
      break;
    }

    case 'REDO': {
      if (state.redoStack.length === 0) {
        nextState = state;
        break;
      }
      const next = state.redoStack[state.redoStack.length - 1];
      result = {
        ...state,
        fields: structuredClone(next.fields) as unknown as PdfExerciseField[],
        annotations: structuredClone(next.annotations) as unknown as typeof state.annotations,
        sourcePageIndices: next.sourcePageIndices != null
          ? [...next.sourcePageIndices]
          : null,
        totalPages: next.sourcePageIndices != null
          ? next.sourcePageIndices.length
          : state.totalPages,
        selectedFieldId: null,
        undoStack: [...state.undoStack, snapshot(state)],
        redoStack: state.redoStack.slice(0, -1),
      };
      nextState = result;
      break;
    }

    default:
      nextState = state;
      break;
  }
  return (nextState ?? state) as EditorState;
}

export { clampToPage, clampResizeToPage };
export { MIN_FIELD_SIZE, MIN_FIELD_WIDTH, MIN_FIELD_HEIGHT, MIN_CHECKBOX_WIDTH, MIN_CHECKBOX_HEIGHT } from './fieldConstraints';