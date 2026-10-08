import type {
  EditorState,
  EditorAction,
  EditorSnapshot,
  PdfExerciseField,
  PdfRect,
} from './types';
import { INITIAL_STATE } from './types';
import { isValidPdfRect } from '../pdf/pdfCoordinates';
import { isValidPdfAnnotation } from './annotationTypes';
import { DEFAULT_PDF_FIELD_FONT_SIZE_PT } from './types';

const MIN_FIELD_SIZE = 20;
const MIN_FIELD_WIDTH = 20;
const MIN_FIELD_HEIGHT = 8;
const MIN_CHECKBOX_WIDTH = 5;
const MIN_CHECKBOX_HEIGHT = 5;

function snapshot(state: EditorState): EditorSnapshot {
  return {
    fields: structuredClone(state.fields),
    annotations: structuredClone(state.annotations),
    sourcePageIndices: state.sourcePageIndices != null
      ? [...state.sourcePageIndices]
      : null,
  };
}

/**
 * Доменный валидатор геометрии.
 * Гарантирует минимум ширины 20pt / высоты 8pt (inline 8pt) и неотрицательные координаты.
 * Если размеры страницы известны — удерживает поле в границах страницы.
 * Phase 8: CHECKBOX сохраняет оригинальную геометрию 5-40pt — минимум 5pt, не 20.
 */
function clampToPage(
  rect: PdfRect,
  pageWidth?: number,
  pageHeight?: number,
  isCheckbox?: boolean
): PdfRect {
  const minW = isCheckbox ? MIN_CHECKBOX_WIDTH : MIN_FIELD_SIZE;
  const minH = isCheckbox ? MIN_CHECKBOX_HEIGHT : MIN_FIELD_HEIGHT;
  const width = Math.max(minW, rect.width);
  const height = Math.max(minH, rect.height);
  let x = Math.max(0, rect.x);
  let y = Math.max(0, rect.y);

  if (pageWidth !== undefined && pageWidth > 0) {
    x = Math.min(x, Math.max(0, pageWidth - width));
  }
  if (pageHeight !== undefined && pageHeight > 0) {
    y = Math.min(y, Math.max(0, pageHeight - height));
  }

  return { x, y, width, height };
}

/**
 * Валидатор для RESIZE: сохраняет противоположный якорь при clamp к границам страницы.
 * - x<0 → сохраняет right (уменьшает width)
 * - y<0 → сохраняет top (уменьшает height)
 * - x+width>pageWidth → сохраняет left (уменьшает width)
 * - y+height>pageHeight → сохраняет bottom (уменьшает height)
 * Это корректно для всех 4 угловых handles (см. domResizeToPdfRect).
 */
function clampResizeToPage(
  rect: PdfRect,
  pageWidth?: number,
  pageHeight?: number,
  isCheckbox?: boolean
): PdfRect {
  const minW = isCheckbox ? MIN_CHECKBOX_WIDTH : MIN_FIELD_WIDTH;
  const minH = isCheckbox ? MIN_CHECKBOX_HEIGHT : MIN_FIELD_HEIGHT;
  let { x, y, width, height } = rect;
  width = Math.max(minW, width);
  height = Math.max(minH, height);

  if (x < 0) {
    width += x; // x negative → shrink width preserving right
    x = 0;
    width = Math.max(width, minW);
  }
  if (y < 0) {
    height += y; // y negative → shrink height preserving top
    y = 0;
    height = Math.max(height, minH);
  }
  if (pageWidth !== undefined && pageWidth > 0 && x + width > pageWidth) {
    width = pageWidth - x; // preserve left
    width = Math.max(width, minW);
    // if still overflows due to x<0 already handled; if width at min and x+width still > page, shift x
    if (x + width > pageWidth) {
      x = Math.max(0, pageWidth - width);
    }
  }
  if (pageHeight !== undefined && pageHeight > 0 && y + height > pageHeight) {
    height = pageHeight - y; // preserve bottom
    height = Math.max(height, minH);
    if (y + height > pageHeight) {
      y = Math.max(0, pageHeight - height);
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
  let nextState: EditorState | null = null;
  let result: EditorState;
  switch (action.type) {
    // -------------------------------------------------------------
    // РЕЖИМЫ И НАВИГАЦИЯ
    // -------------------------------------------------------------
    case 'SET_MODE': {
      const shouldResetTool = action.mode !== 'DESIGN' && (state.annotationTool === 'PENCIL' || state.annotationTool === 'BRUSH' || state.annotationTool === 'ERASER' || state.annotationTool === 'TEXT_BOX');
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
      const existing = state.pageDimensions[action.pageIndex];
      const sameDims = existing != null && existing.width === action.width && existing.height === action.height;
      if (sameDims) {
        let needNormalize = false;
        for (const f of state.fields) {
          if (f.pageIndex !== action.pageIndex) continue;
          if (!isValidPdfRect(f.rect)) continue;
          const normalized = clampToPage(f.rect, action.width, action.height, f.type === 'CHECKBOX');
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
        [action.pageIndex]: { width: action.width, height: action.height },
      };
      const normalizedFields = state.fields.map((f) => {
        if (f.pageIndex !== action.pageIndex) return f;
        if (!isValidPdfRect(f.rect)) return f;
        const normalized = clampToPage(f.rect, action.width, action.height, f.type === 'CHECKBOX');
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
          if (import.meta.env.DEV) console.warn('[pdf-form] SET_FIELDS dropped invalid rect', f);
          return false;
        }
        if (!Number.isInteger(f.pageIndex) || f.pageIndex < 0) {
          if (import.meta.env.DEV) console.warn('[pdf-form] SET_FIELDS dropped invalid pageIndex', f);
          return false;
        }
        return true;
      }).map((f) => {
        const dims = state.pageDimensions?.[f.pageIndex];
        const isCb = f.type === 'CHECKBOX';
        if (dims && dims.width > 0 && dims.height > 0) {
          const normalized = clampToPage(f.rect, dims.width, dims.height, isCb);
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
      if (state.mode !== 'DESIGN') {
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
        pageDims?.width,
        pageDims?.height,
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
      // Разрешить удаление для пользовательских полей СТРОГО в DESIGN (FILL — только интерактив)
      if (state.mode !== 'DESIGN') {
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
      const pageDims = state.pageDimensions?.[target.pageIndex];
      const isCbMove = target.type === 'CHECKBOX';
      const validatedRect = clampToPage(
        action.rect,
        pageDims?.width,
        pageDims?.height,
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

    case 'RESIZE_FIELD': {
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
      const pageDims = state.pageDimensions?.[target.pageIndex];
      const isCbResize = target.type === 'CHECKBOX';
      const validatedRect = clampResizeToPage(
        action.rect,
        pageDims?.width,
        pageDims?.height,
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
      const clampedSize = Math.max(6, Math.min(72, Math.round(action.fontSize)));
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
          if (import.meta.env.DEV) console.warn('[pdf-form] SET_ANNOTATIONS dropped invalid', a);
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
      if (state.mode !== 'DESIGN') {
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
      if (state.mode !== 'DESIGN') {
        nextState = state;
        break;
      }
      if (!state.annotations.some((a) => a.id === action.annotationId)) {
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
      if (state.mode !== 'DESIGN') {
        nextState = state;
        break;
      }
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
      // Tool is UI state — never goes to undo history. Restrict PENCIL/BRUSH/ERASER/TEXT_BOX to DESIGN.
      if ((action.tool === 'PENCIL' || action.tool === 'BRUSH' || action.tool === 'ERASER' || action.tool === 'TEXT_BOX') && state.mode !== 'DESIGN') {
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
  return nextState as EditorState;
}

export { clampToPage, clampResizeToPage, MIN_FIELD_SIZE, MIN_FIELD_WIDTH, MIN_FIELD_HEIGHT };