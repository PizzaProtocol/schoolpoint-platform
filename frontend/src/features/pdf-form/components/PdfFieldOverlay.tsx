import React from 'react';
import type { PageViewport } from 'pdfjs-dist';
import type { EditorMode, PdfExerciseField } from '../model/types';
import { PdfFieldWidget } from './PdfFieldWidget';

interface PdfFieldOverlayProps {
  fields: PdfExerciseField[];
  viewport: PageViewport;
  mode: EditorMode;
  selectedFieldId: string | null;
  onFieldSelect: (fieldId: string | null) => void;
  onFieldValueChange: (fieldId: string, value: string | boolean) => void;
  onFieldDelete: (fieldId: string) => void;
  onFieldMove: (fieldId: string, rect: { x: number; y: number; width: number; height: number }) => void;
  onFieldResize: (fieldId: string, rect: { x: number; y: number; width: number; height: number }) => void;
  onTabNavigation: (currentFieldId: string | null, shiftKey: boolean) => void;
  onOpenTextSettings?: (fieldId: string) => void;
  onOpenAnswerSettings?: (fieldId: string) => void;
}

export function PdfFieldOverlay({
  fields,
  viewport,
  mode,
  selectedFieldId,
  onFieldSelect,
  onFieldValueChange,
  onFieldDelete,
  onFieldMove,
  onFieldResize,
  onTabNavigation,
  onOpenTextSettings,
  onOpenAnswerSettings,
}: PdfFieldOverlayProps): React.JSX.Element {
  return (
    <div
      data-field-overlay
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: `${viewport.width}px`,
        height: `${viewport.height}px`,
        pointerEvents: 'none',
        // Stacking contract (PdfPage): PDF canvas (0) < text layers (native
        // pdf.js textContent and backend TextLayerOverlay, 1) < DESIGN fields
        // (2) < TEXT_BOX deselect layer (4) < stroke/eraser/text-box
        // interaction (5). The DESIGN overlay must sit above the text layers:
        // PdfPage promotes the native text layer to zIndex 1 / pointerEvents
        // auto for text selection, and without an explicit zIndex here the
        // overlay (z auto) painted BELOW it, so real-browser clicks landed on
        // text spans and never reached PdfFieldWidget — selection (and hence
        // Delete/Backspace) never armed. Children re-enable pointer events
        // individually (see PdfFieldWidget), so the container stays
        // pointer-transparent except on the fields themselves.
        zIndex: 2,
      }}
    >
      {fields.map((field) => (
        <PdfFieldWidget
          key={field.id}
          field={field}
          viewport={viewport}
          mode={mode}
          isSelected={field.id === selectedFieldId}
          onSelect={() => onFieldSelect(field.id)}
          onValueChange={(value) => onFieldValueChange(field.id, value)}
          onDelete={() => onFieldDelete(field.id)}
          onMove={(rect) => onFieldMove(field.id, rect)}
          onResize={(rect) => onFieldResize(field.id, rect)}
          onTabNavigation={onTabNavigation}
          onOpenTextSettings={onOpenTextSettings ? () => onOpenTextSettings(field.id) : undefined}
          onOpenAnswerSettings={onOpenAnswerSettings ? () => onOpenAnswerSettings(field.id) : undefined}
        />
      ))}
    </div>
  );
}
