import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PdfToolbar } from './PdfToolbar';
import { DEFAULT_ANNOTATION_STYLES } from '../model/annotationTypes';

function baseProps(overrides = {}) {
  return {
    mode: 'FILL' as const,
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
  it('renders pencil/brush/eraser in FILL authoring mode', () => {
    render(<PdfToolbar {...baseProps()} annotationTool="SELECT" onAnnotationToolChange={vi.fn()} />);
    expect(screen.getByTestId('pdf-annotation-tools')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Карандаш' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Кисть' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ластик' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Выбор' })).toBeInTheDocument();
  });

  it('hides drawing tools outside FILL (tool isolation)', () => {
    for (const mode of ['DESIGN', 'VIEW'] as const) {
      const { unmount } = render(
        <PdfToolbar {...baseProps({ mode })} annotationTool="SELECT" onAnnotationToolChange={vi.fn()} />,
      );
      expect(screen.queryByTestId('pdf-annotation-tools')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Карандаш' })).not.toBeInTheDocument();
      unmount();
    }
  });

  it('authoring create tools (Т/Флажок) are FILL-only; DESIGN and VIEW hide them', () => {
    const onAnnotationToolChange = vi.fn();
    const { unmount } = render(
      <PdfToolbar
        {...baseProps({ mode: 'FILL' })}
        onAnnotationToolChange={onAnnotationToolChange}
      />,
    );
    const textTool = screen.getByRole('button', { name: 'Текст' });
    expect(textTool).toBeInTheDocument();
    expect(textTool).toHaveTextContent('Т');
    fireEvent.click(textTool);
    expect(onAnnotationToolChange).toHaveBeenCalledWith('TEXT_BOX');
    expect(screen.getByRole('button', { name: 'Флажок' })).toBeInTheDocument();
    unmount();

    for (const mode of ['DESIGN', 'VIEW'] as const) {
      const { unmount: unmountOther } = render(
        <PdfToolbar
          {...baseProps({ mode })}
          onAnnotationToolChange={vi.fn()}
          onFieldPlacementToggle={vi.fn()}
        />,
      );
      expect(screen.queryByTestId('pdf-text-tool-button')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Текст' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Флажок' })).not.toBeInTheDocument();
      expect(screen.queryByTestId('pdf-add-field-tool')).not.toBeInTheDocument();
      unmountOther();
    }
  });

  it('VIEW hides every authoring action (Т, Найти поля, + Поле, convert, text styles)', async () => {
    const onDetectFields = vi.fn();
    const onFieldPlacementToggle = vi.fn();
    const onMakeFieldFromText = vi.fn();
    render(
      <PdfToolbar
        {...baseProps({ mode: 'VIEW' })}
        onAnnotationToolChange={vi.fn()}
        onDetectFields={onDetectFields}
        onFieldPlacementToggle={onFieldPlacementToggle}
        canMakeFieldFromText
        onMakeFieldFromText={onMakeFieldFromText}
      />,
    );
    expect(screen.queryByTestId('pdf-text-tool-button')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Найти поля' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('pdf-add-field-tool')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Сделать полем ответа' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Дополнительные действия' }));
    expect(screen.queryByRole('menuitem', { name: 'Найти поля' })).not.toBeInTheDocument();
  });

  it('E5.2: autodetect + quick-create are prominent in FILL only; DESIGN hides them', async () => {
    const onDetectFields = vi.fn();
    const onFieldPlacementToggle = vi.fn();
    const onMakeFieldFromText = vi.fn();
    const { unmount } = render(
      <PdfToolbar
        {...baseProps({ mode: 'FILL' })}
        onAnnotationToolChange={vi.fn()}
        onDetectFields={onDetectFields}
        onFieldPlacementToggle={onFieldPlacementToggle}
        canMakeFieldFromText
        onMakeFieldFromText={onMakeFieldFromText}
      />,
    );
    const button = screen.getByRole('button', { name: 'Найти поля' });
    expect(button).toBeInTheDocument();
    expect(button).not.toBeDisabled();
    fireEvent.click(button);
    expect(onDetectFields).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Текст' })).toHaveTextContent('Т');
    expect(screen.getByTestId('pdf-add-field-tool')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Сделать полем ответа' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Дополнительные действия' }));
    expect(await screen.findByRole('menuitem', { name: 'Найти поля' })).not.toHaveAttribute('aria-disabled', 'true');
    unmount();

    render(
      <PdfToolbar
        {...baseProps({ mode: 'DESIGN' })}
        onAnnotationToolChange={vi.fn()}
        onDetectFields={vi.fn()}
        onFieldPlacementToggle={vi.fn()}
        canMakeFieldFromText
        onMakeFieldFromText={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Найти поля' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('pdf-text-tool-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('pdf-add-field-tool')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Сделать полем ответа' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Дополнительные действия' }));
    expect(screen.queryByRole('menuitem', { name: 'Найти поля' })).not.toBeInTheDocument();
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

describe('TEXT_BOX color palette — white (#FFFFFF)', () => {
  it('renders #FFFFFF swatch with label', () => {
    const onAnnotationStyleChange = vi.fn();
    render(
      <PdfToolbar
        {...baseProps()}
        annotationTool="TEXT_BOX"
        onAnnotationToolChange={vi.fn()}
        annotationStyles={DEFAULT_ANNOTATION_STYLES}
        onAnnotationStyleChange={onAnnotationStyleChange}
        textBoxColor={null}
      />,
    );
    const whiteSwatch = screen.getByRole('button', { name: 'Color White (#FFFFFF)' });
    expect(whiteSwatch).toBeInTheDocument();
    expect(whiteSwatch).toHaveStyle({ backgroundColor: '#ffffff' });
  });

  it('emits #FFFFFF on click and does not fall back to black', () => {
    const onAnnotationStyleChange = vi.fn();
    render(
      <PdfToolbar
        {...baseProps()}
        annotationTool="TEXT_BOX"
        onAnnotationToolChange={vi.fn()}
        annotationStyles={DEFAULT_ANNOTATION_STYLES}
        onAnnotationStyleChange={onAnnotationStyleChange}
        textBoxColor={null}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Color White (#FFFFFF)' }));
    expect(onAnnotationStyleChange).toHaveBeenCalledWith('TEXT_BOX', { color: '#FFFFFF' });
  });
});
