import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { TextBoxStyleControls } from './TextBoxStyleControls';
import { TEXT_BOX_FONT_SIZE_OPTIONS } from '../model/textBoxLogic';
import { ANNOTATION_COLORS } from '../model/annotationTypes';

/**
 * The shared IMAGE-surface TEXT_BOX controls mirror the PDF toolbar block:
 * same SSOT options/palette, selected-wins display, dual-write callbacks.
 */
describe('TextBoxStyleControls (IMAGE TEXT_BOX font/color, PDF parity)', () => {
  it('lists every PDF font-size preset as "N pt" and every palette swatch', () => {
    render(
      <TextBoxStyleControls effectiveColor="#000000" effectiveFontSize={16} onColorChange={() => {}} onFontSizeChange={() => {}} />,
    );
    const select = screen.getByTestId('image-text-size-input').querySelector('select')!;
    const values = [...select.querySelectorAll('option')].map((o) => o.value);
    for (const size of TEXT_BOX_FONT_SIZE_OPTIONS) {
      expect(values).toContain(String(size));
      expect(select.textContent).toContain(`${size} pt`);
    }
    const colors = screen.getByTestId('image-text-colors');
    for (const c of ANNOTATION_COLORS) {
      expect(within(colors).getByRole('button', { name: `Color ${c.label}` })).toBeInTheDocument();
    }
  });

  it('marks the effective color pressed and the effective size selected', () => {
    render(
      <TextBoxStyleControls effectiveColor="#ef4444" effectiveFontSize={24} onColorChange={() => {}} onFontSizeChange={() => {}} />,
    );
    expect(screen.getByRole('button', { name: 'Color Red' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Color Black' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('image-text-size-input').querySelector('select')).toHaveValue('24');
  });

  it('keeps a non-preset effective size visible instead of resetting', () => {
    render(
      <TextBoxStyleControls effectiveColor="#000000" effectiveFontSize={15} onColorChange={() => {}} onFontSizeChange={() => {}} />,
    );
    const select = screen.getByTestId('image-text-size-input').querySelector('select')!;
    expect(select).toHaveValue('15');
    expect(select.textContent).toContain('15 pt');
  });

  it('dual-writes through callbacks with canonical values', () => {
    const onColorChange = vi.fn();
    const onFontSizeChange = vi.fn();
    render(
      <TextBoxStyleControls effectiveColor="#000000" effectiveFontSize={16} onColorChange={onColorChange} onFontSizeChange={onFontSizeChange} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Color Red' }));
    expect(onColorChange).toHaveBeenCalledWith('#ef4444');
    fireEvent.change(screen.getByTestId('image-text-size-input').querySelector('select')!, { target: { value: '24' } });
    expect(onFontSizeChange).toHaveBeenCalledWith(24);
  });

  it('ignores no-op reselection of the current size', () => {
    const onFontSizeChange = vi.fn();
    render(
      <TextBoxStyleControls effectiveColor="#000000" effectiveFontSize={16} onColorChange={() => {}} onFontSizeChange={onFontSizeChange} />,
    );
    fireEvent.change(screen.getByTestId('image-text-size-input').querySelector('select')!, { target: { value: '16' } });
    expect(onFontSizeChange).not.toHaveBeenCalled();
  });
});
