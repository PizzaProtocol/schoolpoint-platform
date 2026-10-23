import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PointsField, parsePointsInput, POINTS_FIELD_LABEL, POINTS_FIELD_ERROR } from './PointsField';

describe('parsePointsInput', () => {
  it('accepts a positive integer', () => {
    expect(parsePointsInput('1')).toBe(1);
    expect(parsePointsInput('10')).toBe(10);
    expect(parsePointsInput(' 25 ')).toBe(25);
  });

  it('rejects an empty, zero, fractional or non-numeric value', () => {
    expect(parsePointsInput('')).toBeNull();
    expect(parsePointsInput('   ')).toBeNull();
    expect(parsePointsInput('0')).toBeNull();
    expect(parsePointsInput('-5')).toBeNull();
    expect(parsePointsInput('1.5')).toBeNull();
    expect(parsePointsInput('abc')).toBeNull();
    expect(parsePointsInput('1e3')).toBeNull();
    expect(parsePointsInput(null)).toBeNull();
    expect(parsePointsInput(undefined)).toBeNull();
  });
});

/**
 * Контролируемый харнесс: поле хранит текст, как в композере, поэтому
 * очистка не откатывается на предыдущее значение.
 */
function Harness({ initial = '10', onChange }: { initial?: string; onChange?: (raw: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <PointsField
      value={value}
      onChange={(raw) => {
        setValue(raw);
        onChange?.(raw);
      }}
    />
  );
}

describe('PointsField', () => {
  it('shows the label and links it to the numeric input', () => {
    render(<Harness />);

    expect(screen.getByText(POINTS_FIELD_LABEL)).toBeInTheDocument();
    const input = screen.getByRole('spinbutton', { name: POINTS_FIELD_LABEL });
    expect(input).toHaveValue(10);
  });

  it('lets the author clear the value completely without restoring it', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    const input = screen.getByRole('spinbutton', { name: POINTS_FIELD_LABEL });
    await user.clear(input);

    expect((input as HTMLInputElement).value).toBe('');
    expect(onChange).toHaveBeenLastCalledWith('');
    // Значение не возвращается само: поле остаётся пустым.
    expect((input as HTMLInputElement).value).toBe('');
  });

  it('accepts a new value typed after clearing', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    const input = screen.getByRole('spinbutton', { name: POINTS_FIELD_LABEL });
    await user.clear(input);
    await user.type(input, '25');

    expect((input as HTMLInputElement).value).toBe('25');
    expect(onChange).toHaveBeenLastCalledWith('25');
  });

  it('keeps an invalid value in the field and only complains after the focus leaves', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const input = screen.getByRole('spinbutton', { name: POINTS_FIELD_LABEL });
    await user.clear(input);
    await user.type(input, '0');

    // Пока автор печатает — ошибки нет.
    expect(input).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByText(POINTS_FIELD_ERROR)).not.toBeInTheDocument();

    await user.tab();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(POINTS_FIELD_ERROR)).toBeInTheDocument();
    expect(input).toHaveAttribute('aria-describedby', screen.getByText(POINTS_FIELD_ERROR).id);
  });

  it('does not report an error for a valid value', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const input = screen.getByRole('spinbutton', { name: POINTS_FIELD_LABEL });
    await user.clear(input);
    await user.type(input, '7');
    await user.tab();

    expect(input).not.toHaveAttribute('aria-invalid', 'true');
  });
});
