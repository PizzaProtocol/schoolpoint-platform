import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { PdfFieldProperties } from './PdfFieldProperties';
import type { PdfExerciseField } from '../model/types';

const textField: PdfExerciseField = {
  id: 'f1',
  name: 'answer',
  type: 'TEXT',
  pageIndex: 0,
  rect: { x: 10, y: 20, width: 100, height: 20 },
  value: '',
  required: false,
  readOnly: false,
};

const checkboxField: PdfExerciseField = { ...textField, id: 'f2', type: 'CHECKBOX', value: false };

function baseProps(overrides = {}) {
  return {
    field: textField,
    onRename: vi.fn(),
    onFontSizeChange: vi.fn(),
    onTextColorChange: vi.fn(),
    onDelete: vi.fn(),
    onTypeChange: vi.fn(),
    ...overrides,
  };
}

function typeOptions(): string[] {
  const select = screen.getByLabelText('Тип поля');
  return within(select as HTMLElement)
    .getAllByRole('option')
    .map((o) => (o as HTMLOptionElement).value);
}

describe('PdfFieldProperties.allowedTypes', () => {
  it('default (absent) offers all three types — Exercise byte-identical', () => {
    render(<PdfFieldProperties {...baseProps()} />);
    expect(typeOptions()).toEqual(['TEXT', 'CHECKBOX', 'TRUE_FALSE']);
  });

  it('lesson subset excludes TRUE_FALSE from the type select', () => {
    render(<PdfFieldProperties {...baseProps({ allowedTypes: ['TEXT', 'CHECKBOX'] })} />);
    expect(typeOptions()).toEqual(['TEXT', 'CHECKBOX']);
  });

  it('hides the checkbox-mode radio when TRUE_FALSE is not allowed', () => {
    const { rerender } = render(
      <PdfFieldProperties {...baseProps({ field: checkboxField, allowedTypes: ['TEXT', 'CHECKBOX'] })} />,
    );
    expect(screen.queryByRole('radiogroup', { name: 'Режим работы чекбокса' })).not.toBeInTheDocument();

    rerender(<PdfFieldProperties {...baseProps({ field: checkboxField })} />);
    expect(screen.getByRole('radiogroup', { name: 'Режим работы чекбокса' })).toBeInTheDocument();
  });
});
