import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PdfToolbar } from './PdfToolbar';
import { DEFAULT_ANNOTATION_STYLES } from '../model/annotationTypes';

function baseProps(overrides = {}) {
  return {
    mode: 'DESIGN' as const,
    onModeChange: vi.fn(),
    canUndo: false,
    canRedo: false,
    onUndo: vi.fn(),
    onRedo: vi.fn(),
    onSaveFillable: vi.fn(),
    onSaveFlatten: vi.fn(),
    pageCount: 2,
    currentPage: 0,
    onPageChange: vi.fn(),
    fieldsCount: 0,
    sourcePageIndices: null,
    ...overrides,
  };
}

describe('PdfToolbar drawing tools', () => {
  it('renders pencil/brush/eraser in DESIGN mode', () => {
    render(<PdfToolbar {...baseProps()} annotationTool="SELECT" onAnnotationToolChange={vi.fn()} />);
    expect(screen.getByTestId('pdf-annotation-tools')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Карандаш' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Кисть' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ластик' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Выбор' })).toBeInTheDocument();
  });

  it('hides drawing tools outside DESIGN (tool isolation)', () => {
    render(<PdfToolbar {...baseProps({ mode: 'FILL' })} annotationTool="SELECT" onAnnotationToolChange={vi.fn()} />);
    expect(screen.queryByTestId('pdf-annotation-tools')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Карандаш' })).not.toBeInTheDocument();
  });

  it('strict separation: DESIGN shows field creation (Текст), FILL hides it', () => {
    const { unmount } = render(<PdfToolbar {...baseProps({ mode: 'DESIGN' })} />);
    expect(screen.getByRole('button', { name: 'Текст' })).toBeInTheDocument();
    unmount();
    render(<PdfToolbar {...baseProps({ mode: 'FILL' })} />);
    expect(screen.queryByRole('button', { name: 'Текст' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Флажок' })).not.toBeInTheDocument();
  });

  it('autodetect (Найти поля) is disabled outside DESIGN', async () => {
    const { unmount } = render(<PdfToolbar {...baseProps({ mode: 'FILL' })} onDetectFields={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Дополнительные действия' }));
    expect(await screen.findByRole('menuitem', { name: 'Найти поля' })).toHaveAttribute('aria-disabled', 'true');
    unmount();
    render(<PdfToolbar {...baseProps({ mode: 'DESIGN' })} onDetectFields={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Дополнительные действия' }));
    expect(await screen.findByRole('menuitem', { name: 'Найти поля' })).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('hides drawing tools when no handler is provided', () => {
    render(<PdfToolbar {...baseProps()} />);
    expect(screen.queryByTestId('pdf-annotation-tools')).not.toBeInTheDocument();
  });

  it('emits tool change and marks the active tool', () => {
    const onAnnotationToolChange = vi.fn();
    render(<PdfToolbar {...baseProps()} annotationTool="PENCIL" onAnnotationToolChange={onAnnotationToolChange} />);
    expect(screen.getByRole('button', { name: 'Карандаш' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Кисть' })).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Ластик' }));
    expect(onAnnotationToolChange).toHaveBeenCalledWith('ERASER');
  });

  it('renders color palette + S/M/L sizes for PENCIL and emits style changes', () => {
    const onAnnotationStyleChange = vi.fn();
    render(
      <PdfToolbar
        {...baseProps()}
        annotationTool="PENCIL"
        onAnnotationToolChange={vi.fn()}
        annotationStyles={DEFAULT_ANNOTATION_STYLES}
        onAnnotationStyleChange={onAnnotationStyleChange}
      />,
    );
    expect(screen.getByTestId('pdf-stroke-colors')).toBeInTheDocument();
    expect(screen.getByTestId('pdf-stroke-sizes')).toBeInTheDocument();
    // Default PENCIL color is black → selected
    expect(screen.getByRole('button', { name: 'Color Black' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Color Red' }));
    expect(onAnnotationStyleChange).toHaveBeenCalledWith('PENCIL', { color: '#ef4444' });
    fireEvent.click(screen.getByRole('button', { name: 'Размер L' }));
    expect(onAnnotationStyleChange).toHaveBeenCalledWith('PENCIL', { width: 5 });
  });

  it('uses BRUSH width presets for the size switch', () => {
    const onAnnotationStyleChange = vi.fn();
    render(
      <PdfToolbar
        {...baseProps()}
        annotationTool="BRUSH"
        onAnnotationToolChange={vi.fn()}
        annotationStyles={DEFAULT_ANNOTATION_STYLES}
        onAnnotationStyleChange={onAnnotationStyleChange}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Размер L' }));
    expect(onAnnotationStyleChange).toHaveBeenCalledWith('BRUSH', { width: 10 });
  });

  it('hides stroke styles without styles/handler and shows eraser sizes for ERASER', () => {
    const { rerender } = render(
      <PdfToolbar {...baseProps()} annotationTool="PENCIL" onAnnotationToolChange={vi.fn()} />,
    );
    expect(screen.queryByTestId('pdf-stroke-colors')).not.toBeInTheDocument();
    expect(screen.queryByTestId('pdf-stroke-sizes')).not.toBeInTheDocument();

    const onEraserSizeChange = vi.fn();
    rerender(
      <PdfToolbar
        {...baseProps()}
        annotationTool="ERASER"
        onAnnotationToolChange={vi.fn()}
        eraserRadiusPx={12}
        onEraserSizeChange={onEraserSizeChange}
      />,
    );
    expect(screen.getByTestId('pdf-eraser-sizes')).toBeInTheDocument();
    expect(screen.queryByTestId('pdf-stroke-colors')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Размер ластика L' }));
    expect(onEraserSizeChange).toHaveBeenCalledWith(20);
  });
});
