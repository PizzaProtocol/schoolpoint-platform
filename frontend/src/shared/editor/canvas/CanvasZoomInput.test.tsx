import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { CanvasZoomInput } from './CanvasZoomInput';

const rfState = vi.hoisted(() => ({
  zoom: 0.86,
  zoomTo: vi.fn(),
}));

vi.mock('@xyflow/react', () => ({
  useViewport: () => ({ x: 0, y: 0, zoom: rfState.zoom }),
  useReactFlow: () => ({ zoomTo: rfState.zoomTo }),
}));

function renderInput(props: { minZoom?: number; maxZoom?: number } = {}) {
  rfState.zoomTo.mockClear();
  return render(
    <ThemeProvider theme={createTheme()}>
      <CanvasZoomInput {...props} />
    </ThemeProvider>,
  );
}

function nativeInput(): HTMLInputElement {
  return screen.getByTestId('canvas-zoom-input').querySelector('input')!;
}

describe('CanvasZoomInput', () => {
  it('displays the actual zoom as a percent', () => {
    rfState.zoom = 0.86;
    renderInput();
    expect(nativeInput().value).toBe('86%');
  });

  it('reflects external zoom changes while not editing (wheel / fitView path)', () => {
    rfState.zoom = 0.86;
    const { rerender, unmount } = renderInput();
    rfState.zoom = 1.25;
    rerender(
      <ThemeProvider theme={createTheme()}>
        <CanvasZoomInput />
      </ThemeProvider>,
    );
    expect(nativeInput().value).toBe('125%');
    unmount();
  });

  it('opens a bare-number draft on focus and applies it on Enter', () => {
    rfState.zoom = 0.86;
    renderInput();
    const input = nativeInput();
    fireEvent.focus(input);
    expect(input.value).toBe('86');

    fireEvent.change(input, { target: { value: '125' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(rfState.zoomTo).toHaveBeenCalledTimes(1);
    expect(rfState.zoomTo).toHaveBeenCalledWith(1.25);
  });

  it('applies the draft on blur', () => {
    rfState.zoom = 0.86;
    renderInput();
    const input = nativeInput();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '100' } });
    fireEvent.blur(input);
    expect(rfState.zoomTo).toHaveBeenCalledWith(1);
  });

  it('cancels editing on Escape without applying', () => {
    rfState.zoom = 0.86;
    renderInput();
    const input = nativeInput();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '125' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(rfState.zoomTo).not.toHaveBeenCalled();
    expect(nativeInput().value).toBe('86%');
  });

  it('reverts invalid input without crashing or applying', () => {
    rfState.zoom = 0.86;
    renderInput();
    const input = nativeInput();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'abc' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(rfState.zoomTo).not.toHaveBeenCalled();
    expect(nativeInput().value).toBe('86%');
  });

  it('reverts empty input without applying', () => {
    rfState.zoom = 0.86;
    renderInput();
    const input = nativeInput();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(rfState.zoomTo).not.toHaveBeenCalled();
    expect(nativeInput().value).toBe('86%');
  });

  it('clamps above-range input to maxZoom (lesson limits)', () => {
    rfState.zoom = 0.86;
    renderInput({ minZoom: 0.2, maxZoom: 3.0 });
    const input = nativeInput();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '500' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(rfState.zoomTo).toHaveBeenCalledWith(3.0);
  });

  it('clamps below-range input to minZoom (lesson limits)', () => {
    rfState.zoom = 0.86;
    renderInput({ minZoom: 0.2, maxZoom: 3.0 });
    const input = nativeInput();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '5' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(rfState.zoomTo).toHaveBeenCalledWith(0.2);
  });

  it('uses RF-default limits when no props are given (task editor)', () => {
    rfState.zoom = 1;
    renderInput();
    const input = nativeInput();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '500' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(rfState.zoomTo).toHaveBeenCalledWith(2.0);
  });
});
