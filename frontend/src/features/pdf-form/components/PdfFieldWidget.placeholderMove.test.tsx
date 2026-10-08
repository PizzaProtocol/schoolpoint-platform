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

describe('PdfFieldWidget placeholder & move/delete', () => {
  it('1. field.value="" textarea not focused -> placeholder visible', () => {
    const field = makeField({ id: 'f1', value: '' });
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
    const textarea = screen.getByPlaceholderText('Введите текст') as HTMLTextAreaElement;
    expect(textarea.placeholder).toBe('Введите текст');
    expect(textarea.value).toBe('');
    expect(document.activeElement).not.toBe(textarea);
  });

  it('2. focus textarea -> placeholder attribute still present (native hides visually)', () => {
    const field = makeField({ id: 'f1', value: '' });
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
    const textarea = screen.getByPlaceholderText('Введите текст') as HTMLTextAreaElement;
    textarea.focus();
    expect(document.activeElement).toBe(textarea);
    expect(textarea.placeholder).toBe('Введите текст');
    expect(textarea.value).toBe('');
  });

  it('3. type "Привет" -> onValueChange with "Привет"', () => {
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
    fireEvent.change(textarea, { target: { value: 'Привет' } });
    expect(onValueChange).toHaveBeenCalledWith('Привет');
  });

  it('4. clear text -> value "" placeholder visible again', () => {
    const field = makeField({ id: 'f1', value: 'Привет' });
    const { rerender } = render(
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
    let textarea = screen.getByPlaceholderText('Введите текст') as HTMLTextAreaElement;
    expect(textarea.value).toBe('Привет');
    // Simulate clearing via parent prop change to ""
    const clearedField = makeField({ id: 'f1', value: '' });
    rerender(
      <PdfFieldWidget
        field={clearedField}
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
    textarea = screen.getByPlaceholderText('Введите текст') as HTMLTextAreaElement;
    expect(textarea.value).toBe('');
    expect(textarea.placeholder).toBe('Введите текст');
  });

  it('5. selected user-created -> MOVE visible', () => {
    const field = makeField({ id: 'f1', importedFromAcroForm: false });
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
    expect(screen.getByTestId('pdf-field-move')).toBeTruthy();
    expect(screen.getByTestId('pdf-field-move').getAttribute('title')).toBe('Переместить поле');
  });

  it('6. mousedown MOVE -> drag starts', () => {
    const onMove = vi.fn();
    const field = makeField({ id: 'f1', importedFromAcroForm: false });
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
    const moveBtn = screen.getByTestId('pdf-field-move');
    fireEvent.mouseDown(moveBtn, { clientX: 100, clientY: 100 });
    // after mousedown, isDragging true, next mousemove beyond threshold should trigger
    fireEvent.mouseMove(window, { clientX: 120, clientY: 100 });
    expect(onMove).toHaveBeenCalled();
  });

  it('7. mousemove MOVE -> MOVE_FIELD called, mouseup stops', () => {
    const onMove = vi.fn();
    const field = makeField({ id: 'f1', importedFromAcroForm: false });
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
    const moveBtn = screen.getByTestId('pdf-field-move');
    fireEvent.mouseDown(moveBtn, { clientX: 50, clientY: 50 });
    fireEvent.mouseMove(window, { clientX: 70, clientY: 50 });
    expect(onMove).toHaveBeenCalled();
    const callsAfterMove = onMove.mock.calls.length;
    fireEvent.mouseUp(window);
    fireEvent.mouseMove(window, { clientX: 90, clientY: 50 });
    expect(onMove.mock.calls.length).toBe(callsAfterMove); // no more after mouseup
  });

  it('9. selected user-created -> DELETE visible', () => {
    const field = makeField({ id: 'f1', importedFromAcroForm: false });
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
    expect(screen.getByTestId('pdf-field-delete')).toBeTruthy();
  });

  it('10. click DELETE -> onDelete called', () => {
    const onDelete = vi.fn();
    const field = makeField({ id: 'f1', importedFromAcroForm: false });
    render(
      <PdfFieldWidget
        field={field}
        viewport={mockViewport}
        mode="FILL"
        isSelected={true}
        onSelect={vi.fn()}
        onValueChange={vi.fn()}
        onDelete={onDelete}
        onMove={vi.fn()}
        onResize={vi.fn()}
        onTabNavigation={vi.fn()}
      />
    );
    fireEvent.click(screen.getByTestId('pdf-field-delete'));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('11. mousedown textarea -> MOVE not called', () => {
    const onMove = vi.fn();
    const field = makeField({ id: 'f1', value: '' });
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
    const textarea = screen.getByPlaceholderText('Введите текст');
    fireEvent.mouseDown(textarea);
    fireEvent.mouseMove(window, { clientX: 100, clientY: 100 });
    expect(onMove).not.toHaveBeenCalled();
  });

  it('14. VIEW -> MOVE/DELETE absent', () => {
    const field = makeField({ id: 'f1', importedFromAcroForm: false });
    render(
      <PdfFieldWidget
        field={field}
        viewport={mockViewport}
        mode="VIEW"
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
  });

  it('15. DESIGN selected user-created -> MOVE/DELETE visible', () => {
    const field = makeField({ id: 'f1', importedFromAcroForm: false });
    render(
      <PdfFieldWidget
        field={field}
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
    expect(screen.getByTestId('pdf-field-move')).toBeTruthy();
    expect(screen.getByTestId('pdf-field-delete')).toBeTruthy();
  });

  it('16. FILL selected user-created -> MOVE/DELETE visible', () => {
    const field = makeField({ id: 'f1', importedFromAcroForm: false });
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
    expect(screen.getByTestId('pdf-field-move')).toBeTruthy();
    expect(screen.getByTestId('pdf-field-delete')).toBeTruthy();
  });

  it('17. imported AcroForm -> MOVE/DELETE absent', () => {
    const field = makeField({ id: 'f1', importedFromAcroForm: true });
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
    expect(screen.queryByTestId('pdf-field-move')).toBeNull();
    expect(screen.queryByTestId('pdf-field-delete')).toBeNull();
  });

  it('buttons only when isSelected', () => {
    const field = makeField({ id: 'f1', importedFromAcroForm: false });
    render(
      <PdfFieldWidget
        field={field}
        viewport={mockViewport}
        mode="FILL"
        isSelected={false}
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
  });

  it('no span placeholder for FILL textarea', () => {
    const field = makeField({ id: 'f1', value: '' });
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
    // Ensure no <span> with "Введите текст" for FILL
    const spans = Array.from(document.querySelectorAll('span')).filter(s => s.textContent === 'Введите текст');
    expect(spans.length).toBe(0);
    expect(screen.getByPlaceholderText('Введите текст')).toBeTruthy();
  });
});
