import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TextFormattingToolbar } from './TextFormattingToolbar';
import { TextColorPicker, TEXT_COLOR_PRESETS, HEX_COLOR_PATTERN } from './TextColorPicker';
import { FontSizePicker, FONT_SIZE_PRESETS, FONT_SIZE_MIN, FONT_SIZE_MAX } from './FontSizePicker';
import type { SelectionMarkState } from '../model/textSelection';

const NO_MARKS: SelectionMarkState = {
  bold: 'inactive',
  italic: 'inactive',
  underline: 'inactive',
  strikethrough: 'inactive',
  inlineCode: 'inactive',
  textColor: undefined,
  fontSize: undefined,
};

function renderToolbar(marks: SelectionMarkState = NO_MARKS) {
  const callbacks = {
    onToggleLegacyMark: vi.fn(),
    onSetTextColor: vi.fn(),
    onClearTextColor: vi.fn(),
    onSetFontSize: vi.fn(),
    onClearFontSize: vi.fn(),
    onLinkClick: vi.fn(),
    onPickerOpenChange: vi.fn(),
  };
  render(<TextFormattingToolbar marks={marks} {...callbacks} />);
  return callbacks;
}

describe('TextFormattingToolbar — legacy mark states', () => {
  it('active bold renders aria-pressed="true" and data-state="active"', () => {
    renderToolbar({ ...NO_MARKS, bold: 'active' });
    const bold = screen.getByRole('button', { name: 'Жирный' });
    expect(bold).toHaveAttribute('aria-pressed', 'true');
    expect(bold).toHaveAttribute('data-state', 'active');
  });

  it('inactive bold renders aria-pressed="false"', () => {
    renderToolbar({ ...NO_MARKS, bold: 'inactive' });
    expect(screen.getByRole('button', { name: 'Жирный' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('mixed bold renders aria-pressed="mixed" and data-state="mixed"', () => {
    renderToolbar({ ...NO_MARKS, bold: 'mixed' });
    const bold = screen.getByRole('button', { name: 'Жирный' });
    expect(bold).toHaveAttribute('aria-pressed', 'mixed');
    expect(bold).toHaveAttribute('data-state', 'mixed');
  });

  it('every legacy mark passes its own state to the button', () => {
    renderToolbar({
      ...NO_MARKS,
      italic: 'active',
      underline: 'mixed',
      strikethrough: 'inactive',
      inlineCode: 'active',
    });
    expect(screen.getByRole('button', { name: 'Курсив' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Подчёркнутый' })).toHaveAttribute('aria-pressed', 'mixed');
    expect(screen.getByRole('button', { name: 'Зачёркнутый' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Код' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('clicking a legacy button forwards the mark', async () => {
    const user = userEvent.setup();
    const callbacks = renderToolbar();
    await user.click(screen.getByRole('button', { name: 'Код' }));
    expect(callbacks.onToggleLegacyMark).toHaveBeenCalledWith('inlineCode');
  });
});

describe('TextColorPicker — states and input', () => {
  it('shows the applied color via data-state', () => {
    render(<TextColorPicker color="#FF0000" onChange={vi.fn()} onClear={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Цвет текста' })).toHaveAttribute('data-state', '#FF0000');
  });

  it('shows the mixed state via data-state', () => {
    render(<TextColorPicker color="mixed" onChange={vi.fn()} onClear={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Цвет текста' })).toHaveAttribute('data-state', 'mixed');
  });

  it('shows the no-color state via data-state', () => {
    render(<TextColorPicker color={undefined} onChange={vi.fn()} onClear={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Цвет текста' })).toHaveAttribute('data-state', 'none');
  });

  it('opens the picker and offers all preset swatches', async () => {
    const user = userEvent.setup();
    render(<TextColorPicker color={undefined} onChange={vi.fn()} onClear={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Цвет текста' }));
    for (const hex of TEXT_COLOR_PRESETS) {
      expect(screen.getByRole('button', { name: `Цвет ${hex}` })).toBeInTheDocument();
    }
  });

  it('applies a canonical color from a swatch', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<TextColorPicker color={undefined} onChange={onChange} onClear={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Цвет текста' }));
    await user.click(screen.getByRole('button', { name: 'Цвет #00AEEF' }));
    expect(onChange).toHaveBeenCalledWith('#00AEEF');
  });

  it('accepts a valid lowercase custom HEX and rejects invalid drafts', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<TextColorPicker color={undefined} onChange={onChange} onClear={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Цвет текста' }));

    const input = screen.getByLabelText('Hex-код цвета');
    const apply = screen.getByRole('button', { name: 'Применить' });
    expect(apply).toBeDisabled();

    await user.type(input, '#fff');
    expect(apply).toBeDisabled();

    await user.clear(input);
    await user.type(input, 'red');
    expect(apply).toBeDisabled();

    await user.clear(input);
    await user.type(input, 'ff5733');
    expect(apply).toBeDisabled();

    await user.clear(input);
    await user.type(input, '#ff5733');
    expect(apply).toBeEnabled();
    await user.click(apply);
    expect(onChange).toHaveBeenCalledWith('#ff5733');
  });

  it('never auto-expands 3-digit hex (#fff stays invalid)', () => {
    expect(HEX_COLOR_PATTERN.test('#fff')).toBe(false);
    expect(HEX_COLOR_PATTERN.test('red')).toBe(false);
    expect(HEX_COLOR_PATTERN.test('#12345')).toBe(false);
    expect(HEX_COLOR_PATTERN.test('#00aeeF')).toBe(true);
  });

  it('clears the color via «Без цвета»', async () => {
    const user = userEvent.setup();
    const onClear = vi.fn();
    render(<TextColorPicker color="#FF0000" onChange={vi.fn()} onClear={onClear} />);
    await user.click(screen.getByRole('button', { name: 'Цвет текста' }));
    await user.click(screen.getByRole('button', { name: 'Без цвета' }));
    expect(onClear).toHaveBeenCalledOnce();
  });
});

describe('FontSizePicker — states and input', () => {
  it('shows the current size on the button', () => {
    render(<FontSizePicker size={24} onChange={vi.fn()} onClear={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'Размер шрифта' });
    expect(button).toHaveTextContent('24');
    expect(button).toHaveAttribute('data-state', '24');
  });

  it('shows the mixed dash on the button', () => {
    render(<FontSizePicker size="mixed" onChange={vi.fn()} onClear={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'Размер шрифта' });
    expect(button).toHaveTextContent('—');
    expect(button).toHaveAttribute('data-state', 'mixed');
  });

  it('shows the placeholder label when no size is applied', () => {
    render(<FontSizePicker size={undefined} onChange={vi.fn()} onClear={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'Размер шрифта' });
    expect(button).toHaveTextContent('Авто');
    expect(button).toHaveAttribute('data-state', 'none');
  });

  it('opens the picker and offers every preset within 8..96', async () => {
    const user = userEvent.setup();
    render(<FontSizePicker size={undefined} onChange={vi.fn()} onClear={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Размер шрифта' }));
    for (const value of FONT_SIZE_PRESETS) {
      expect(screen.getByRole('button', { name: `Размер ${value}` })).toBeInTheDocument();
    }
    for (const value of FONT_SIZE_PRESETS) {
      expect(value).toBeGreaterThanOrEqual(FONT_SIZE_MIN);
      expect(value).toBeLessThanOrEqual(FONT_SIZE_MAX);
    }
  });

  it('applies a preset size', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<FontSizePicker size={undefined} onChange={onChange} onClear={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Размер шрифта' }));
    await user.click(screen.getByRole('button', { name: 'Размер 24' }));
    expect(onChange).toHaveBeenCalledWith(24);
  });

  it('accepts a valid integer and rejects 7, 97, 24.5 and "24px"', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<FontSizePicker size={undefined} onChange={onChange} onClear={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Размер шрифта' }));

    const input = screen.getByLabelText('Размер в пикселях');
    const apply = screen.getByRole('button', { name: 'Применить' });
    expect(apply).toBeDisabled();

    for (const rejected of ['7', '97', '24.5', '24px', 'abc']) {
      await user.clear(input);
      await user.type(input, rejected);
      expect(apply).toBeDisabled();
    }

    await user.clear(input);
    await user.type(input, '24');
    expect(apply).toBeEnabled();
    await user.click(apply);
    expect(onChange).toHaveBeenCalledWith(24);
  });

  it('clears the size via «Без размера»', async () => {
    const user = userEvent.setup();
    const onClear = vi.fn();
    render(<FontSizePicker size={24} onChange={vi.fn()} onClear={onClear} />);
    await user.click(screen.getByRole('button', { name: 'Размер шрифта' }));
    await user.click(screen.getByRole('button', { name: 'Без размера' }));
    expect(onClear).toHaveBeenCalledOnce();
  });
});

describe('TextFormattingToolbar — pickers and link', () => {
  it('reports picker open state changes to the parent', async () => {
    const user = userEvent.setup();
    const callbacks = renderToolbar();
    await user.click(screen.getByRole('button', { name: 'Цвет текста' }));
    expect(callbacks.onPickerOpenChange).toHaveBeenLastCalledWith(true);
    await user.click(screen.getByRole('button', { name: 'Цвет #0066FF' }));
    expect(callbacks.onPickerOpenChange).toHaveBeenLastCalledWith(false);
  });

  it('forwards color and size callbacks from the toolbar', async () => {
    const user = userEvent.setup();
    const callbacks = renderToolbar({ ...NO_MARKS, textColor: 'mixed', fontSize: 'mixed' });
    await user.click(screen.getByRole('button', { name: 'Цвет текста' }));
    await user.click(screen.getByRole('button', { name: 'Цвет #FF2D92' }));
    expect(callbacks.onSetTextColor).toHaveBeenCalledWith('#FF2D92');

    await user.click(screen.getByRole('button', { name: 'Размер шрифта' }));
    await user.click(screen.getByRole('button', { name: 'Размер 32' }));
    expect(callbacks.onSetFontSize).toHaveBeenCalledWith(32);
  });

  it('forwards the link action', async () => {
    const user = userEvent.setup();
    const callbacks = renderToolbar();
    await user.click(screen.getByRole('button', { name: 'Ссылка' }));
    expect(callbacks.onLinkClick).toHaveBeenCalledOnce();
  });
});