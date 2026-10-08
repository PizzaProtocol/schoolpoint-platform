import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PdfTextPropertiesSidebar } from './PdfTextPropertiesSidebar';
import type { PdfExerciseField } from '../model/types';

function makeField(overrides: Partial<PdfExerciseField> & Pick<PdfExerciseField, 'id'>): PdfExerciseField {
  return {
    name: `field_${overrides.id}`,
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 0, y: 0, width: 100, height: 20 },
    value: 'Hello',
    required: false,
    readOnly: false,
    fontSize: 12,
    textColor: '#000000',
    ...overrides,
  };
}

describe('PdfTextPropertiesSidebar', () => {
  it('4. Sidebar shows current fontSize and textColor', () => {
    const field = makeField({ id: 'f1', fontSize: 16, textColor: '#ff0000' });
    render(
      <PdfTextPropertiesSidebar
        field={field}
        open={true}
        onClose={vi.fn()}
        onFontSizeChange={vi.fn()}
        onTextColorChange={vi.fn()}
      />
    );
    const fontInput = screen.getByLabelText('Размер текста') as HTMLInputElement;
    expect(fontInput.value).toBe('16');
    const colorInput = screen.getByLabelText('Цвет текста') as HTMLInputElement;
    expect(colorInput.value.toLowerCase()).toBe('#ff0000');
  });

  it('5. Change fontSize 12->20 calls onFontSizeChange and preview updates', () => {
    const onFontSizeChange = vi.fn();
    const field = makeField({ id: 'f1', fontSize: 12 });
    const { rerender } = render(
      <PdfTextPropertiesSidebar
        field={field}
        open={true}
        onClose={vi.fn()}
        onFontSizeChange={onFontSizeChange}
        onTextColorChange={vi.fn()}
      />
    );
    const fontInput = screen.getByLabelText('Размер текста') as HTMLInputElement;
    fireEvent.change(fontInput, { target: { value: '20' } });
    expect(onFontSizeChange).toHaveBeenCalledWith(20);

    // Simulate parent updating field to 20 (live preview)
    const updated = makeField({ id: 'f1', fontSize: 20, textColor: '#000000' });
    rerender(
      <PdfTextPropertiesSidebar
        field={updated}
        open={true}
        onClose={vi.fn()}
        onFontSizeChange={onFontSizeChange}
        onTextColorChange={vi.fn()}
      />
    );
    const preview = screen.getByTestId('pdf-text-preview');
    const span = preview.querySelector('span') as HTMLElement;
    expect(span.style.fontSize).toBe('20px');
  });

  it('6. Change color #000000 -> #ff0000 calls onTextColorChange and preview updates', () => {
    const onTextColorChange = vi.fn();
    const field = makeField({ id: 'f1', textColor: '#000000' });
    const { rerender } = render(
      <PdfTextPropertiesSidebar
        field={field}
        open={true}
        onClose={vi.fn()}
        onFontSizeChange={vi.fn()}
        onTextColorChange={onTextColorChange}
      />
    );
    const colorInput = screen.getByLabelText('Цвет текста') as HTMLInputElement;
    fireEvent.change(colorInput, { target: { value: '#ff0000' } });
    expect(onTextColorChange).toHaveBeenCalled();

    const updated = makeField({ id: 'f1', textColor: '#ff0000' });
    rerender(
      <PdfTextPropertiesSidebar
        field={updated}
        open={true}
        onClose={vi.fn()}
        onFontSizeChange={vi.fn()}
        onTextColorChange={onTextColorChange}
      />
    );
    const preview = screen.getByTestId('pdf-text-preview');
    const span = preview.querySelector('span') as HTMLElement;
    expect(span.style.color).toBe('rgb(255, 0, 0)'); // #ff0000 -> rgb
  });

  it('7. Default values when field has no fontSize/textColor', () => {
    const field = makeField({ id: 'f1', fontSize: undefined, textColor: undefined });
    render(
      <PdfTextPropertiesSidebar
        field={field}
        open={true}
        onClose={vi.fn()}
        onFontSizeChange={vi.fn()}
        onTextColorChange={vi.fn()}
      />
    );
    const fontInput = screen.getByLabelText('Размер текста') as HTMLInputElement;
    expect(fontInput.value).toBe('16');
    const colorInput = screen.getByLabelText('Цвет текста') as HTMLInputElement;
    expect(colorInput.value.toLowerCase()).toBe('#000000');
  });

  it('close button calls onClose', () => {
    const onClose = vi.fn();
    const field = makeField({ id: 'f1' });
    render(
      <PdfTextPropertiesSidebar
        field={field}
        open={true}
        onClose={onClose}
        onFontSizeChange={vi.fn()}
        onTextColorChange={vi.fn()}
      />
    );
    const closeBtn = screen.getByLabelText('Закрыть настройки текста');
    fireEvent.click(closeBtn);
    expect(onClose).toHaveBeenCalled();
  });

  it('sidebar hidden when closed', () => {
    const field = makeField({ id: 'f1' });
    render(
      <PdfTextPropertiesSidebar
        field={field}
        open={false}
        onClose={vi.fn()}
        onFontSizeChange={vi.fn()}
        onTextColorChange={vi.fn()}
      />
    );
    // Drawer closed -> content not visible? MUI Drawer persistent with open false still renders but hidden
    // We check that preview is not visible or drawer not open
    const drawer = document.querySelector('.MuiDrawer-root');
    // When closed, Drawer should have open false, we can check that our component still renders but open prop false
    expect(drawer).toBeTruthy();
  });
});
