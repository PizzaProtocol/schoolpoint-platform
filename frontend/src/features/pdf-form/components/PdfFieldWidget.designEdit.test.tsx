import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PdfFieldWidget } from './PdfFieldWidget';
import { editorReducer } from '../model/editorReducer';
import { INITIAL_STATE, type PdfExerciseField } from '../model/types';
import type { PageViewport } from 'pdfjs-dist';

/**
 * Regression for interactive-PDF /edit: DESIGN fields are selectable,
 * deletable (button + Delete/Backspace) and draggable/resizable.
 * Save itself is unchanged — PdfFormEditor.onChange already forwards
 * state.fields to PdfQuestionComposer, which bulk-replaces via PUT.
 */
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

describe('PdfFieldWidget DESIGN edit (delete + drag-move + resize)', () => {
  it('selected field shows corner markers and a delete button; click deletes', () => {
    const onDelete = vi.fn();
    render(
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
      />
    );
    expect(document.querySelector('[data-resize-handle="se"]')).not.toBeNull();
    expect(document.querySelector('[data-resize-handle="nw"]')).not.toBeNull();
    fireEvent.click(screen.getByTestId('pdf-field-delete'));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('Delete/Backspace key on a selected DESIGN field deletes it', () => {
    const onDelete = vi.fn();
    render(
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
      />
    );
    document.body.focus();
    fireEvent.keyDown(window, { key: 'Delete' });
    expect(onDelete).toHaveBeenCalledTimes(1);
    onDelete.mockClear();
    fireEvent.keyDown(window, { key: 'Backspace' });
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('dragging a selected DESIGN field reports updated x/y via onMove', () => {
    const onMove = vi.fn();
    render(
      <PdfFieldWidget
        field={makeField({ id: 'f1', rect: { x: 50, y: 50, width: 150, height: 20 } })}
        viewport={mockViewport}
        mode="DESIGN"
        isSelected={true}
        onSelect={vi.fn()}
        onValueChange={vi.fn()}
        onDelete={vi.fn()}
        onMove={onMove}
        onResize={vi.fn()}
        onTabNavigation={vi.fn()}
      />
    );
    const container = document.querySelector('[data-field-id="f1"]') as HTMLElement;
    fireEvent.mouseDown(container, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(window, { clientX: 102, clientY: 100 });
    expect(onMove).not.toHaveBeenCalled();
    fireEvent.mouseMove(window, { clientX: 130, clientY: 120 });
    expect(onMove).toHaveBeenCalled();
    const rect = onMove.mock.calls[0][0];
    expect(rect.x).toBeGreaterThan(50);
    fireEvent.mouseUp(window);
  });

  it('first press on an unselected field only selects, does not move', () => {
    const onMove = vi.fn();
    const onSelect = vi.fn();
    render(
      <PdfFieldWidget
        field={makeField({ id: 'f1' })}
        viewport={mockViewport}
        mode="DESIGN"
        isSelected={false}
        onSelect={onSelect}
        onValueChange={vi.fn()}
        onDelete={vi.fn()}
        onMove={onMove}
        onResize={vi.fn()}
        onTabNavigation={vi.fn()}
      />
    );
    expect(screen.queryByTestId('pdf-field-delete')).toBeNull();
    const container = document.querySelector('[data-field-id="f1"]') as HTMLElement;
    fireEvent.mouseDown(container, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(window, { clientX: 130, clientY: 100 });
    expect(onSelect).toHaveBeenCalled();
    expect(onMove).not.toHaveBeenCalled();
  });

  it('SE corner resize reports a bigger rect via onResize', () => {
    const onResize = vi.fn();
    render(
      <PdfFieldWidget
        field={makeField({ id: 'f1', rect: { x: 50, y: 50, width: 100, height: 20 } })}
        viewport={mockViewport}
        mode="DESIGN"
        isSelected={true}
        onSelect={vi.fn()}
        onValueChange={vi.fn()}
        onDelete={vi.fn()}
        onMove={vi.fn()}
        onResize={onResize}
        onTabNavigation={vi.fn()}
      />
    );
    const handle = document.querySelector('[data-resize-handle="se"]') as HTMLElement;
    fireEvent.mouseDown(handle, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(window, { clientX: 130, clientY: 120 });
    expect(onResize).toHaveBeenCalled();
    const rect = onResize.mock.calls[0][0];
    expect(rect.width).toBeGreaterThan(100);
    expect(rect.height).toBeGreaterThan(20);
    fireEvent.mouseUp(window);
  });

  it('imported AcroForm fields expose no delete/move/resize affordances', () => {
    render(
      <PdfFieldWidget
        field={makeField({ id: 'imp', importedFromAcroForm: true })}
        viewport={mockViewport}
        mode="DESIGN"
        isSelected={true}
        onSelect={vi.fn()}
        onValueChange={vi.fn()}
        onDelete={vi.fn()}
        onMove={vi.fn()}
        onResize={vi.fn()}
        onTabNavigation={vi.fn()}
      />
    );
    expect(screen.queryByTestId('pdf-field-move')).toBeNull();
    expect(screen.queryByTestId('pdf-field-delete')).toBeNull();
    expect(document.querySelector('[data-resize-handle="se"]')).toBeNull();
  });

  it('reducer: deleted + moved fields produce a save payload without the removed field', () => {
    const f1 = makeField({ id: 'a' });
    const f2 = makeField({ id: 'b' });
    let state = { ...INITIAL_STATE, mode: 'DESIGN' as const, fields: [f1, f2] } as typeof INITIAL_STATE;
    state = editorReducer(state, { type: 'DELETE_FIELD', fieldId: 'a' });
    state = editorReducer(state, {
      type: 'MOVE_FIELD',
      fieldId: 'b',
      rect: { x: 200, y: 300, width: 150, height: 20 },
    });
    expect(state.fields.length).toBe(1);
    expect(state.fields[0].id).toBe('b');
    expect(state.fields[0].rect.x).toBe(200);
    expect(state.fields[0].rect.y).toBe(300);
  });
});
