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
    value: 'Hello',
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

describe('PdfFieldWidget double click - Text Settings', () => {
  it('1. TEXT field selected double click field-container -> opens sidebar', () => {
    const onOpen = vi.fn();
    const field = makeField({ id: 'f1', type: 'TEXT' });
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
        onOpenTextSettings={onOpen}
      />
    );
    const container = document.querySelector('[data-field-id="f1"]') as HTMLElement;
    fireEvent.doubleClick(container);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('2. Double click textarea -> opens sidebar and preserves focus/selection', () => {
    const onOpen = vi.fn();
    const field = makeField({ id: 'f1', value: 'Hello world' });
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
        onOpenTextSettings={onOpen}
      />
    );
    const textarea = screen.getByPlaceholderText('Введите текст') as HTMLTextAreaElement;
    textarea.focus();
    expect(document.activeElement).toBe(textarea);
    fireEvent.doubleClick(textarea);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(textarea);
    // value should remain Hello world, not cleared
    expect(textarea.value).toBe('Hello world');
  });

  it('3. Double click checkbox -> does NOT open text sidebar', () => {
    const onOpen = vi.fn();
    const field = makeField({ id: 'f1', type: 'CHECKBOX', value: false });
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
        onOpenTextSettings={onOpen}
      />
    );
    const container = document.querySelector('[data-field-id="f1"]') as HTMLElement;
    fireEvent.doubleClick(container);
    expect(onOpen).not.toHaveBeenCalled();
    const checkbox = document.querySelector('input[type="checkbox"]') as HTMLInputElement;
    if (checkbox) fireEvent.doubleClick(checkbox);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('VIEW double click TEXT -> does NOT open', () => {
    const onOpen = vi.fn();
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
        onMove={vi.fn()}
        onResize={vi.fn()}
        onTabNavigation={vi.fn()}
        onOpenTextSettings={onOpen}
      />
    );
    const container = document.querySelector('[data-field-id="f1"]') as HTMLElement;
    fireEvent.doubleClick(container);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('imported AcroForm double click -> does NOT open', () => {
    const onOpen = vi.fn();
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
        onOpenTextSettings={onOpen}
      />
    );
    const container = document.querySelector('[data-field-id="f1"]') as HTMLElement;
    fireEvent.doubleClick(container);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('10. Double click MOVE button does NOT open sidebar (stopPropagation)', () => {
    const onOpen = vi.fn();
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
        onOpenTextSettings={onOpen}
      />
    );
    const moveBtn = screen.getByTestId('pdf-field-move');
    fireEvent.doubleClick(moveBtn);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('11. Double click DELETE button does NOT open sidebar', () => {
    const onOpen = vi.fn();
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
        onOpenTextSettings={onOpen}
      />
    );
    const delBtn = screen.getByTestId('pdf-field-delete');
    fireEvent.doubleClick(delBtn);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('12. Double click textarea preserves native word selection (no preventDefault)', () => {
    const onOpen = vi.fn();
    const field = makeField({ id: 'f1', value: 'Hello world' });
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
        onOpenTextSettings={onOpen}
      />
    );
    const textarea = screen.getByPlaceholderText('Введите текст') as HTMLTextAreaElement;
    textarea.focus();
    textarea.setSelectionRange(0, 5); // select "Hello"
    fireEvent.doubleClick(textarea);
    expect(onOpen).toHaveBeenCalled();
    // selection should still be Hello (not cleared)
    expect(textarea.value.substring(textarea.selectionStart, textarea.selectionEnd)).toBe('Hello');
  });
});

describe('PdfFieldWidget TRUE_FALSE selector (FILL)', () => {
  function renderTF(value: string | boolean, onValueChange: (v: string | boolean) => void) {
    const field = makeField({ id: 'tf1', type: 'TRUE_FALSE', value });
    render(
      <PdfFieldWidget
        field={field}
        viewport={mockViewport}
        mode="FILL"
        isSelected={false}
        onSelect={vi.fn()}
        onValueChange={onValueChange}
        onDelete={vi.fn()}
        onMove={vi.fn()}
        onResize={vi.fn()}
        onTabNavigation={vi.fn()}
      />
    );
  }

  function tfTrigger(): HTMLElement {
    const el = document.querySelector('[data-field-id="tf1"] [role="combobox"]') as HTMLElement | null;
    expect(el).not.toBeNull();
    return el as HTMLElement;
  }

  function pickOption(name: string): void {
    fireEvent.click(tfTrigger());
    fireEvent.click(screen.getByRole('option', { name }));
  }

  it('renders a T/F dropdown trigger showing the current value instead of a free-text input', () => {
    const onValueChange = vi.fn();
    renderTF('T', onValueChange);
    expect(tfTrigger().textContent).toBe('T');
    expect(document.querySelector('[data-field-id="tf1"] select')).toBeNull();
    expect(document.querySelector('[data-field-id="tf1"] input')).toBeNull();
  });

  it('menu offers empty / T / F and picks the new value (clears back to empty)', () => {
    const onValueChange = vi.fn();
    renderTF('', onValueChange);
    fireEvent.click(tfTrigger());
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['—', 'T', 'F']);
    fireEvent.click(screen.getByRole('option', { name: 'F' }));
    expect(onValueChange).toHaveBeenCalledWith('F');
    pickOption('Без ответа');
    expect(onValueChange).toHaveBeenCalledWith('');
  });
});
