import React, { useCallback, useMemo } from 'react';
import type { PageViewport } from 'pdfjs-dist';
import type { PdfExerciseField, PdfExerciseFieldType } from '../model/types';
import { DEFAULT_PDF_FIELD_FONT_SIZE_PT } from '../model/types';
import type { FillValuesMap, FieldValue } from '../model/fillTypes';
import { getFieldInteractionDomRect, getFieldVisualDomRect } from '../pdf/pdfCoordinates';
import { normalizeTrueFalse } from '../model/trueFalse';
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
      onFieldFocus(fieldId);
      if (onFieldSelect) onFieldSelect(fieldId);
    },
    [onFieldFocus, onFieldSelect, pageFields, values, onFieldValueChange]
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
        const visualRect = getFieldVisualDomRect(field.rect, viewport);
        const interactionRect = getFieldInteractionDomRect(field.rect, viewport);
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
        return (
          <div
            key={field.id}
            data-field-id={field.id}
            data-fill-hit-area
            {...(isSelected && !isCheckbox ? { 'data-selected': '' } : {})}
            {...(field.type === 'TEXT' ? { className: 'pdf-fill-hit-text' } : {})}
            onPointerDown={makeFieldPointerDownHandler(field.id, field.type)}
            onClick={(e) => {
              if (isCheckbox) {
                e.stopPropagation();
                e.preventDefault();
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
              cursor: isCheckbox ? (field.readOnly ? 'default' : 'pointer') : undefined,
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
        const visualRect = getFieldVisualDomRect(field.rect, viewport);
        const interactionRect = getFieldInteractionDomRect(field.rect, viewport);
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
          return (
            <div
              key={`visual-${field.id}`}
              data-field-id={field.id}
              data-fill-visual={isActive ? '' : undefined}
              data-fill-preview={!isActive ? '' : undefined}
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
                border: '1.5px solid #222',
                backgroundColor: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 1,
                opacity: field.readOnly ? 0.7 : 1,
              }}
            >
              {isChecked && (
                <svg viewBox="0 0 24 24" width="70%" height="70%" style={{ display: 'block' }} aria-hidden>
                  <path d="M5 13l4 4L19 7" stroke="#1976d2" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </div>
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

        if (isActiveText) {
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
                // Transparent fill: the native PDF answer line must show
                // through while typing (opaque white used to paint over it).
                backgroundColor: field.readOnly ? 'transparent' : 'rgba(0, 102, 204, 0.05)',
                color: field.textColor ?? '#000000',
                paddingTop: 2,
                paddingRight: 6,
                paddingBottom: 2,
                paddingLeft: 6,
                lineHeight: 1.2,
                fontSize: `${fontSizePx}px`,
                fontFamily: 'Helvetica, Arial, sans-serif',
                cursor: field.readOnly ? 'default' : 'text',
                borderRadius: 1,
              }}
            />
          );
        }

        // Inactive preview for TEXT
        if (field.type === 'TEXT') {
          const textValue = typeof value === 'string' ? value : '';
          if (!textValue) return null;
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
                color: field.textColor ?? '#000000',
                paddingTop: 2,
                paddingRight: 6,
                paddingBottom: 2,
                paddingLeft: 6,
                lineHeight: 1.2,
                fontSize: `${fontSizePx}px`,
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
        return null;
      })}
    </div>
  );
};
