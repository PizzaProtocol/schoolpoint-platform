import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TrueFalseSelector } from './TrueFalseSelector';

function renderSelector(value: '' | 'T' | 'F', onChange: (v: '' | 'T' | 'F') => void, disabled = false) {
  return render(
    <TrueFalseSelector
      ariaLabel="tf_1: не отвечено"
      value={value}
      disabled={disabled}
      onChange={onChange}
      triggerProps={{ 'data-field-id': 'tf1' }}
    />,
  );
}

function trigger(): HTMLElement {
  const el = document.querySelector('[data-field-id="tf1"][role="combobox"]');
  expect(el).not.toBeNull();
  return el as HTMLElement;
}

function openMenu(): HTMLElement {
  fireEvent.click(trigger());
  const listbox = screen.getByRole('listbox');
  expect(listbox).toBeInTheDocument();
  return listbox;
}

describe('TrueFalseSelector', () => {
  it('renders the current value on the trigger instead of a native select', () => {
    renderSelector('T', vi.fn());
    expect(trigger().textContent).toBe('T');
    expect(document.querySelector('select')).toBeNull();
    expect(trigger()).toHaveAttribute('aria-label', 'tf_1: не отвечено');
  });

  it('opens a styled menu with the three options (—, T, F)', () => {
    renderSelector('', vi.fn());
    const listbox = openMenu();
    const options = within(listbox).getAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual(['—', 'T', 'F']);
  });

  it('marks the current value selected and reports the pick, then closes', () => {
    const onChange = vi.fn();
    renderSelector('', onChange);
    const listbox = openMenu();
    expect(within(listbox).getByRole('option', { name: 'T' })).toHaveAttribute('aria-selected', 'false');
    fireEvent.click(within(listbox).getByRole('option', { name: 'F' }));
    expect(onChange).toHaveBeenCalledWith('F');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('picks empty back via the dash option', () => {
    const onChange = vi.fn();
    renderSelector('T', onChange);
    openMenu();
    fireEvent.click(screen.getByRole('option', { name: 'Без ответа' }));
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('disabled trigger never opens the menu', () => {
    renderSelector('F', vi.fn(), true);
    expect(trigger()).toBeDisabled();
    fireEvent.click(trigger());
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});
