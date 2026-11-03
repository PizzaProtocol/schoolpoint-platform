import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CanvasZoomInput } from './CanvasZoomInput';
const { setViewport } = vi.hoisted(() => ({
  setViewport: vi.fn(),
}));

vi.mock('@xyflow/react', () => ({
  useViewport: () => ({ x: 0, y: 0, zoom: 1 }),
  useReactFlow: () => ({ setViewport }),
}));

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

describe('CanvasZoomInput custom minZoom/maxZoom', () => {
  beforeEach(() => {
    setViewport.mockClear();
  });

  it('uses minZoom for lower bound (minZoom=0.5)', () => {
        render(<CanvasZoomInput minZoom={0.5} maxZoom={2} />);
    fireEvent.click(screen.getByTestId('canvas-zoom-label'));
    const input = screen.getByRole('textbox', { name: /задать масштаб/i });
    fireEvent.change(input, { target: { value: '49' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(setViewport).not.toHaveBeenCalled();
  });

  it('accepts valid value within custom minZoom/maxZoom', () => {
        render(<CanvasZoomInput minZoom={0.5} maxZoom={1.5} />);
    fireEvent.click(screen.getByTestId('canvas-zoom-label'));
    const input = screen.getByRole('textbox', { name: /задать масштаб/i });
    fireEvent.change(input, { target: { value: '75' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(setViewport).toHaveBeenCalledWith({ x: 0, y: 0, zoom: 0.75 }, { duration: 200 });
  });

  it('respects custom maxZoom (maxZoom=1.0)', () => {
        render(<CanvasZoomInput minZoom={0.1} maxZoom={1.0} />);
    fireEvent.click(screen.getByTestId('canvas-zoom-label'));
    const input = screen.getByRole('textbox', { name: /задать масштаб/i });
    fireEvent.change(input, { target: { value: '101' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(setViewport).not.toHaveBeenCalled();
  });
});