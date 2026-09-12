import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { ColorPicker, HEX_PATTERN } from './ColorPicker';

function renderComponent(props: {
  value?: string | null;
  disabled?: boolean;
  label?: string;
} = {}) {
  const onChange = vi.fn();
  const result = render(
    <ThemeProvider theme={createTheme()}>
      <ColorPicker
        value={props.value ?? null}
        onChange={onChange}
        disabled={props.disabled}
        label={props.label}
      />
    </ThemeProvider>,
  );
  return { onChange, ...result };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ColorPicker', () => {
  describe('compact trigger', () => {
    it('renders the compact color control', () => {
      renderComponent();
      expect(screen.getByRole('button', { name: 'Выбрать цвет' })).toBeInTheDocument();
    });

    it('displays the current color hex', () => {
      renderComponent({ value: '#FF5722' });
      expect(screen.getByText('#FF5722')).toBeInTheDocument();
    });

    it('displays dash when value is null', () => {
      renderComponent({ value: null });
      expect(screen.getByText('—')).toBeInTheDocument();
    });

    it('renders with label when provided', () => {
      renderComponent({ label: 'Цвет' });
      expect(screen.getByText('Цвет')).toBeInTheDocument();
    });

    it('uses label as aria-label when provided', () => {
      renderComponent({ label: 'Цвет тега' });
      expect(screen.getByRole('button', { name: 'Цвет тега' })).toBeInTheDocument();
    });
  });

  describe('popover interaction', () => {
    it('opens the popover when clicked', async () => {
      const user = userEvent.setup();
      renderComponent({ value: '#FF5722' });
      await user.click(screen.getByRole('button', { name: 'Выбрать цвет' }));
      expect(screen.getByText('Цвет')).toBeInTheDocument();
      expect(screen.getByLabelText('HEX-код цвета')).toBeInTheDocument();
    });

    it('renders react-colorful picker in popover', async () => {
      const user = userEvent.setup();
      renderComponent({ value: '#FF5722' });
      await user.click(screen.getByRole('button', { name: 'Выбрать цвет' }));
      // react-colorful renders a saturation area and a hue slider
      const picker = document.querySelector('.react-colorful');
      expect(picker).toBeInTheDocument();
    });

    it('closes popover on Escape', async () => {
      const user = userEvent.setup();
      renderComponent({ value: '#FF5722' });
      await user.click(screen.getByRole('button', { name: 'Выбрать цвет' }));
      expect(screen.getByLabelText('HEX-код цвета')).toBeInTheDocument();
      await user.keyboard('{Escape}');
      expect(screen.queryByLabelText('HEX-код цвета')).not.toBeInTheDocument();
    });

    it('closes popover on outside click', async () => {
      const user = userEvent.setup();
      renderComponent({ value: '#FF5722' });
      await user.click(screen.getByRole('button', { name: 'Выбрать цвет' }));
      expect(screen.getByLabelText('HEX-код цвета')).toBeInTheDocument();
      await user.click(document.body);
      expect(screen.queryByLabelText('HEX-код цвета')).not.toBeInTheDocument();
    });
  });

  describe('color selection', () => {
    it('opens the color picker when triggered', async () => {
      const user = userEvent.setup();
      renderComponent({ value: '#FF5722' });
      await user.click(screen.getByRole('button', { name: 'Выбрать цвет' }));
      
      // Verify the picker is open with HEX input
      expect(screen.getByLabelText('HEX-код цвета')).toBeInTheDocument();
      expect(screen.getByText('Убрать цвет')).toBeInTheDocument();
    });
  });

  describe('HEX input', () => {
    it('HEX input is available in the popover', async () => {
      const user = userEvent.setup();
      renderComponent({ value: '#FF5722' });
      await user.click(screen.getByRole('button', { name: 'Выбрать цвет' }));
      expect(screen.getByLabelText('HEX-код цвета')).toBeInTheDocument();
    });

    it('displays current hex in the input', async () => {
      const user = userEvent.setup();
      renderComponent({ value: '#FF5722' });
      await user.click(screen.getByRole('button', { name: 'Выбрать цвет' }));
      const input = screen.getByLabelText('HEX-код цвета') as HTMLInputElement;
      expect(input.value).toBe('#FF5722');
    });

    it('HEX input has correct aria-label', async () => {
      const user = userEvent.setup();
      renderComponent({ value: '#FF5722' });
      await user.click(screen.getByRole('button', { name: 'Выбрать цвет' }));
      expect(screen.getByLabelText('HEX-код цвета')).toHaveAttribute('aria-label', 'HEX-код цвета');
    });
  });

  describe('disabled state', () => {
    it('disabled state prevents opening', async () => {
      const user = userEvent.setup();
      renderComponent({ value: '#FF5722', disabled: true });
      await user.click(screen.getByRole('button', { name: 'Выбрать цвет' }));
      expect(screen.queryByLabelText('HEX-код цвета')).not.toBeInTheDocument();
    });

    it('trigger has disabled attribute', () => {
      renderComponent({ disabled: true });
      const trigger = screen.getByRole('button', { name: 'Выбрать цвет' });
      expect(trigger).toHaveAttribute('tabindex', '-1');
    });
  });

  describe('clear color', () => {
    it('shows clear button when value is set', async () => {
      const user = userEvent.setup();
      renderComponent({ value: '#FF5722' });
      await user.click(screen.getByRole('button', { name: 'Выбрать цвет' }));
      expect(screen.getByText('Убрать цвет')).toBeInTheDocument();
    });

    it('hides clear button when value is null', async () => {
      const user = userEvent.setup();
      renderComponent({ value: null });
      await user.click(screen.getByRole('button', { name: 'Выбрать цвет' }));
      expect(screen.queryByText('Убрать цвет')).not.toBeInTheDocument();
    });

    it('clicking clear calls onChange with null', async () => {
      const user = userEvent.setup();
      const { onChange } = renderComponent({ value: '#FF5722' });
      await user.click(screen.getByRole('button', { name: 'Выбрать цвет' }));
      await user.click(screen.getByText('Убрать цвет'));
      expect(onChange).toHaveBeenCalledWith(null);
    });
  });

  describe('accessibility', () => {
    it('trigger has aria-haspopup', () => {
      renderComponent();
      expect(screen.getByRole('button', { name: 'Выбрать цвет' })).toHaveAttribute('aria-haspopup', 'dialog');
    });

    it('trigger has aria-expanded when open', async () => {
      const user = userEvent.setup();
      renderComponent();
      const trigger = screen.getByRole('button', { name: 'Выбрать цвет' });
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      await user.click(trigger);
      expect(trigger).toHaveAttribute('aria-expanded', 'true');
    });

    it('close button has accessible label', async () => {
      const user = userEvent.setup();
      renderComponent();
      await user.click(screen.getByRole('button', { name: 'Выбрать цвет' }));
      expect(screen.getByRole('button', { name: 'Закрыть' })).toBeInTheDocument();
    });
  });

  describe('HEX_PATTERN', () => {
    it('accepts valid 6-digit hex', () => {
      expect(HEX_PATTERN.test('#FF5722')).toBe(true);
      expect(HEX_PATTERN.test('#000000')).toBe(true);
      expect(HEX_PATTERN.test('#abcdef')).toBe(true);
    });

    it('rejects invalid formats', () => {
      expect(HEX_PATTERN.test('FF5722')).toBe(false);
      expect(HEX_PATTERN.test('#FFF')).toBe(false);
      expect(HEX_PATTERN.test('#GGGGGG')).toBe(false);
      expect(HEX_PATTERN.test('rgb(255,0,0)')).toBe(false);
      expect(HEX_PATTERN.test('red')).toBe(false);
      expect(HEX_PATTERN.test('#12345678')).toBe(false);
    });
  });

  describe('null value handling', () => {
    it('null value shows dash in trigger', () => {
      renderComponent({ value: null });
      expect(screen.getByText('—')).toBeInTheDocument();
    });

    it('null value shows grey swatch', () => {
      renderComponent({ value: null });
      const trigger = screen.getByRole('button', { name: 'Выбрать цвет' });
      const swatch = trigger.querySelector('[class*="MuiBox-root"]');
      expect(swatch).toHaveStyle({ background: expect.stringContaining('linear-gradient') });
    });
  });
});
