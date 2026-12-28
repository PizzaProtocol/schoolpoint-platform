import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import type { PageViewport } from 'pdfjs-dist';
import { PdfSuggestionOverlay, PdfSuggestionActionsBar } from './PdfSuggestionOverlay';
import type { PdfExerciseField, PdfSuggestedLine } from '../model/types';

const viewport = {
  width: 600,
  height: 800,
  scale: 1,
  convertToViewportPoint: (x: number, y: number) => [x, y] as [number, number],
  convertToPdfPoint: (x: number, y: number) => [x, y] as [number, number],
} as unknown as PageViewport;

function suggestion(id: string, candidateType: string, x: number): PdfExerciseField {
  return {
    id,
    name: id,
    type: 'TEXT',
    pageIndex: 0,
    rect: { x, y: 680, width: 100, height: 20 },
    value: '',
    required: false,
    readOnly: false,
    detectionCandidateType: candidateType,
    detectionSource: candidateType,
  };
}

const line: PdfSuggestedLine = {
  id: 'line-1',
  page: 0,
  x0: 70,
  x1: 320,
  y: 700,
  thickness: 0.8,
  source: 'VECTOR',
  classifiedAsField: false,
};

describe('PdfSuggestionOverlay (E5.1 ghost layer)', () => {
  it('renders candidate type badges and accept/reject controls', () => {
    const onAccept = vi.fn();
    const onReject = vi.fn();
    render(
      <PdfSuggestionOverlay
        pageIndex={0}
        viewport={viewport}
        fields={[
          suggestion('f-table', 'TABLE_CELL', 40),
          suggestion('f-bracket', 'BRACKET_BLANK', 160),
          suggestion('f-insert', 'INSERTION_POINT', 280),
          suggestion('f-check', 'CHECKBOX', 400),
          suggestion('f-line', 'LONG_LINE', 500),
        ]}
        lines={[]}
        onAcceptField={onAccept}
        onRejectField={onReject}
        onAcceptLine={vi.fn()}
      />,
    );

    expect(screen.getByTestId('pdf-suggestion-overlay')).toBeInTheDocument();
    expect(screen.getByText('Ячейка таблицы')).toBeInTheDocument();
    expect(screen.getByText('Скобки')).toBeInTheDocument();
    expect(screen.getByText('Точка вставки')).toBeInTheDocument();
    expect(screen.getByText('Чекбокс')).toBeInTheDocument();
    expect(screen.getAllByText('Линия').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId('pdf-suggestion-f-table')).toHaveAttribute('data-candidate-type', 'TABLE_CELL');

    fireEvent.click(screen.getByTestId('pdf-suggestion-accept-f-table'));
    expect(onAccept).toHaveBeenCalledWith('f-table');
    fireEvent.click(screen.getByTestId('pdf-suggestion-reject-f-bracket'));
    expect(onReject).toHaveBeenCalledWith('f-bracket');
  });

  it('renders missed raw-line suggestion with one-click create button', () => {
    const onAcceptLine = vi.fn();
    render(
      <PdfSuggestionOverlay
        pageIndex={0}
        viewport={viewport}
        fields={[]}
        lines={[line]}
        onAcceptField={vi.fn()}
        onRejectField={vi.fn()}
        onAcceptLine={onAcceptLine}
      />,
    );
    const btn = screen.getByRole('button', { name: 'Создать поле на линии' });
    fireEvent.click(btn);
    expect(onAcceptLine).toHaveBeenCalledWith('line-1');
  });

  it('renders nothing for a page without suggestions', () => {
    const { container } = render(
      <PdfSuggestionOverlay
        pageIndex={1}
        viewport={viewport}
        fields={[suggestion('f-page0', 'TABLE_CELL', 40)]}
        lines={[line]}
        onAcceptField={vi.fn()}
        onRejectField={vi.fn()}
        onAcceptLine={vi.fn()}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('FILL mode: clicking suggestion body accepts the field; buttons stay available', () => {
    const onAccept = vi.fn();
    const onAcceptLine = vi.fn();
    render(
      <PdfSuggestionOverlay
        pageIndex={0}
        viewport={viewport}
        fields={[suggestion('f-fill', 'LONG_LINE', 80)]}
        lines={[]}
        onAcceptField={onAccept}
        onRejectField={vi.fn()}
        onAcceptLine={onAcceptLine}
        onFieldBodyClick={onAccept}
      />,
    );
    fireEvent.click(screen.getByTestId('pdf-suggestion-f-fill'));
    expect(onAccept).toHaveBeenCalledTimes(1);
    expect(onAccept).toHaveBeenCalledWith('f-fill');
    expect(screen.getByTestId('pdf-suggestion-accept-f-fill')).toBeInTheDocument();
  });

  it('collapses badges/actions with many suggestions and reveals them on hover or selection', () => {
    const manyFields = Array.from({ length: 12 }, (_, i) => suggestion(`f-${i}`, 'TABLE_CELL', 20 + i * 30));
    const manyLines: PdfSuggestedLine[] = Array.from({ length: 8 }, (_, i) => ({
      ...line,
      id: `line-${i}`,
      y: 500 + i * 20,
    }));
    const onAccept = vi.fn();
    const onAcceptLine = vi.fn();
    render(
      <PdfSuggestionOverlay
        pageIndex={0}
        viewport={viewport}
        fields={manyFields}
        lines={manyLines}
        onAcceptField={onAccept}
        onRejectField={vi.fn()}
        onAcceptLine={onAcceptLine}
      />,
    );

    // Calm state: only translucent contours, no badge/action clutter.
    expect(screen.getByTestId('pdf-suggestion-overlay')).toHaveAttribute('data-compact', 'true');
    expect(screen.queryByTestId('pdf-suggestion-badge-f-0')).not.toBeInTheDocument();
    expect(screen.queryByTestId('pdf-suggestion-accept-f-0')).not.toBeInTheDocument();
    expect(screen.queryByTestId('pdf-suggestion-line-create-line-0')).not.toBeInTheDocument();

    const first = screen.getByTestId('pdf-suggestion-f-0');
    fireEvent.mouseEnter(first);
    expect(screen.getByTestId('pdf-suggestion-badge-f-0')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('pdf-suggestion-accept-f-0'));
    expect(onAccept).toHaveBeenCalledWith('f-0');
    fireEvent.mouseLeave(first);
    expect(screen.queryByTestId('pdf-suggestion-badge-f-0')).not.toBeInTheDocument();

    // Clicking selects the suggestion; details stay visible after mouse leave.
    fireEvent.click(first);
    expect(screen.getByTestId('pdf-suggestion-badge-f-0')).toBeInTheDocument();
    fireEvent.mouseEnter(screen.getByTestId('pdf-suggestion-f-1'));
    fireEvent.mouseLeave(screen.getByTestId('pdf-suggestion-f-1'));
    expect(screen.getByTestId('pdf-suggestion-badge-f-0')).toBeInTheDocument();

    const firstLine = screen.getByTestId('pdf-suggestion-line-line-0');
    fireEvent.mouseEnter(firstLine);
    expect(screen.getByTestId('pdf-suggestion-line-badge-line-0')).toHaveTextContent('Линия');
    fireEvent.click(screen.getByTestId('pdf-suggestion-line-create-line-0'));
    expect(onAcceptLine).toHaveBeenCalledWith('line-0');
  });
});

describe('PdfSuggestionActionsBar (per-page breakdown)', () => {
  it('shows current page counts and separates page/all actions', () => {
    const onAddAll = vi.fn();
    const onAddPage = vi.fn();
    render(
      <PdfSuggestionActionsBar
        fieldCount={8}
        lineCount={2}
        currentPageIndex={1}
        pageFieldCount={3}
        pageLineCount={1}
        onAddAll={onAddAll}
        onAddPage={onAddPage}
        onClear={vi.fn()}
      />,
    );

    expect(screen.getByTestId('pdf-suggestion-actions')).toHaveTextContent(
      'На стр. 2: 3 новых · всего: 8 · пропущенных линий: 2',
    );
    const addPage = screen.getByTestId('pdf-suggestion-add-page');
    const addAll = screen.getByTestId('pdf-suggestion-add-all');
    expect(addPage).toHaveTextContent('Добавить на стр. 2');
    expect(addAll).toHaveTextContent('Добавить все новые (8)');
    fireEvent.click(addPage);
    expect(onAddPage).toHaveBeenCalledTimes(1);
    expect(onAddAll).not.toHaveBeenCalled();
    fireEvent.click(addAll);
    expect(onAddAll).toHaveBeenCalledTimes(1);
  });
});
