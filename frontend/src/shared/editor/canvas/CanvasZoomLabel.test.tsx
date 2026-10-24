import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { CanvasZoomLabel } from './CanvasZoomLabel';

const viewportState = vi.hoisted(() => ({ zoom: 1 }));

vi.mock('@xyflow/react', () => ({
  useViewport: () => ({ x: 0, y: 0, zoom: viewportState.zoom }),
}));

function renderLabel() {
  return render(
    <ThemeProvider theme={createTheme()}>
      <CanvasZoomLabel />
    </ThemeProvider>,
  );
}

describe('CanvasZoomLabel', () => {
  it('renders 100% for the identity zoom', () => {
    viewportState.zoom = 1;
    renderLabel();
    expect(screen.getByTestId('canvas-zoom-label')).toHaveTextContent('100%');
  });

  it.each([
    [0.5, '50%'],
    [1.5, '150%'],
    [0.2, '20%'],
    [3.0, '300%'],
  ])('renders %s zoom as %s', (zoom, expected) => {
    viewportState.zoom = zoom;
    const { unmount } = renderLabel();
    expect(screen.getByTestId('canvas-zoom-label')).toHaveTextContent(expected);
    unmount();
  });

  it('rounds fractional zoom to an integer percent', () => {
    viewportState.zoom = 1.234;
    const { unmount } = renderLabel();
    expect(screen.getByTestId('canvas-zoom-label')).toHaveTextContent('123%');
    unmount();

    viewportState.zoom = 1.236;
    renderLabel();
    expect(screen.getByTestId('canvas-zoom-label')).toHaveTextContent('124%');
  });

  it('reflects zoom changes on re-render (fitView / wheel / restore path)', () => {
    viewportState.zoom = 1;
    const { rerender, unmount } = render(
      <ThemeProvider theme={createTheme()}>
        <CanvasZoomLabel />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('canvas-zoom-label')).toHaveTextContent('100%');

    viewportState.zoom = 0.75;
    rerender(
      <ThemeProvider theme={createTheme()}>
        <CanvasZoomLabel />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('canvas-zoom-label')).toHaveTextContent('75%');
    unmount();
  });

  it('exposes an accessible zoom label', () => {
    viewportState.zoom = 2;
    renderLabel();
    expect(screen.getByLabelText('Масштаб 200%')).toBeInTheDocument();
  });
});
