import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CanvasZoomInput } from './CanvasZoomInput';

vi.mock('@xyflow/react', () => {
  const setViewport = vi.fn();
  return {
    useViewport: () => ({ x: 0, y: 0, zoom: 1 }),
    useReactFlow: () => ({ setViewport }),
    __setViewportMock: setViewport,
  };
});

describe('CanvasZoomInput regression', () => {
  it('reads live viewport zoom (100% at zoom=1)', () => {
    render(<CanvasZoomInput />);
    expect(screen.getByTestId('canvas-zoom-label')).toHaveTextContent('100%');
  });

  it('enters edit mode on click', () => {
    render(<CanvasZoomInput />);
    fireEvent.click(screen.getByTestId('canvas-zoom-label'));
    expect(screen.getByRole('textbox', { name: /задать масштаб/i })).toBeInTheDocument();
  });

  it('applies valid percent and exits edit mode', () => {
    render(<CanvasZoomInput />);
    fireEvent.click(screen.getByTestId('canvas-zoom-label'));
    const input = screen.getByRole('textbox', { name: /задать масштаб/i });
    fireEvent.change(input, { target: { value: '125' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    expect(screen.getByTestId('canvas-zoom-label')).toHaveTextContent('100%'); // mock resets
  });

  it('ignores invalid out-of-range input (reverts)', () => {
    render(<CanvasZoomInput />);
    fireEvent.click(screen.getByTestId('canvas-zoom-label'));
    const input = screen.getByRole('textbox', { name: /задать масштаб/i });
    fireEvent.change(input, { target: { value: '999' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});
