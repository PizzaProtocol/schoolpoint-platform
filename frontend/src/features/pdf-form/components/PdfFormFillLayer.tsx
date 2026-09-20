import React, { useCallback, useMemo } from 'react';
import type { PageViewport } from 'pdfjs-dist';
import type { PdfExerciseField, PdfExerciseFieldType } from '../model/types';
import type { FillValuesMap, FieldValue } from '../model/fillTypes';
import { pdfRectToDomRect } from '../pdf/pdfCoordinates';

const DEFAULT_PDF_SCALE = 1.5;
const MIN_TEXT_HEIGHT_PX = 30;
const TEXT_FONT_SIZE_PX = 15;
const MIN_TEXT_FONT_SIZE_PX = 12;

function getTextFieldDisplayRect(
  domRect: { left: number; top: number; width: number; height: number },
  viewport: PageViewport
): { left: number; top: number; width: number; height: number } {
  const scaleFactor = viewport.scale / DEFAULT_PDF_SCALE;
  const height = Math.max(domRect.height, MIN_TEXT_HEIGHT_PX * scaleFactor);
  return {
    left: domRect.left,
    top: domRect.top + domRect.height - height,
    width: domRect.width,
    height,
  };
}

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
}) => {
  const pageFields = useMemo(
    () => fields.filter((field) => field.pageIndex === pageIndex),
    [fields, pageIndex]
  );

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
    (fieldId: string, type: PdfExerciseFieldType, e: React.ChangeEvent<HTMLInputElement>) => {
      const val: FieldValue = type === 'CHECKBOX' ? e.target.checked : e.target.value;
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

  const makeFieldPointerDownHandler = useCallback(
    (fieldId: string) => (e: React.PointerEvent) => {
      e.stopPropagation();
      onFieldFocus(fieldId);
      if (onFieldSelect) onFieldSelect(fieldId);
    },
    [onFieldFocus, onFieldSelect]
  );

  if (pageFields.length === 0) {
    return null;
  }

  const scaleFactor = viewport.scale / DEFAULT_PDF_SCALE;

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
        const domRect = pdfRectToDomRect(field.rect, viewport);
        const isCheckbox = field.type === 'CHECKBOX';
        const displayRect = isCheckbox ? domRect : getTextFieldDisplayRect(domRect, viewport);
        const isSelected = selectedFieldId != null && field.id === selectedFieldId;

        return (
          <div
            key={field.id}
            data-field-id={field.id}
            data-fill-hit-area
            onPointerDown={makeFieldPointerDownHandler(field.id)}
            style={{
              position: 'absolute',
              left: `${displayRect.left}px`,
              top: `${displayRect.top}px`,
              width: `${displayRect.width}px`,
              height: `${displayRect.height}px`,
              pointerEvents: 'auto',
              zIndex: 1,
              border: isSelected ? '2px solid #1976d2' : '1px solid transparent',
              background: isSelected ? 'rgba(25,118,210,0.08)' : 'transparent',
              borderRadius: 2,
              boxSizing: 'border-box',
            }}
          />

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
        const domRect = pdfRectToDomRect(field.rect, viewport);
        const isCheckbox = field.type === 'CHECKBOX';
        const displayRect = isCheckbox ? domRect : getTextFieldDisplayRect(domRect, viewport);
        const value = values[field.id];
        const textFontSize = Math.max(MIN_TEXT_FONT_SIZE_PX, TEXT_FONT_SIZE_PX * scaleFactor);
        const isActive = field.id === activeFieldId;

        if (isActive) {
          if (field.type === 'TEXT') {
            return (
              <input
                key={`visual-${field.id}`}
                ref={(el) => setFieldRef(field.id, el)}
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
                onKeyDown={(e) => handleKeyDown(field.id, e)}
                style={{
                  position: 'absolute',
                  left: `${displayRect.left}px`,
                  top: `${displayRect.top}px`,
                  width: `${displayRect.width}px`,
                  height: `${displayRect.height}px`,
                  boxSizing: 'border-box',
                  pointerEvents: 'auto',
                  zIndex: 2,
                  border: '1px solid #0066cc',
                  outline: '2px solid rgba(0, 102, 204, 0.5)',
                  outlineOffset: '-1px',
                  backgroundColor: field.readOnly ? 'transparent' : '#ffffff',
                  color: field.textColor ?? '#000000',
                  paddingTop: 6,
                  paddingRight: 4,
                  paddingBottom: 0,
                  paddingLeft: 4,
                  fontSize: `${field.fontSize ?? textFontSize}px`,
                  fontFamily: 'Helvetica, Arial, sans-serif',
                  cursor: field.readOnly ? 'default' : 'text',
                  borderRadius: 1,
                }}
              />
            );
          }

          return (
            <input
              key={`visual-${field.id}`}
              ref={(el) => setFieldRef(field.id, el)}
              type="checkbox"
              name={field.name}
              checked={value === true}
              disabled={field.readOnly}
              required={field.required}
              tabIndex={field.readOnly ? -1 : 0}
              data-field-id={field.id}
              data-fill-visual
              aria-label={field.name}
              onChange={(e) => handleChange(field.id, 'CHECKBOX', e)}
              onKeyDown={(e) => handleKeyDown(field.id, e)}
              style={{
                position: 'absolute',
                left: `${displayRect.left}px`,
                top: `${displayRect.top}px`,
                width: `${displayRect.width}px`,
                height: `${displayRect.height}px`,
                pointerEvents: 'auto',
                zIndex: 2,
                cursor: field.readOnly ? 'default' : 'pointer',
              }}
            />
          );
        }

        // Inactive preview: keep filled value visible even when not focused.
        // Does NOT use local state; reads from persistent values map.
        // Pointer events disabled so hit-area underneath still receives clicks.
        if (field.type === 'TEXT') {
          const textValue = typeof value === 'string' ? value : '';
          if (!textValue) return null;
          return (
            <div
              key={`preview-${field.id}`}
              data-field-id={field.id}
              data-fill-preview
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
                backgroundColor: '#ffffff',
                color: field.textColor ?? '#000000',
                paddingTop: 6,
                paddingRight: 4,
                paddingBottom: 0,
                paddingLeft: 4,
                fontSize: `${field.fontSize ?? textFontSize}px`,
                fontFamily: 'Helvetica, Arial, sans-serif',
                overflow: 'hidden',
                whiteSpace: 'nowrap',
                textOverflow: 'ellipsis',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              {textValue}
            </div>
          );
        }

        // CHECKBOX preview
        if (value === true) {
          return (
            <input
              key={`preview-${field.id}`}
              type="checkbox"
              checked
              disabled
              readOnly
              tabIndex={-1}
              data-field-id={field.id}
              data-fill-preview
              aria-label={field.name}
              style={{
                position: 'absolute',
                left: `${displayRect.left}px`,
                top: `${displayRect.top}px`,
                width: `${displayRect.width}px`,
                height: `${displayRect.height}px`,
                pointerEvents: 'none',
                zIndex: 2,
              }}
            />
          );
        }
        return null;
      })}
    </div>
  );
};
