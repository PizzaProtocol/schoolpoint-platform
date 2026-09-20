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
}: PdfFieldOverlayProps): React.JSX.Element {
  return (
    <div
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        pointerEvents: mode === 'VIEW' ? 'none' : 'auto',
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
        />
      ))}
    </div>
  );
}
