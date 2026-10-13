import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { VisibilitySelect } from './VisibilitySelect';
import type { VisibilityScope } from '../../topics/types/Topic';

const fixture = vi.hoisted(() => {
  const onChange = vi.fn();
  return { onChange };
});

beforeEach(() => {
  vi.clearAllMocks();
});

function renderSelect(props: { value?: VisibilityScope; disabled?: boolean } = {}) {
  return render(
    <ThemeProvider theme={createTheme()}>
      <VisibilitySelect
        value={props.value ?? 'PRIVATE'}
        onChange={fixture.onChange}
        disabled={props.disabled}
      />
    </ThemeProvider>,
  );
}

describe('VisibilitySelect', () => {
  it('renders with label', () => {
    renderSelect();
    const labels = screen.getAllByText('Видимость');
    expect(labels.length).toBeGreaterThanOrEqual(1);
  });

  it('selects PRIVATE by default', async () => {
    renderSelect({ value: 'PRIVATE' });

    await userEvent.click(screen.getByRole('combobox'));

    const options = screen.getAllByRole('option');
    expect(options.some((el) => el.textContent?.includes('Приватное'))).toBe(true);
  });

  it('calls onChange when selection changes', async () => {
    renderSelect({ value: 'PRIVATE' });

    await userEvent.click(screen.getByRole('combobox'));
    await userEvent.click(await screen.findByText('Школа'));

    expect(fixture.onChange).toHaveBeenCalledWith('SCHOOL');
  });

  it('disables when disabled prop is true', () => {
    renderSelect({ disabled: true });
    const selectInput = screen.getByRole('combobox');
    expect(selectInput).toHaveAttribute('aria-disabled', 'true');
  });
});
