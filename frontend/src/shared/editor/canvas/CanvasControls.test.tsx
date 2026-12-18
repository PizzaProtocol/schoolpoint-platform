import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { CanvasControls } from './CanvasControls';

function renderControls(zoomIndicator = '100%') {
  const onZoomIn = vi.fn();
  const onZoomOut = vi.fn();
  const onFitView = vi.fn();
  render(
    <ThemeProvider theme={createTheme()}>
      <CanvasControls
        onZoomIn={onZoomIn}
        onZoomOut={onZoomOut}
        onFitView={onFitView}
        zoomIndicator={<span data-testid="zoom-slot">{zoomIndicator}</span>}
      />
    </ThemeProvider>,
  );
  return { onZoomIn, onZoomOut, onFitView };
}

describe('CanvasControls zoom indicator slot', () => {
  it('renders the live zoom indicator between zoom-in and zoom-out', () => {
    renderControls('125%');
    expect(screen.getByTestId('zoom-slot')).toHaveTextContent('125%');
    // Order: zoom-in button comes before the indicator, zoom-out after it.
    const buttons = screen.getAllByRole('button');
    const labels = buttons.map((b) => b.getAttribute('aria-label'));
    const zoomInIndex = labels.indexOf('Приблизить');
    const zoomOutIndex = labels.indexOf('Отдалить');
    expect(zoomInIndex).toBeGreaterThanOrEqual(0);
    expect(zoomOutIndex).toBeGreaterThan(zoomInIndex);
  });

  it('keeps zoom buttons working when the indicator is present', () => {
    const { onZoomIn, onZoomOut, onFitView } = renderControls();
    fireEvent.click(screen.getByRole('button', { name: 'Приблизить' }));
    fireEvent.click(screen.getByRole('button', { name: 'Отдалить' }));
    fireEvent.click(screen.getByRole('button', { name: 'Показать всё' }));
    expect(onZoomIn).toHaveBeenCalledTimes(1);
    expect(onZoomOut).toHaveBeenCalledTimes(1);
    expect(onFitView).toHaveBeenCalledTimes(1);
  });

  it('renders without an indicator when the slot is omitted', () => {
    const onZoomIn = vi.fn();
    render(
      <ThemeProvider theme={createTheme()}>
        <CanvasControls onZoomIn={onZoomIn} onZoomOut={vi.fn()} onFitView={vi.fn()} />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId('zoom-slot')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Приблизить' })).toBeInTheDocument();
  });

  it('anchors itself to the canvas container left/bottom edge', () => {
    const { container } = render(
      <ThemeProvider theme={createTheme()}>
        <CanvasControls onZoomIn={vi.fn()} onZoomOut={vi.fn()} onFitView={vi.fn()} />
      </ThemeProvider>,
    );
    const root = container.firstElementChild as HTMLElement;
    // Absolute inside the canvas wrapper (its positioned ancestor), NOT the
    // window: no palette/sibling column can push the strip away from the
    // canvas left edge.
    expect(root).toHaveStyle({
      position: 'absolute',
      left: '24px',
      bottom: '24px',
    });
  });
});
