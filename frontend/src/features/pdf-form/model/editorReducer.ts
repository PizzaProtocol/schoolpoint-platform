import type {
  EditorState,
  EditorAction,
  EditorSnapshot,
  PdfExerciseField,
  PdfRect,
} from './types';
import { INITIAL_STATE } from './types';

const MIN_FIELD_SIZE = 20;

function snapshot(state: EditorState): EditorSnapshot {
  return {
    fields: structuredClone(state.fields),
    sourcePageIndices: state.sourcePageIndices != null
      ? [...state.sourcePageIndices]
      : null,
  };
}

/**
 * Доменный валидатор геометрии.
 * Гарантирует минимум 20pt и неотрицательные координаты.
 * Если размеры страницы известны — удерживает поле в границах страницы.
 */
function clampToPage(
  rect: PdfRect,
  pageWidth?: number,
  pageHeight?: number
): PdfRect {
  const width = Math.max(MIN_FIELD_SIZE, rect.width);
  const height = Math.max(MIN_FIELD_SIZE, rect.height);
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
    case 'SET_MODE':
      result = {
        ...state,
        mode: action.mode,
        selectedFieldId: null,
      };
      nextState = result;
      break;

    case 'SET_CURRENT_PAGE':
      result = { ...state, currentPageIndex: action.pageIndex };
      nextState = result;
      break;

    case 'SET_TOTAL_PAGES':
      result = { ...state, totalPages: action.totalPages };
      nextState = result;
      break;

    case 'SET_PAGE_DIMENSIONS':
      result = {
        ...state,
        pageDimensions: {
          ...state.pageDimensions,
          [action.pageIndex]: { width: action.width, height: action.height },
        },
      };
      nextState = result;
      break;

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

    case 'SET_FIELDS':
      result = {
        ...state,
        fields: structuredClone(action.fields),
        selectedFieldId: null,
        undoStack: [],
        redoStack: [],
      };
      nextState = result;
      break;

    // -------------------------------------------------------------
    // ВВОД ЗНАЧЕНИЙ (FILL и DESIGN)
    // -------------------------------------------------------------
    case 'UPDATE_FIELD_VALUE': {
      if (state.mode === 'VIEW') {
        nextState = state;
        break;
      }
      const target = state.fields.find((f) => f.id === action.fieldId);
      if (!target) {
        nextState = state;
        break;
      }
      // Semantic equality per type — prevent no-op array creation (FIRST CAUSE)
      const prevVal = target.value;
      const nextVal = action.value;
      let equal: boolean;
      if (target.type === 'CHECKBOX') {
        const prevBool = prevVal === true || (prevVal as unknown as string) === 'true';
        const nextBool = nextVal === true || (nextVal as unknown as string) === 'true';
        equal = prevBool === nextBool;
      } else {
        const prevStr = prevVal == null ? '' : String(prevVal);
        const nextStr = nextVal == null ? '' : String(nextVal);
        equal = prevStr === nextStr;
      }
      if (equal) {
        nextState = state;
        break;
      }
      result = {
        ...state,
        fields: state.fields.map((f) =>
          f.id === action.fieldId ? { ...f, value: action.value } : f
        ),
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
      const validatedRect = clampToPage(
        action.field.rect,
        pageDims?.width,
        pageDims?.height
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
      if (state.mode !== 'DESIGN') {
        nextState = state;
        break;
      }
      if (!state.fields.some((f) => f.id === action.fieldId)) {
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
      const pageDims = state.pageDimensions?.[target.pageIndex];
      const validatedRect = clampToPage(
        action.rect,
        pageDims?.width,
        pageDims?.height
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
      const pageDims = state.pageDimensions?.[target.pageIndex];
      const validatedRect = clampToPage(
        action.rect,
        pageDims?.width,
        pageDims?.height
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
      if (target.type !== 'TEXT') {
        nextState = state;
        break;
      }
      const clampedSize = Math.max(8, Math.min(48, Math.round(action.fontSize)));
      if ((target.fontSize ?? 12) === clampedSize) {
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
      if (target.type !== 'TEXT') {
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
    // UNDO / REDO (только для структурных изменений геометрии)
    // -------------------------------------------------------------
    case 'UNDO': {
      if (state.undoStack.length === 0) {
        nextState = state;
        break;
      }
      const prev = state.undoStack[state.undoStack.length - 1];
      result = {
        ...state,
        fields: structuredClone(prev.fields),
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
        fields: structuredClone(next.fields),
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

export { clampToPage, MIN_FIELD_SIZE };
