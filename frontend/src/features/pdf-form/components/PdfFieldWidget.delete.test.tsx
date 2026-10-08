import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { PdfFieldWidget } from './PdfFieldWidget';
import { hasArmedFieldDelete } from '../model/fieldDeleteClaim';
import type { PdfExerciseField } from '../model/types';
import type { PageViewport } from 'pdfjs-dist';

function makeField(overrides: Partial<PdfExerciseField> & Pick<PdfExerciseField, 'id'>): PdfExerciseField {
  return {
    name: `field_${overrides.id}`,
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 50, y: 50, width: 150, height: 20 },
    value: '',
    required: false,
    readOnly: false,
    fontSize: 12,
    textColor: '#000000',
    ...overrides,
  };
}

const mockViewport = {
  width: 600,
  height: 800,
  scale: 1,
  convertToViewportPoint: (x: number, y: number) => [x, y] as [number, number],
  convertToPdfPoint: (x: number, y: number) => [x, y] as [number, number],
} as unknown as PageViewport;

function renderWidget(overrides: Partial<React.ComponentProps<typeof PdfFieldWidget>> = {}) {
  const onDelete = vi.fn();
  const utils = render(
    <PdfFieldWidget
      field={makeField({ id: 'f1' })}
      viewport={mockViewport}
      mode="DESIGN"
      isSelected={true}
      onSelect={vi.fn()}
      onValueChange={vi.fn()}
      onDelete={onDelete}
      onMove={vi.fn()}
      onResize={vi.fn()}
      onTabNavigation={vi.fn()}
      {...overrides}
    />
  );
  return { onDelete, ...utils };
}

/**
 * Regression: Delete/Backspace on a selected DESIGN field must delete ONLY
 * the field. The widget arms the cross-tree field-delete claim so the
 * page-level "delete question" hotkey (ExerciseEditorPage, same window
 * bubble phase) stays silent — priority FIELD DELETE > QUESTION DELETE.
 */
describe('PdfFieldWidget DESIGN Delete claim', () => {
  it('Delete on selected field deletes it and arms the claim while mounted', () => {
    const { onDelete, unmount } = renderWidget();
    expect(hasArmedFieldDelete()).toBe(true);
    fireEvent.keyDown(window, { key: 'Delete' });
    expect(onDelete).toHaveBeenCalledTimes(1);
    unmount();
    expect(hasArmedFieldDelete()).toBe(false);
  });

  it('Backspace on selected field deletes it and arms the claim', () => {
    const { onDelete, unmount } = renderWidget();
    expect(hasArmedFieldDelete()).toBe(true);
    fireEvent.keyDown(window, { key: 'Backspace' });
    expect(onDelete).toHaveBeenCalledTimes(1);
    unmount();
  });

  it('unselected field does not delete and does not claim', () => {
    const { onDelete } = renderWidget({ isSelected: false });
    expect(hasArmedFieldDelete()).toBe(false);
    fireEvent.keyDown(window, { key: 'Delete' });
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('FILL mode does not claim (fill editing owns the keys)', () => {
    const { onDelete } = renderWidget({ mode: 'FILL' });
    expect(hasArmedFieldDelete()).toBe(false);
    fireEvent.keyDown(window, { key: 'Delete' });
    expect(onDelete).not.toHaveBeenCalled();
  });
});
