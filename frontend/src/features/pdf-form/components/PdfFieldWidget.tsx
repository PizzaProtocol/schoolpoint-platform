import React, { useCallback, useEffect, useState } from 'react';
import type { PageViewport } from 'pdfjs-dist';
import type { EditorMode, PdfExerciseField, PdfRect } from '../model/types';
import { domMoveToPdfRect, domResizeToPdfRect, pdfRectToDomRect } from '../pdf/pdfCoordinates';
import { getPdfFieldDisplayName } from '../model/pdfFieldDisplay';
import { normalizeTrueFalse } from '../model/trueFalse';
import { fillTextFontPx } from '../model/fillTextSize';
import { claimFieldDelete } from '../model/fieldDeleteClaim';
import { TrueFalseSelector } from './TrueFalseSelector';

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
  /** Forwarded by PdfFieldOverlay; consumed when the widget supports settings gestures. */
  onOpenTextSettings?: () => void;
  /** Forwarded by PdfFieldOverlay; consumed when the widget supports settings gestures. */
  onOpenAnswerSettings?: () => void;
}

export function PdfFieldWidget({
  field,
  viewport,
  mode,
  isSelected,
  onSelect,
  onValueChange,
  onDelete,
  onMove,
  onResize,
  onTabNavigation,
  onOpenTextSettings,
}: PdfFieldWidgetProps): React.JSX.Element {
  const domRect = pdfRectToDomRect(field.rect, viewport);
  const [isHovered, setIsHovered] = useState(false);
  // Structural editing (move/resize/delete UI) is available outside VIEW for
  // user-created fields. Production mounts this widget only in DESIGN
  // (PdfPage renders PdfFormFillLayer in FILL), and editorReducer additionally
  // guards MOVE/RESIZE/DELETE to DESIGN, so FILL emissions are harmless no-ops.
  const canStructure = mode !== 'VIEW' && !field.importedFromAcroForm;
  const showHandles = canStructure && (isSelected || isHovered);
  const showButtons = canStructure && isSelected;

  // Delete key handling in DESIGN mode (all fields are first-class)
  // Guard: when focus is inside an editable control (input/textarea/select/contenteditable)
  // Backspace/Delete must perform standard text editing, not delete the PDF field.
  // Claim: while this listener is armed, the page-level "delete question"
  // hotkey must stay silent (FIELD DELETE > QUESTION DELETE).
  useEffect(() => {
    if (!isSelected || mode !== 'DESIGN') return;

    const releaseClaim = claimFieldDelete();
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
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      releaseClaim();
    };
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

  // Selection + drag-to-move. First click on an unselected field only selects;
  // a press on an already-selected field starts a move gesture (>=4px → onMove).
  // Uses the stable press-time rect as baseline (no cumulative drift) and the
  // centralized domMoveToPdfRect conversion (viewport-aware, zoom-safe).
  const startMoveGesture = useCallback(
    (e: { clientX: number; clientY: number }, startRect: PdfRect) => {
      const startX = e.clientX;
      const startY = e.clientY;
      let moved = false;
      const onMouseMove = (ev: MouseEvent) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (!moved && Math.hypot(dx, dy) < 4) return;
        moved = true;
        onMove(domMoveToPdfRect(startRect, dx, dy, viewport));
      };
      const onMouseUp = () => {
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
      };
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    },
    [onMove, viewport]
  );

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (mode === 'VIEW') return;
      e.stopPropagation();
      const target = e.target as HTMLElement | null;
      // Presses starting on editable controls or on the toolbar/handles never
      // start a field drag (text selection / button / resize wins).
      if (
        target?.closest?.(
          'input,textarea,select,[contenteditable="true"],[role="combobox"],[data-resize-handle],[data-testid="pdf-field-move"],[data-testid="pdf-field-delete"]'
        )
      ) {
        onSelect();
        return;
      }
      if (!isSelected) {
        // First click only selects, does not drag.
        onSelect();
        return;
      }
      if (!canStructure) return;
      startMoveGesture(e, field.rect);
    },
    [mode, onSelect, isSelected, canStructure, startMoveGesture, field]
  );

  const handleMoveButtonMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      onSelect();
      if (!canStructure) return;
      startMoveGesture(e, field.rect);
    },
    [onSelect, canStructure, startMoveGesture, field]
  );

  // Corner resize: press a handle → live onResize via centralized
  // domResizeToPdfRect (min-size + page-bounds clamping inside the helper).
  // startRect is captured at press time (stable baseline, no cumulative drift).
  const beginResize = useCallback(
    (e: React.MouseEvent, handle: 'nw' | 'ne' | 'sw' | 'se', startRect: PdfRect) => {
      e.stopPropagation();
      e.preventDefault();
      if (!canStructure) return;
      onSelect();
      const startDom = pdfRectToDomRect(startRect, viewport);
      const startX = e.clientX;
      const startY = e.clientY;
      const onMouseMove = (ev: MouseEvent) => {
        onResize(
          domResizeToPdfRect(startDom, ev.clientX - startX, ev.clientY - startY, handle, viewport)
        );
      };
      const onMouseUp = () => {
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
      };
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    },
    [canStructure, onSelect, onResize, viewport]
  );

  const handleContainerMouseEnter = useCallback(() => {
    setIsHovered(true);
  }, []);

  const handleContainerMouseLeave = useCallback((e: React.MouseEvent) => {
    // Moving from the frame onto its own resize handle must keep the handles
    // alive; leaving to anywhere else hides them (unless selected).
    const related = e.relatedTarget as unknown;
    if (
      related instanceof Node &&
      (e.currentTarget as HTMLElement).contains(related)
    )
      return;
    setIsHovered(false);
  }, []);

  const handleResizeHandleMouseLeave = useCallback((e: React.MouseEvent) => {
    const related = e.relatedTarget as unknown;
    const container = (e.currentTarget as HTMLElement).parentElement;
    if (related instanceof Node && container?.contains(related)) return;
    setIsHovered(false);
  }, []);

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

  const isCheckbox = field.type === 'CHECKBOX';
  const isTrueFalse = field.type === 'TRUE_FALSE';
  const tfValue = isTrueFalse ? (normalizeTrueFalse(field.value) ?? '') : '';
  const hasValue = isCheckbox
    ? field.value === true || String(field.value) === 'true'
    : isTrueFalse
      ? tfValue !== ''
      : typeof field.value === 'string' && field.value.trim() !== '';
  // Once a fill-in text answer is entered, hide the field frame so the text
  // reads as written onto the document instead of sitting inside a box.
  const hideFilledTextBoxFrame = mode === 'FILL' && field.type === 'TEXT' && hasValue;
  const borderStyle = hideFilledTextBoxFrame
    ? '1px solid transparent'
    : isSelected
      ? '2px solid #1976d2'
      : field.importedFromAcroForm
        ? '1px solid rgba(0,0,0,0.3)'
        : '1px dashed rgba(25,118,210,0.5)';
  const displayValue = isTrueFalse ? tfValue : hasValue ? String(field.value) : '';
  // Provenance for diagnostics: which pipeline produced this frame.
  // Visible in DESIGN placeholder, native tooltip, and DOM for e2e.
  const provenance = field.detectionSource ?? (field.importedFromAcroForm ? 'ACROFORM' : undefined);
  const frameTitle = provenance != null
    ? `${field.name} · ${provenance} · p${field.pageIndex + 1} [${field.rect.x}, ${field.rect.y}, ${field.rect.width}×${field.rect.height}]`
    : `${field.name} · p${field.pageIndex + 1}`;

  return (
    <>
      <div
        data-field-id={field.id}
        {...(provenance != null ? { 'data-detection-source': provenance } : {})}
        title={frameTitle}
        style={{
          position: 'absolute',
          left: domRect.left,
          top: domRect.top,
          width: domRect.width,
          height: domRect.height,
          border: borderStyle,
          background: field.type === 'CHECKBOX' || isTrueFalse ? 'rgba(255,255,255,0.9)' : 'transparent',
          cursor: mode === 'DESIGN' ? 'pointer' : mode === 'FILL' ? 'text' : 'default',
          display: 'flex',
          alignItems: 'center',
          boxSizing: 'border-box',
          overflow: 'visible',
          pointerEvents: mode === 'VIEW' ? undefined : 'auto',
        }}
        onMouseDown={handleMouseDown}
        onMouseEnter={handleContainerMouseEnter}
        onMouseLeave={handleContainerMouseLeave}
        onClick={(e) => {
          if (mode === 'VIEW') return;
          e.stopPropagation();
          onSelect();
        }}
        onDoubleClick={() => {
          if (mode === 'VIEW' || field.importedFromAcroForm || field.type !== 'TEXT') return;
          if (isSelected) onOpenTextSettings?.();
        }}
      >
        {mode === 'FILL' && (
          <>
            {field.type === 'TEXT' ? (
              <div
                data-field-text-wrapper
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  width: '100%',
                  height: '100%',
                  boxSizing: 'border-box',
                  overflow: 'hidden',
                }}
              >
                <textarea
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (field.importedFromAcroForm || field.type !== 'TEXT') return;
                    if (isSelected) onOpenTextSettings?.();
                  }}
                  value={String(field.value)}
                  onChange={(e) => onValueChange(e.target.value)}
                  readOnly={field.readOnly}
                  rows={1}
                  placeholder="Введите текст"
                  style={{
                    width: '100%',
                    maxHeight: '100%',
                    overflow: 'auto',
                    border: 'none',
                    background: 'transparent',
                    padding: '2px 6px',
                    lineHeight: 1.2,
                    fontSize: `${field.fontSize != null ? field.fontSize * viewport.scale : fillTextFontPx(domRect.height, null)}px`,
                    fontFamily: 'Helvetica, Arial, sans-serif',
                    outline: 'none',
                    boxSizing: 'border-box',
                    pointerEvents: 'auto',
                    resize: 'none',
                  }}
                />
              </div>
            ) : isTrueFalse ? (
              <TrueFalseSelector
                ariaLabel={`${field.name}: ${tfValue === '' ? 'не отвечено' : tfValue}`}
                value={tfValue}
                disabled={field.readOnly}
                onChange={(v) => {
                  if (field.readOnly) return;
                  onValueChange(v);
                }}
                fontSize={Math.max(10, Math.min(domRect.width, domRect.height) * 0.5)}
                triggerProps={{
                  style: { width: '100%', height: '100%', pointerEvents: 'auto' },
                }}
              />
            ) : (
              <input
                type="checkbox"
                checked={field.value === true}
                onChange={handleValueChange}
                disabled={field.readOnly}
                style={{ margin: 'auto', pointerEvents: 'auto' }}
              />
            )}
          </>
        )}
        {mode === 'DESIGN' && field.type === 'TEXT' && !hasValue && (
          <span style={{ padding: '2px 4px', fontSize: 10, color: '#999', userSelect: 'none', pointerEvents: 'none' }}>
            {getPdfFieldDisplayName(field)}{provenance != null ? ` · ${provenance}` : ''}
          </span>
        )}
        {mode !== 'FILL' && hasValue && !isCheckbox && (
          <div
            data-field-value-display
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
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
        {showButtons && (
          <div
            style={{
              position: 'absolute',
              top: '-36px',
              left: 0,
              display: 'flex',
              gap: 4,
              zIndex: 13,
            }}
          >
            <button
              type="button"
              data-testid="pdf-field-move"
              title="Переместить поле"
              aria-label="Переместить поле"
              onMouseDown={handleMoveButtonMouseDown}
              onDoubleClick={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              style={{
                width: 28,
                height: 28,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'grab',
                background: '#fff',
                border: '1px solid #1976d2',
                borderRadius: 4,
                fontSize: 14,
                lineHeight: 1,
                padding: 0,
              }}
            >
              <span aria-hidden="true">⠿</span>
            </button>
            <button
              type="button"
              data-testid="pdf-field-delete"
              title="Удалить поле"
              aria-label="Удалить поле"
              onMouseDown={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              style={{
                width: 28,
                height: 28,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                background: '#fff',
                border: '1px solid #d32f2f',
                borderRadius: 4,
                fontSize: 14,
                lineHeight: 1,
                padding: 0,
              }}
            >
              <span aria-hidden="true">🗑️</span>
            </button>
          </div>
        )}
        {showHandles &&
          (
            [
              { id: 'nw', cursor: 'nw-resize', left: -5, top: -5 },
              { id: 'ne', cursor: 'ne-resize', right: -5, top: -5 },
              { id: 'sw', cursor: 'sw-resize', left: -5, bottom: -5 },
              { id: 'se', cursor: 'se-resize', right: -5, bottom: -5 },
            ] as const
          ).map((h) => (
            <div
              key={h.id}
              data-resize-handle={h.id}
              onMouseDown={(e) => beginResize(e, h.id, field.rect)}
              onDoubleClick={(e) => e.stopPropagation()}
              onMouseLeave={handleResizeHandleMouseLeave}
              style={{
                position: 'absolute',
                left: 'left' in h ? h.left : undefined,
                right: 'right' in h ? h.right : undefined,
                top: 'top' in h ? h.top : undefined,
                bottom: 'bottom' in h ? h.bottom : undefined,
                width: '10px',
                height: '10px',
                zIndex: 12,
                background: 'rgb(25, 118, 210)',
                border: '1px solid #fff',
                boxSizing: 'border-box',
                cursor: h.cursor,
              }}
            />
          ))}
      </div>
    </>
  );
}
