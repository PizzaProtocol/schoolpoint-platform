import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { PdfFieldProperties } from './PdfFieldProperties';
import type { PdfExerciseField } from '../model/types';

function makeField(overrides: Partial<PdfExerciseField> & Pick<PdfExerciseField, 'id'>): PdfExerciseField {
  return {
    name: `name_${overrides.id}`,
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 10, y: 20, width: 100, height: 20 },
    value: '',
    required: false,
    readOnly: false,
    fontSize: 12,
    textColor: '#000000',
    ...overrides,
  };
}

function baseProps(field: PdfExerciseField, overrides = {}) {
  return {
    field,
    onRename: vi.fn(),
    onFontSizeChange: vi.fn(),
    onTextColorChange: vi.fn(),
    onDelete: vi.fn(),
    onTypeChange: vi.fn(),
    ...overrides,
  };
}

function nameInput(): HTMLInputElement {
  return document.querySelector('input[type="text"]') as HTMLInputElement;
}

function fontSizeInput(): HTMLInputElement {
  return screen.getByLabelText('Размер шрифта') as HTMLInputElement;
}

describe('PdfFieldProperties field.id sync', () => {
  it('resets name draft and editing flag when switching to another field id', () => {
    const fieldA = makeField({ id: 'a', name: 'alpha' });
    const fieldB = makeField({ id: 'b', name: 'beta' });
    const props = baseProps(fieldA);
    const { rerender } = render(<PdfFieldProperties {...props} />);
    fireEvent.change(nameInput(), { target: { value: 'alpha-edited' } });
    expect(nameInput().dataset.nameEditing).toBe('true');

    rerender(<PdfFieldProperties {...props} field={fieldB} />);
    expect(nameInput().value).toBe('beta');
    expect(nameInput().dataset.nameEditing).toBeUndefined();
  });

  it('does NOT discard in-progress input when the same field id receives new props', () => {
    const fieldA = makeField({ id: 'a', name: 'alpha' });
    const props = baseProps(fieldA);
    const { rerender } = render(<PdfFieldProperties {...props} />);
    fireEvent.change(nameInput(), { target: { value: 'alpha-edited' } });

    rerender(<PdfFieldProperties {...props} field={{ ...fieldA, name: 'alpha-external' }} />);
    expect(nameInput().value).toBe('alpha-edited');
  });

  it('resets fontSize draft when switching to another field id', () => {
    const fieldA = makeField({ id: 'a', fontSize: 14 });
    const fieldB = makeField({ id: 'b', fontSize: 20 });
    const props = baseProps(fieldA);
    const { rerender } = render(<PdfFieldProperties {...props} />);
    fireEvent.change(fontSizeInput(), { target: { value: '2' } });
    expect((props.onFontSizeChange as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(0);

    rerender(<PdfFieldProperties {...props} field={fieldB} />);
    expect(fontSizeInput().value).toBe('20');
  });
});

describe('PdfFieldProperties disallowed legacy type', () => {
  it('shows TRUE_FALSE as a disabled locked option without polluting allowed choices', () => {
    const legacy = makeField({ id: 'legacy', type: 'TRUE_FALSE', value: false });
    const props = baseProps(legacy, { allowedTypes: ['TEXT', 'CHECKBOX'] as const });
    render(<PdfFieldProperties {...props} />);

    const select = screen.getByLabelText('Тип поля') as HTMLSelectElement;
    // Renders without crash and displays the legacy type (valid select value).
    expect(select.value).toBe('TRUE_FALSE');

    const enabled = within(select)
      .getAllByRole('option')
      .filter((o) => !(o as HTMLOptionElement).disabled)
      .map((o) => (o as HTMLOptionElement).value);
    expect(enabled).toEqual(['TEXT', 'CHECKBOX']);

    const locked = within(select).getByRole('option', { name: /недоступно/i }) as HTMLOptionElement;
    expect(locked.value).toBe('TRUE_FALSE');
    expect(locked.disabled).toBe(true);

    // The user can still migrate the legacy field to an allowed type.
    fireEvent.change(select, { target: { value: 'TEXT' } });
    expect(props.onTypeChange).toHaveBeenCalledWith('TEXT');
  });
});

describe('PdfFieldProperties deferred font-size commit', () => {
  it('does not notify the editor while typing (clear + partial input)', () => {
    const field = makeField({ id: 'f', fontSize: 12 });
    const props = baseProps(field);
    render(<PdfFieldProperties {...props} />);

    // The user can freely clear the input.
    fireEvent.change(fontSizeInput(), { target: { value: '' } });
    expect(fontSizeInput().value).toBe('');
    fireEvent.change(fontSizeInput(), { target: { value: '2' } });
    expect(fontSizeInput().value).toBe('2');
    expect(props.onFontSizeChange).not.toHaveBeenCalled();
  });

  it('commits the clamped value on blur (100 -> 72)', () => {
    const field = makeField({ id: 'f', fontSize: 12 });
    const props = baseProps(field);
    render(<PdfFieldProperties {...props} />);

    fireEvent.change(fontSizeInput(), { target: { value: '100' } });
    fireEvent.blur(fontSizeInput());
    expect(props.onFontSizeChange).toHaveBeenCalledTimes(1);
    expect(props.onFontSizeChange).toHaveBeenCalledWith(72);
    expect(fontSizeInput().value).toBe('72');
  });

  it('commits on Enter and clamps the lower bound (3 -> 6)', () => {
    const field = makeField({ id: 'f', fontSize: 12 });
    const props = baseProps(field);
    render(<PdfFieldProperties {...props} />);

    fireEvent.change(fontSizeInput(), { target: { value: '3' } });
    fireEvent.keyDown(fontSizeInput(), { key: 'Enter' });
    expect(props.onFontSizeChange).toHaveBeenCalledWith(6);
  });

  it('reverts invalid/empty input to field.fontSize without notifying', () => {
    const field = makeField({ id: 'f', fontSize: 16 });
    const props = baseProps(field);
    render(<PdfFieldProperties {...props} />);

    fireEvent.change(fontSizeInput(), { target: { value: '' } });
    fireEvent.blur(fontSizeInput());
    expect(props.onFontSizeChange).not.toHaveBeenCalled();
    expect(fontSizeInput().value).toBe('16');
  });

  it('does not notify when the committed value equals the current one', () => {
    const field = makeField({ id: 'f', fontSize: 14 });
    const props = baseProps(field);
    render(<PdfFieldProperties {...props} />);

    fireEvent.change(fontSizeInput(), { target: { value: '14' } });
    fireEvent.blur(fontSizeInput());
    expect(props.onFontSizeChange).not.toHaveBeenCalled();
  });


  it('accepts 6 and 72 as valid boundaries without clamping', () => {
    for (const size of [6, 72]) {
      const field = makeField({ id: `boundary-${size}`, fontSize: 12 });
      const props = baseProps(field);
      const { unmount } = render(<PdfFieldProperties {...props} />);
      const input = fontSizeInput();
      expect(input.min).toBe('6');
      expect(input.max).toBe('72');
      fireEvent.change(input, { target: { value: String(size) } });
      fireEvent.blur(input);
      expect(props.onFontSizeChange).toHaveBeenCalledWith(size);
      unmount();
    }
  });
});
