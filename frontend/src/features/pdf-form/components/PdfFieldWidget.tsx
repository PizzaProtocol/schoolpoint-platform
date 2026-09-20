import React, { useCallback, useEffect } from 'react';
import type { PageViewport } from 'pdfjs-dist';
import type { EditorMode, PdfExerciseField } from '../model/types';
import { pdfRectToDomRect } from '../pdf/pdfCoordinates';
import { getPdfFieldDisplayName } from '../model/pdfFieldDisplay';

interface PdfFieldWidgetProps {
  field: PdfExerciseField;
  viewport: PageViewport;
  mode: EditorMode;
  isSelected: boolean;
  onSelect: () => void;
  onValueChange: (value: string | boolean) => void;
  onDelete: () => void;
  onMove: (rect: { x: number; y: number; width: number; height: number }) => void;
  onResize: (rect: { x: number; y: number; width: number; height: number }) => void;
  onTabNavigation: (currentFieldId: string | null, shiftKey: boolean) => void;
}

export function PdfFieldWidget({
  field,
  viewport,
  mode,
  isSelected,
  onSelect,
  onValueChange,
  onDelete,
  onTabNavigation,
}: PdfFieldWidgetProps): React.JSX.Element {
  const domRect = pdfRectToDomRect(field.rect, viewport);

  // Delete key handling in DESIGN mode (all fields are first-class)
  // Guard: when focus is inside an editable control (input/textarea/select/contenteditable)
  // Backspace/Delete must perform standard text editing, not delete the PDF field.
  useEffect(() => {
    if (!isSelected || mode !== 'DESIGN') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Backspace' && e.key !== 'Delete') return;
      const target = e.target as HTMLElement | null;
      const isEditableTarget =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target != null && target.isContentEditable);
      if (isEditableTarget) {
        return;
      }
      e.preventDefault();
      onDelete();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSelected, mode, onDelete]);

  // Tab / Shift+Tab navigation in FILL mode
  useEffect(() => {
    if (!isSelected || mode !== 'FILL') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        onTabNavigation(field.id, e.shiftKey);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSelected, mode, field.id, onTabNavigation]);

  // DESIGN mode: selection only — drag and resize are DISABLED.
  // field.rect is READ ONLY from UI; only properties panel may change value/fontSize/textColor.
  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (mode === 'VIEW' || mode === 'FILL') return;
      e.stopPropagation();
      onSelect();
    },
    [mode, onSelect]
  );

  const handleValueChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (mode !== 'FILL') return;
      if (field.type === 'CHECKBOX') {
        onValueChange(e.target.checked);
      } else {
        onValueChange(e.target.value);
      }
    },
    [mode, field.type, onValueChange]
  );

  const borderStyle = isSelected
    ? '2px solid #1976d2'
    : field.importedFromAcroForm
      ? '1px solid rgba(0,0,0,0.3)'
      : '1px dashed rgba(25,118,210,0.5)';

  const isCheckbox = field.type === 'CHECKBOX';
  const hasValue = isCheckbox
    ? field.value === true || String(field.value) === 'true'
    : typeof field.value === 'string' && field.value.trim() !== '';
  const displayValue = hasValue ? String(field.value) : '';

  return (
    <>
      <div
        data-field-id={field.id}
        style={{
          position: 'absolute',
          left: domRect.left,
          top: domRect.top,
          width: domRect.width,
          height: domRect.height,
          border: borderStyle,
          background: field.type === 'CHECKBOX' ? 'rgba(255,255,255,0.9)' : 'transparent',
          cursor: mode === 'DESIGN' ? 'pointer' : mode === 'FILL' ? 'text' : 'default',
          display: 'flex',
          alignItems: 'center',
          boxSizing: 'border-box',
          overflow: 'hidden',
        }}
        onMouseDown={handleMouseDown}
        onClick={(e) => {
          if (mode === 'VIEW' || mode === 'FILL') return;
          e.stopPropagation();
          onSelect();
        }}
      >
        {mode === 'FILL' && (
          <>
            {field.type === 'TEXT' ? (
              <input
                type="text"
                value={String(field.value)}
                onChange={handleValueChange}
                readOnly={field.readOnly}
                style={{
                  width: '100%',
                  height: '100%',
                  border: 'none',
                  background: 'transparent',
                  padding: '2px 4px',
                  fontSize: field.fontSize ? `${field.fontSize * 0.75}px` : '12px',
                  fontFamily: 'Helvetica, Arial, sans-serif',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            ) : (
              <input
                type="checkbox"
                checked={field.value === true}
                onChange={handleValueChange}
                disabled={field.readOnly}
                style={{ margin: 'auto' }}
              />
            )}
          </>
        )}
        {mode === 'DESIGN' && field.type === 'TEXT' && !hasValue && (
          <span style={{ padding: '2px 4px', fontSize: 10, color: '#999', userSelect: 'none', pointerEvents: 'none' }}>
            {getPdfFieldDisplayName(field)}
          </span>
        )}
        {mode !== 'FILL' && hasValue && !isCheckbox && (
          <div
            data-field-value-display
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'flex-end',
              padding: '0 4px 2px 4px',
              fontSize: `${field.fontSize ?? 12}px`,
              fontFamily: 'Helvetica, Arial, sans-serif',
              color: field.textColor ?? '#000000',
              backgroundColor: 'transparent',
              overflow: 'hidden',
              whiteSpace: 'nowrap',
              textOverflow: 'clip',
              pointerEvents: 'none',
              boxSizing: 'border-box',
            }}
          >
            {displayValue}
          </div>
        )}
        {mode !== 'FILL' && hasValue && isCheckbox && (
          <div
            data-field-value-display
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              pointerEvents: 'none',
            }}
          >
            <input type="checkbox" checked readOnly disabled tabIndex={-1} style={{ pointerEvents: 'none' }} />
          </div>
        )}
      </div>
    </>
  );
}
