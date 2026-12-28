import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PageViewport } from 'pdfjs-dist';
import type { PdfExerciseField, PdfExerciseFieldType } from '../model/types';
import { DEFAULT_PDF_FIELD_FONT_SIZE_PT } from '../model/types';
import type { FillValuesMap, FieldValue } from '../model/fillTypes';
import {
  clampRectToPage,
  domMoveToPdfRect,
  domResizeToPdfRect,
  getFieldInteractionDomRect,
  getFieldVisualDomRect,
  pdfPageDimensions,
} from '../pdf/pdfCoordinates';
import { clampResizeToPage } from '../model/editorReducer';
import { isMultilineTextField, MIN_FIELD_HEIGHT, MIN_FIELD_WIDTH } from '../model/fieldConstraints';
import { normalizeTrueFalse } from '../model/trueFalse';
import { claimFieldDelete } from '../model/fieldDeleteClaim';
import type { TrueFalseValue } from '../model/trueFalse';
import { fillTextFontPx } from '../model/fillTextSize';
import { TrueFalseSelector } from './TrueFalseSelector';

export interface PdfFormFillLayerProps {
  pageIndex: number;
  viewport: PageViewport;
  fields: PdfExerciseField[];
  values: FillValuesMap;
  activeFieldId: string | null;
  onFieldValueChange: (fieldId: string, value: FieldValue) => void;
  onFieldFocus: (fieldId: string) => void;
  onTabKey: (fieldId: string, shiftKey: boolean) => void;
  setFieldRef: (fieldId: string, el: HTMLElement | null) => void;
  onClearActiveField: () => void;
  /** Authoring selection: highlights field when sidebar open */
  selectedFieldId?: string | null;
  onFieldSelect?: (fieldId: string | null) => void;
  /**
   * Author FILL interaction contract (default false = student behavior):
   * single click selects, drag moves (one MOVE_FIELD/undo step), double
   * click opens the text input. Student surfaces keep one-click-to-edit.
   */
  authorInteractiveFields?: boolean;
  /** Author drag commit from FILL (optional; no-op on student surfaces). */
  onFieldMove?: (fieldId: string, rect: { x: number; y: number; width: number; height: number }) => void;
  /** Author resize handle commit from FILL (optional; student surfaces have no handles). */
  onFieldResize?: (fieldId: string, rect: { x: number; y: number; width: number; height: number }) => void;
  /** Author delete: remove the selected field (never for importedFromAcroForm). */
  onFieldDelete?: (fieldId: string) => void;
  /**
   * Page-content night mode (Phase 3). Display-only presentation inherited
   * from `PdfPage` (`data-pdf-night`): switches the default answer-text tone
   * to a light readable value. Custom author `textColor` is preserved.
   * Optional for backward compatibility (defaults to light theme).
   */
  nightMode?: boolean;
}

export const NIGHT_FILL_TEXT_COLOR = '#F5F5F5';

const AUTHOR_RESIZE_HANDLES = [
  { handle: 'nw', cursor: 'nwse-resize', x: '0%', y: '0%' },
  { handle: 'n', cursor: 'ns-resize', x: '50%', y: '0%' },
  { handle: 'ne', cursor: 'nesw-resize', x: '100%', y: '0%' },
  { handle: 'e', cursor: 'ew-resize', x: '100%', y: '50%' },
  { handle: 'se', cursor: 'nwse-resize', x: '100%', y: '100%' },
  { handle: 's', cursor: 'ns-resize', x: '50%', y: '100%' },
  { handle: 'sw', cursor: 'nesw-resize', x: '0%', y: '100%' },
  { handle: 'w', cursor: 'ew-resize', x: '0%', y: '50%' },
] as const;

export function isDefaultDarkTextColor(textColor: string | undefined): boolean {
  if (textColor == null) return true;
  const c = textColor.trim().toLowerCase();
  return c === '#000000' || c === '#000';
}

export function resolveFillTextColor(textColor: string | undefined, nightMode: boolean): string {
  if (!nightMode) return textColor ?? '#000000';
  if (isDefaultDarkTextColor(textColor)) return NIGHT_FILL_TEXT_COLOR;
  return textColor as string;
}

export const PdfFormFillLayer: React.FC<PdfFormFillLayerProps> = ({
  pageIndex,
  viewport,
  fields,
  values,
  activeFieldId,
  onFieldValueChange,
  onFieldFocus,
  onTabKey,
  setFieldRef,
  onClearActiveField,
  selectedFieldId,
  onFieldSelect,
  authorInteractiveFields = false,
  onFieldDelete,
  onFieldMove,
  onFieldResize,
  nightMode = false,
}) => {
  const pageFields = useMemo(
    () => fields.filter((field) => field.pageIndex === pageIndex),
    [fields, pageIndex]
  );

  type AuthorDragState = {
    fieldId: string;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origRect: PdfExerciseField['rect'];
    currentRect: PdfExerciseField['rect'];
    moved: boolean;
  };
  const [dragPreview, setDragPreview] = useState<{ fieldId: string; rect: PdfExerciseField['rect'] } | null>(null);
  type AuthorResizeState = {
    fieldId: string;
    pointerId: number;
    handle: string;
    startClientX: number;
    startClientY: number;
    startDom: { left: number; top: number; width: number; height: number };
    currentRect: PdfExerciseField['rect'];
    moved: boolean;
  };
  const dragRef = useRef<AuthorDragState | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const resizeRef = useRef<AuthorResizeState | null>(null);
  const resizeCleanupRef = useRef<(() => void) | null>(null);
  const pendingFocusFieldIdRef = useRef<string | null>(null);

  useEffect(() => () => {
    dragCleanupRef.current?.();
    dragCleanupRef.current = null;
    dragRef.current = null;
    resizeCleanupRef.current?.();
    resizeCleanupRef.current = null;
    resizeRef.current = null;
  }, []);

  // Author FILL: Delete/Backspace removes the selected field (never when focused inside an editable control).
  // Claims field-delete priority so the page-level 'delete question' hotkey stays silent.
  useEffect(() => {
    if (!authorInteractiveFields || !selectedFieldId || !onFieldDelete) return;
    const releaseClaim = claimFieldDelete();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Backspace' && e.key !== 'Delete') return;
      const target = e.target as HTMLElement | null;
      const isEditableTarget =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target != null && target.isContentEditable) ||
        (target != null && target.hasAttribute?.('data-slate-editor'));
      if (isEditableTarget) return;
      const field = pageFields.find((f) => f.id === selectedFieldId);
      if (!field || field.importedFromAcroForm) return;
      e.preventDefault();
      e.stopPropagation();
      onFieldDelete(field.id);
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      releaseClaim();
    };
  }, [authorInteractiveFields, selectedFieldId, onFieldDelete, pageFields]);

  const handleKeyDown = useCallback(
    (fieldId: string, e: React.KeyboardEvent) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        onTabKey(fieldId, e.shiftKey);
      }
    },
    [onTabKey]
  );

  const handleChange = useCallback(
    (fieldId: string, type: PdfExerciseFieldType, e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const val: FieldValue = type === 'CHECKBOX' ? (e.target as HTMLInputElement).checked : e.target.value;
      onFieldValueChange(fieldId, val);
    },
    [onFieldValueChange]
  );

  const handleBackgroundPointerDown = useCallback(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    (_e: React.PointerEvent) => {
      onClearActiveField();
      if (onFieldSelect) onFieldSelect(null);
    },
    [onClearActiveField, onFieldSelect]
  );

  const moveRectByDomDelta = useCallback(
    (startRect: PdfExerciseField['rect'], dxDom: number, dyDom: number) => {
      const vp = viewport as unknown as {
        convertToViewportPoint?: (x: number, y: number) => [number, number];
        convertToPdfPoint?: (x: number, y: number) => [number, number];
      };
      let next: PdfExerciseField['rect'];
      if (typeof vp.convertToViewportPoint === 'function' && typeof vp.convertToPdfPoint === 'function') {
        next = domMoveToPdfRect(startRect, dxDom, dyDom, viewport);
      } else {
        const scale = viewport.scale || 1;
        next = {
          x: startRect.x + dxDom / scale,
          y: startRect.y - dyDom / scale,
          width: startRect.width,
          height: startRect.height,
        };
      }
      const bounds = pdfPageDimensions(viewport);
      if (bounds.width > 0 && bounds.height > 0) {
        return clampRectToPage(next, bounds, 0);
      }
      return next;
    },
    [viewport]
  );

  const beginAuthorTextDrag = useCallback(
    (e: React.PointerEvent, field: PdfExerciseField) => {
      onClearActiveField();
      if (onFieldSelect) onFieldSelect(field.id);
      const pointerId = e.pointerId ?? 0;
      const state: AuthorDragState = {
        fieldId: field.id,
        pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origRect: field.rect,
        currentRect: field.rect,
        moved: false,
      };
      dragRef.current = state;
      dragCleanupRef.current?.();

      const onMove = (ev: PointerEvent) => {
        const current = dragRef.current;
        if (!current || (ev.pointerId ?? 0) !== current.pointerId) return;
        const dx = ev.clientX - current.startClientX;
        const dy = ev.clientY - current.startClientY;
        if (!current.moved && Math.hypot(dx, dy) < 4) return;
        current.moved = true;
        const rect = moveRectByDomDelta(current.origRect, dx, dy);
        current.currentRect = rect;
        setDragPreview({ fieldId: current.fieldId, rect });
      };
      const cleanup = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
      };
      const onUp = (ev: PointerEvent) => {
        const current = dragRef.current;
        if (!current || (ev.pointerId ?? 0) !== current.pointerId) return;
        cleanup();
        dragRef.current = null;
        setDragPreview(null);
        if (current.moved) {
          onFieldMove?.(current.fieldId, current.currentRect);
        }
      };
      const onCancel = () => {
        cleanup();
        dragRef.current = null;
        setDragPreview(null);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
      dragCleanupRef.current = cleanup;
    },
    [moveRectByDomDelta, onClearActiveField, onFieldMove, onFieldSelect]
  );

  const resizeRectByDomDelta = useCallback(
    (
      startDom: { left: number; top: number; width: number; height: number },
      field: PdfExerciseField,
      dxDom: number,
      dyDom: number,
      handle: string,
    ) => {
      const vp = viewport as unknown as {
        convertToViewportPoint?: (x: number, y: number) => [number, number];
        convertToPdfPoint?: (x: number, y: number) => [number, number];
      };
      const hasConverters =
        typeof vp.convertToViewportPoint === 'function' && typeof vp.convertToPdfPoint === 'function';
      let next: PdfExerciseField['rect'];
      if (hasConverters) {
        next = domResizeToPdfRect(startDom, dxDom, dyDom, handle, viewport);
      } else {
        const scale = viewport.scale || 1;
        const minW = MIN_FIELD_WIDTH * scale;
        const minH = MIN_FIELD_HEIGHT * scale;
        let { left, top, width, height } = startDom;
        const right = left + width;
        const bottom = top + height;
        if (handle.includes('e')) width = Math.max(minW, width + dxDom);
        else if (handle.includes('w')) {
          left = Math.min(left + dxDom, right - minW);
          width = right - left;
        }
        if (handle.includes('s')) height = Math.max(minH, height + dyDom);
        else if (handle.includes('n')) {
          top = Math.min(top + dyDom, bottom - minH);
          height = bottom - top;
        }
        width = Math.min(Math.max(minW, width), viewport.width);
        height = Math.min(Math.max(minH, height), viewport.height);
        left = Math.min(Math.max(0, left), Math.max(0, viewport.width - width));
        top = Math.min(Math.max(0, top), Math.max(0, viewport.height - height));
        next = { x: left, y: top, width, height };
      }
      const bounds = pdfPageDimensions(viewport);
      if (bounds.width > 0 && bounds.height > 0) {
        return clampResizeToPage(next, bounds, undefined, field.type === 'CHECKBOX');
      }
      return next;
    },
    [viewport]
  );

  const beginAuthorResize = useCallback(
    (
      e: React.PointerEvent | React.MouseEvent,
      field: PdfExerciseField,
      handle: string,
    ) => {
      if (!authorInteractiveFields || !onFieldResize || field.type !== 'TEXT' || field.readOnly) return;
      e.stopPropagation();
      e.preventDefault();
      if (resizeRef.current) return;
      onClearActiveField();
      if (onFieldSelect) onFieldSelect(field.id);
      const pointerId = 'pointerId' in e ? (e.pointerId ?? 0) : 0;
      const startDom = getFieldVisualDomRect(field.rect, viewport);
      const state: AuthorResizeState = {
        fieldId: field.id,
        pointerId,
        handle,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startDom,
        currentRect: field.rect,
        moved: false,
      };
      resizeRef.current = state;
      resizeCleanupRef.current?.();

      const applyMove = (clientX: number, clientY: number, pointerIdValue?: number) => {
        const current = resizeRef.current;
        if (!current) return;
        if (pointerIdValue != null && pointerIdValue !== current.pointerId) return;
        const dx = clientX - current.startClientX;
        const dy = clientY - current.startClientY;
        if (!current.moved && Math.hypot(dx, dy) < 1) return;
        current.moved = true;
        const rect = resizeRectByDomDelta(current.startDom, field, dx, dy, current.handle);
        current.currentRect = rect;
        setDragPreview({ fieldId: current.fieldId, rect });
      };
      const cleanup = () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onCancel);
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
        if (resizeCleanupRef.current === cleanup) resizeCleanupRef.current = null;
      };
      const finish = () => {
        const current = resizeRef.current;
        cleanup();
        resizeRef.current = null;
        setDragPreview(null);
        if (current?.moved) onFieldResize(current.fieldId, current.currentRect);
      };
      const cancel = () => {
        cleanup();
        resizeRef.current = null;
        setDragPreview(null);
      };
      const onPointerMove = (ev: PointerEvent) => applyMove(ev.clientX, ev.clientY, ev.pointerId ?? 0);
      const onPointerUp = (ev: PointerEvent) => {
        const current = resizeRef.current;
        if (!current || (ev.pointerId ?? 0) !== current.pointerId) return;
        finish();
      };
      const onMouseMove = (ev: MouseEvent) => applyMove(ev.clientX, ev.clientY, undefined);
      const onMouseUp = () => {
        if (resizeRef.current) finish();
      };
      const onCancel = () => cancel();
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onCancel);
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
      resizeCleanupRef.current = cleanup;
    },
    [authorInteractiveFields, onClearActiveField, onFieldResize, onFieldSelect, resizeRectByDomDelta, viewport]
  );

  const makeFieldPointerDownHandler = useCallback(
    (fieldId: string, fieldType: PdfExerciseFieldType) => (e: React.PointerEvent) => {
      e.stopPropagation();
      const field = pageFields.find((f) => f.id === fieldId);
      if (!field || field.readOnly) return;
      // CHECKBOX in FILL: toggle directly, no focus/selection panel.
      // TRUE_FALSE in FILL: compact <select> overlay (visual layer) offers
      // —/T/F, so the hit-area only focuses/selects like TEXT (no cycling).
      if (fieldType === 'CHECKBOX') {
        const cur = values[field.id];
        onFieldValueChange(field.id, !(cur === true));
        e.preventDefault();
        return;
      }
      if (fieldType === 'TRUE_FALSE') {
        onFieldFocus(fieldId);
        if (onFieldSelect) onFieldSelect(fieldId);
        return;
      }
      if (authorInteractiveFields) {
        if (e.button != null && e.button !== 0) return;
        beginAuthorTextDrag(e, field);
        return;
      }
      onFieldFocus(fieldId);
      if (onFieldSelect) onFieldSelect(fieldId);
    },
    [authorInteractiveFields, beginAuthorTextDrag, onFieldFocus, onFieldSelect, pageFields, values, onFieldValueChange]
  );

  const makeFieldDoubleClickHandler = useCallback(
    (fieldId: string, fieldType: PdfExerciseFieldType) => (e: React.MouseEvent) => {
      if (!authorInteractiveFields || fieldType !== 'TEXT') return;
      e.stopPropagation();
      e.preventDefault();
      const field = pageFields.find((f) => f.id === fieldId);
      if (!field || field.readOnly) return;
      pendingFocusFieldIdRef.current = fieldId;
      if (onFieldSelect) onFieldSelect(fieldId);
      onFieldFocus(fieldId);
    },
    [authorInteractiveFields, onFieldFocus, onFieldSelect, pageFields]
  );

  const registerFillInputRef = useCallback(
    (fieldId: string, el: HTMLElement | null) => {
      setFieldRef(fieldId, el);
      if (el && pendingFocusFieldIdRef.current === fieldId) {
        pendingFocusFieldIdRef.current = null;
        el.focus({ preventScroll: true });
      }
    },
    [setFieldRef]
  );

  if (pageFields.length === 0) {
    return null;
  }

  return (
    <div
      data-fill-layer
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: `${viewport.width}px`,
        height: `${viewport.height}px`,
        pointerEvents: 'auto',
        zIndex: 3,
      }}
    >
      <div
        data-fill-background
        onPointerDown={handleBackgroundPointerDown}
        style={{
          position: 'absolute',
          inset: 0,
          background: 'transparent',
          pointerEvents: 'auto',
          zIndex: 0,
        }}
      />

      {pageFields.map((field) => {
        const effectiveRect = dragPreview?.fieldId === field.id ? dragPreview.rect : field.rect;
        const visualRect = getFieldVisualDomRect(effectiveRect, viewport);
        const interactionRect = getFieldInteractionDomRect(effectiveRect, viewport);
        // For hit area, TEXT uses bottom-aligned interaction (visual bottom stays fixed) to match writing baseline
        const hitRect = field.type === 'CHECKBOX' ? visualRect : interactionRect;
        // Bottom-align TEXT interaction so baseline stays anchored
        const adjustedHitRect = field.type === 'CHECKBOX' ? hitRect : {
          left: hitRect.left,
          top: visualRect.top + visualRect.height - hitRect.height,
          width: hitRect.width,
          height: hitRect.height,
        };
        const isSelected = selectedFieldId != null && field.id === selectedFieldId;
        const isCheckbox = field.type === 'CHECKBOX';
        const isEditingThisField = activeFieldId === field.id && field.type === 'TEXT';
        const showResizeHandles =
          authorInteractiveFields
          && field.type === 'TEXT'
          && isSelected
          && !isEditingThisField
          && !field.readOnly;
        return (
          <div
            key={field.id}
            data-field-id={field.id}
            data-fill-hit-area
            {...(isSelected && !isCheckbox ? { 'data-selected': '' } : {})}
            {...(field.type === 'TEXT' ? { className: 'pdf-fill-hit-text' } : {})}
            onPointerDown={makeFieldPointerDownHandler(field.id, field.type)}
            onDoubleClick={makeFieldDoubleClickHandler(field.id, field.type)}
            onClick={(e) => {
              if (isCheckbox) {
                e.stopPropagation();
                e.preventDefault();
                return;
              }
              if (authorInteractiveFields && field.type === 'TEXT' && !field.readOnly) {
                e.stopPropagation();
                if (onFieldSelect) onFieldSelect(field.id);
              }
            }}
            style={{
              position: 'absolute',
              left: `${adjustedHitRect.left}px`,
              top: `${adjustedHitRect.top}px`,
              width: `${adjustedHitRect.width}px`,
              height: `${adjustedHitRect.height}px`,
              pointerEvents: 'auto',
              zIndex: 1,
              border: isSelected && !isCheckbox ? '2px solid #1976d2' : '1px solid transparent',
              background: isSelected && !isCheckbox ? 'rgba(25,118,210,0.08)' : 'transparent',
              borderRadius: 2,
              boxSizing: 'border-box',
              cursor: isCheckbox
                ? (field.readOnly ? 'default' : 'pointer')
                : authorInteractiveFields && field.type === 'TEXT' && !field.readOnly
                  ? (isSelected ? 'move' : 'pointer')
                  : undefined,
            }}
          >
            {showResizeHandles && (
              <div
                data-author-resize-layer
                style={{
                  position: 'absolute',
                  left: visualRect.left - adjustedHitRect.left,
                  top: visualRect.top - adjustedHitRect.top,
                  width: visualRect.width,
                  height: visualRect.height,
                  pointerEvents: 'none',
                }}
              >
                {AUTHOR_RESIZE_HANDLES.map((h) => (
                  <div
                    key={h.handle}
                    data-resize-handle={h.handle}
                    onPointerDown={(e) => beginAuthorResize(e, field, h.handle)}
                    onMouseDown={(e) => beginAuthorResize(e, field, h.handle)}
                    onDoubleClick={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      position: 'absolute',
                      left: h.x,
                      top: h.y,
                      width: 10,
                      height: 10,
                      transform: 'translate(-50%, -50%)',
                      background: '#1976d2',
                      border: '1px solid #fff',
                      boxSizing: 'border-box',
                      opacity: 1,
                      pointerEvents: 'auto',
                      cursor: h.cursor,
                      zIndex: 12,
                    }}
                  />
                ))}
              </div>
            )}
            {authorInteractiveFields && isSelected && !field.importedFromAcroForm && !isEditingThisField && (
              <button
                data-testid="pdf-fill-field-delete"
                aria-label="Удалить поле"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  if (onFieldDelete) onFieldDelete(field.id);
                }}
                style={{
                  position: 'absolute',
                  top: -16,
                  right: -16,
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  border: 'none',
                  background: 'rgba(0,0,0,0.75)',
                  color: '#fff',
                  fontSize: 18,
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  zIndex: 20,
                  opacity: 1,
                  padding: 0,
                  lineHeight: 1,
                }}
              >
                ×
              </button>
            )}
          </div>
        );
      })}
      {/* Selection ring for fields that are selected but not active (ensures border visible above preview) */}
      {selectedFieldId != null && pageFields.some((f) => f.id === selectedFieldId) && (
        <div
          data-selected-highlight
          style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1 }}
        />
      )}

      {pageFields.map((field) => {
        const effectiveRect = dragPreview?.fieldId === field.id ? dragPreview.rect : field.rect;
        const visualRect = getFieldVisualDomRect(effectiveRect, viewport);
        const interactionRect = getFieldInteractionDomRect(effectiveRect, viewport);
        const displayRect = field.type === 'CHECKBOX' ? visualRect : {
          left: interactionRect.left,
          top: visualRect.top + visualRect.height - interactionRect.height,
          width: interactionRect.width,
          height: interactionRect.height,
        };
        const value = values[field.id];
        const scaledDefault = DEFAULT_PDF_FIELD_FONT_SIZE_PT * viewport.scale;
        const scaledField = field.fontSize != null ? field.fontSize * viewport.scale : scaledDefault;
        const fontSizePx = fillTextFontPx(displayRect.height, scaledField);
        const isActive = field.id === activeFieldId;

        // CHECKBOX — unified visual for both active and inactive (always visible empty square, checkmark when checked)
        // FILL toggle is handled by hit-area, not by inner input. Visual is pointerEvents none, hit-area does toggle.
        if (field.type === 'CHECKBOX') {
          const isChecked = value === true;
          if (!isActive && !isChecked) return null;
          return (
            <input
              type="checkbox"
              key={`visual-${field.id}`}
              data-field-id={field.id}
              data-fill-visual={isActive ? "" : undefined}
              data-fill-preview={!isActive ? "" : undefined}
              aria-label={field.name}
              checked={isChecked}
              readOnly
              style={{
                position: "absolute",
                left: `${displayRect.left}px`,
                top: `${displayRect.top}px`,
                width: `${displayRect.width}px`,
                height: `${displayRect.height}px`,
                boxSizing: "border-box",
                pointerEvents: "none",
                zIndex: 2,
                margin: 0,
                opacity: field.readOnly ? 0.7 : 1,
              }}
            />
          );
        }

        // TRUE_FALSE — compact selector rendered directly over the field
        // frame: the student picks T or F instead of typing free text.
        // Ordinary TEXT fields keep the standard text input below.
        if (field.type === 'TRUE_FALSE') {
          const tfValue: TrueFalseValue = normalizeTrueFalse(values[field.id]) ?? '';
          const letterSize = Math.max(10, Math.min(displayRect.width, displayRect.height) * 0.55);
          return (
            <TrueFalseSelector
              key={`visual-${field.id}`}
              ariaLabel={`${field.name}: ${tfValue === '' ? 'не отвечено' : tfValue}`}
              value={tfValue}
              disabled={field.readOnly}
              onChange={(v) => onFieldValueChange(field.id, v)}
              fontSize={letterSize}
              active={isActive}
              onFocus={() => onFieldFocus(field.id)}
              onTriggerKeyDown={(e) => handleKeyDown(field.id, e)}
              triggerProps={{
                ref: (el) => setFieldRef(field.id, el),
                'data-field-id': field.id,
                'data-fill-visual': true,
                style: {
                  position: 'absolute',
                  left: `${displayRect.left}px`,
                  top: `${displayRect.top}px`,
                  width: `${displayRect.width}px`,
                  height: `${displayRect.height}px`,
                  zIndex: 2,
                },
              }}
            />
          );
        }

        const isActiveText = isActive && field.type === 'TEXT';
        const multiline = field.type === 'TEXT' && isMultilineTextField(field);
        const textInputBaseStyle: React.CSSProperties = {
          position: 'absolute',
          left: `${displayRect.left}px`,
          top: `${displayRect.top}px`,
          width: `${displayRect.width}px`,
          height: `${displayRect.height}px`,
          boxSizing: 'border-box',
          pointerEvents: 'auto',
          zIndex: 2,
          border: nightMode ? '1px solid #60A5FA' : '1px solid #0066cc',
          outline: nightMode ? '2px solid rgba(147, 197, 253, 0.55)' : '2px solid rgba(0, 102, 204, 0.5)',
          outlineOffset: '-1px',
          // Transparent fill: the native PDF answer line must show
          // through while typing (opaque white used to paint over it).
          // In night mode the raster below is dark, so the tint is
          // slightly stronger but still translucent.
          backgroundColor: field.readOnly ? 'transparent' : nightMode ? 'rgba(147, 197, 253, 0.18)' : 'rgba(0, 102, 204, 0.05)',
          color: resolveFillTextColor(field.textColor, nightMode),
          caretColor: resolveFillTextColor(field.textColor, nightMode),
          paddingTop: 2,
          paddingRight: 6,
          paddingBottom: 2,
          paddingLeft: 6,
          lineHeight: 1.2,
          fontSize: `${fontSizePx}px`,
          fontFamily: 'Helvetica, Arial, sans-serif',
          cursor: field.readOnly ? 'default' : 'text',
          borderRadius: 1,
        };

        if (isActiveText && multiline) {
          return (
            <textarea
              key={`visual-${field.id}`}
              ref={(el) => registerFillInputRef(field.id, el)}
              name={field.name}
              value={typeof value === 'string' ? value : ''}
              readOnly={field.readOnly}
              required={field.required}
              tabIndex={field.readOnly ? -1 : 0}
              data-field-id={field.id}
              data-fill-visual
              data-fill-multiline="true"
              aria-label={field.name}
              rows={1}
              onChange={(e) => handleChange(field.id, 'TEXT', e)}
              onBlur={multiline || authorInteractiveFields ? () => onClearActiveField() : undefined}
              onKeyDown={(e) => {
                handleKeyDown(field.id, e);
                if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  onClearActiveField();
                } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  onClearActiveField();
                }
                // Plain Enter falls through: the textarea inserts a newline.
              }}
              style={{
                ...textInputBaseStyle,
                height: '100%',
                whiteSpace: 'pre-wrap',
                overflowWrap: 'break-word',
                wordBreak: 'break-word',
                overflow: 'auto',
                resize: 'none',
              }}
            />
          );
        }

        if (isActiveText) {
          const fillColor = resolveFillTextColor(field.textColor, nightMode);
          return (
            <input
              key={`visual-${field.id}`}
              ref={(el) => registerFillInputRef(field.id, el)}
              type="text"
              name={field.name}
              value={typeof value === 'string' ? value : ''}
              readOnly={field.readOnly}
              required={field.required}
              tabIndex={field.readOnly ? -1 : 0}
              data-field-id={field.id}
              data-fill-visual
              aria-label={field.name}
              onChange={(e) => handleChange(field.id, 'TEXT', e)}
              onBlur={authorInteractiveFields ? () => onClearActiveField() : undefined}
              onKeyDown={(e) => {
                handleKeyDown(field.id, e);
                if (!authorInteractiveFields) return;
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onClearActiveField();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  onClearActiveField();
                }
              }}
              style={{
                ...textInputBaseStyle,
                color: fillColor,
                caretColor: fillColor,
              }}
            />
          );
        }

        // Inactive preview for TEXT
        if (field.type === 'TEXT') {
          const textValue = typeof value === 'string' ? value : '';
          if (!textValue) return null;
          const previewColor = resolveFillTextColor(field.textColor, nightMode);
          return (
            <div
              key={`preview-${field.id}`}
              data-field-id={field.id}
              data-fill-preview
              className="pdf-fill-preview-text"
              aria-label={field.name}
              style={{
                position: 'absolute',
                left: `${displayRect.left}px`,
                top: `${displayRect.top}px`,
                width: `${displayRect.width}px`,
                height: `${displayRect.height}px`,
                boxSizing: 'border-box',
                pointerEvents: 'none',
                zIndex: 2,
                border: '1px solid transparent',
                // Transparent: typed text lies over the native PDF line
                // instead of hiding it behind a white block.
                backgroundColor: 'transparent',
                color: previewColor,
                paddingTop: 2,
                paddingRight: 6,
                paddingBottom: 2,
                paddingLeft: 6,
                lineHeight: 1.2,
                fontSize: `${fontSizePx}px`,
                fontFamily: 'Helvetica, Arial, sans-serif',
                overflow: 'hidden',
                whiteSpace: multiline ? 'pre-wrap' : 'nowrap',
                overflowWrap: multiline ? 'break-word' : undefined,
                wordBreak: multiline ? 'break-word' : undefined,
                textOverflow: multiline ? 'clip' : 'ellipsis',
                display: 'flex',
                alignItems: multiline ? 'flex-start' : 'center',
                justifyContent: multiline ? 'flex-start' : undefined,
              }}
            >
              {textValue}
            </div>
          );
        }
        return null;
      })}
    </div>
  );
};
