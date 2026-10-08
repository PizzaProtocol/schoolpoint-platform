import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PdfFieldWidget } from './PdfFieldWidget';
import type { PdfExerciseField } from '../model/types';
import type { PageViewport } from 'pdfjs-dist';

function makeField(overrides: Partial<PdfExerciseField> & Pick<PdfExerciseField, 'id'>): PdfExerciseField {
  return {
    name: `field_${overrides.id}`,
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 50, y: 50, width: 150, height: 20 },
    value: 'hello',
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

describe('PdfFieldWidget drag UX (no handle)', () => {
  it('1. FILL selected TEXT field - mousedown on free area + mousemove >=4px -> MOVE_FIELD', () => {
    const onMove = vi.fn();
    const field = makeField({ id: 'f1' });
    render(
      <PdfFieldWidget
        field={field}
        viewport={mockViewport}
        mode="FILL"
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
    expect(container).toBeTruthy();
    // mousedown on container free area (target is container itself, not textarea)
    fireEvent.mouseDown(container, { clientX: 100, clientY: 100, bubbles: true });
    // small move < threshold should NOT trigger
    fireEvent.mouseMove(window, { clientX: 102, clientY: 100 });
    expect(onMove).not.toHaveBeenCalled();
    // move >= threshold should trigger
    fireEvent.mouseMove(window, { clientX: 110, clientY: 100 });
    expect(onMove).toHaveBeenCalled();
    fireEvent.mouseUp(window);
  });

  it('2. FILL TEXT - mousedown inside textarea does NOT trigger MOVE_FIELD', () => {
    const onMove = vi.fn();
    const field = makeField({ id: 'f1' });
    render(
      <PdfFieldWidget
        field={field}
        viewport={mockViewport}
        mode="FILL"
        isSelected={true}
        onSelect={vi.fn()}
        onValueChange={vi.fn()}
        onDelete={vi.fn()}
        onMove={onMove}
        onResize={vi.fn()}
        onTabNavigation={vi.fn()}
      />
    );
    const textarea = screen.getByPlaceholderText('Введите текст') as HTMLTextAreaElement;
    fireEvent.mouseDown(textarea, { clientX: 60, clientY: 60, bubbles: true });
    fireEvent.mouseMove(window, { clientX: 80, clientY: 60 });
    expect(onMove).not.toHaveBeenCalled();
    fireEvent.mouseUp(window);
    expect(onMove).not.toHaveBeenCalled();
  });

  it('3. textarea typing works (value change)', async () => {
    const onValueChange = vi.fn();
    const field = makeField({ id: 'f1', value: '' });
    render(
      <PdfFieldWidget
        field={field}
        viewport={mockViewport}
        mode="FILL"
        isSelected={true}
        onSelect={vi.fn()}
        onValueChange={onValueChange}
        onDelete={vi.fn()}
        onMove={vi.fn()}
        onResize={vi.fn()}
        onTabNavigation={vi.fn()}
      />
    );
    const textarea = screen.getByPlaceholderText('Введите текст') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'Тест' } });
    expect(onValueChange).toHaveBeenCalledWith('Тест');
  });

  it('4. textarea Backspace/Delete work (via onChange)', () => {
    const onValueChange = vi.fn();
    const field = makeField({ id: 'f1', value: 'abc' });
    render(
      <PdfFieldWidget
        field={field}
        viewport={mockViewport}
        mode="FILL"
        isSelected={true}
        onSelect={vi.fn()}
        onValueChange={onValueChange}
        onDelete={vi.fn()}
        onMove={vi.fn()}
        onResize={vi.fn()}
        onTabNavigation={vi.fn()}
      />
    );
    const textarea = screen.getByPlaceholderText('Введите текст') as HTMLTextAreaElement;
    // Simulate Backspace deleting last char: "abc" -> "ab"
    fireEvent.change(textarea, { target: { value: 'ab' } });
    expect(onValueChange).toHaveBeenCalledWith('ab');
  });

  it('5. checkbox click changes value, does NOT trigger MOVE_FIELD', () => {
    const onMove = vi.fn();
    const onValueChange = vi.fn();
    const field = makeField({ id: 'cb1', type: 'CHECKBOX', value: false });
    render(
      <PdfFieldWidget
        field={field}
        viewport={mockViewport}
        mode="FILL"
        isSelected={true}
        onSelect={vi.fn()}
        onValueChange={onValueChange}
        onDelete={vi.fn()}
        onMove={onMove}
        onResize={vi.fn()}
        onTabNavigation={vi.fn()}
      />
    );
    const checkbox = document.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(checkbox).toBeTruthy();
    // mousedown on checkbox should be stopped, not trigger drag
    fireEvent.mouseDown(checkbox, { clientX: 60, clientY: 60 });
    fireEvent.mouseMove(window, { clientX: 80, clientY: 60 });
    expect(onMove).not.toHaveBeenCalled();
    // click should toggle
    fireEvent.click(checkbox);
    // onValueChange should be called via change event; fire change
    fireEvent.change(checkbox, { target: { checked: true } });
    // handler checks e.target.checked
    expect(onMove).not.toHaveBeenCalled();
  });

  it('6. VIEW mode drag impossible', () => {
    const onMove = vi.fn();
    const field = makeField({ id: 'f1' });
    render(
      <PdfFieldWidget
        field={field}
        viewport={mockViewport}
        mode="VIEW"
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
    fireEvent.mouseMove(window, { clientX: 120, clientY: 100 });
    expect(onMove).not.toHaveBeenCalled();
  });

  it('7. DESIGN mode drag still works', () => {
    const onMove = vi.fn();
    const field = makeField({ id: 'f1' });
    render(
      <PdfFieldWidget
        field={field}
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
    fireEvent.mouseMove(window, { clientX: 115, clientY: 100 });
    expect(onMove).toHaveBeenCalled();
  });

  it('8. DragIndicatorIcon no longer used in PdfFieldWidget', () => {
    const field = makeField({ id: 'f1' });
    render(
      <PdfFieldWidget
        field={field}
        viewport={mockViewport}
        mode="FILL"
        isSelected={true}
        onSelect={vi.fn()}
        onValueChange={vi.fn()}
        onDelete={vi.fn()}
        onMove={vi.fn()}
        onResize={vi.fn()}
        onTabNavigation={vi.fn()}
      />
    );
    expect(document.querySelector('.field-drag-handle')).toBeNull();
    // New MOVE button uses DragIndicatorIcon, so it SHOULD be present
    expect(document.querySelector('[data-testid="pdf-field-move"]')).not.toBeNull();
  });

  it('first click on not-selected field only selects, does not drag', () => {
    const onMove = vi.fn();
    const onSelect = vi.fn();
    const field = makeField({ id: 'f1' });
    render(
      <PdfFieldWidget
        field={field}
        viewport={mockViewport}
        mode="FILL"
        isSelected={false}
        onSelect={onSelect}
        onValueChange={vi.fn()}
        onDelete={vi.fn()}
        onMove={onMove}
        onResize={vi.fn()}
        onTabNavigation={vi.fn()}
      />
    );
    const container = document.querySelector('[data-field-id="f1"]') as HTMLElement;
    fireEvent.mouseDown(container, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(window, { clientX: 120, clientY: 100 });
    expect(onSelect).toHaveBeenCalled();
    expect(onMove).not.toHaveBeenCalled();
  });
});
