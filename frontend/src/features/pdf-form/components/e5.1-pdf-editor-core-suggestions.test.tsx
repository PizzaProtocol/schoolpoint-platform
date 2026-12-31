import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { PdfEditorCore } from './PdfEditorCore';
import { detectFieldsWithMetaFromPdfBytes } from '../api/detectorClient';
import type { PdfExerciseField } from '../model/types';
import { makeTestField } from '../model/testUtils';

const captured = vi.hoisted(() => ({
  viewer: null as Record<string, unknown> | null,
}));

vi.mock('./PdfViewer', () => ({
  PdfViewer: (props: Record<string, unknown>) => {
    captured.viewer = props;
    const suggestedFields = (props.suggestedFields as PdfExerciseField[] | undefined) ?? [];
    const suggestedLines = (props.suggestedLines as Array<{ id: string; x0: number; x1: number; y: number }> | undefined) ?? [];
    const onAcceptField = props.onSuggestionFieldAccept as ((id: string) => void) | undefined;
    const onRejectField = props.onSuggestionFieldReject as ((id: string) => void) | undefined;
    const onAcceptLine = props.onSuggestionLineAccept as ((id: string) => void) | undefined;
    return (
      <div data-testid="pdf-viewer-mock">
        {suggestedFields.map((f) => (
          <div key={f.id} data-testid={`viewer-suggestion-${f.id}`}>
            <button type="button" onClick={() => onAcceptField?.(f.id)}>accept-{f.id}</button>
            <button type="button" onClick={() => onRejectField?.(f.id)}>reject-{f.id}</button>
          </div>
        ))}
        {suggestedLines.map((line) => (
          <button key={line.id} type="button" onClick={() => onAcceptLine?.(line.id)}>
            create-line-{line.id}
          </button>
        ))}
      </div>
    );
  },
}));

vi.mock('../api/detectorClient', () => ({
  detectFieldsWithMetaFromPdfBytes: vi.fn(),
}));

const mockDetect = vi.mocked(detectFieldsWithMetaFromPdfBytes);
const pdfStub = {
  numPages: 1,
  getData: vi.fn().mockResolvedValue(new Uint8Array([1, 2, 3])),
} as unknown as PDFDocumentProxy;

const manualField = makeTestField({
  id: 'manual-1',
  rect: { x: 100, y: 700, width: 100, height: 20 },
});

function renderCore(props: Record<string, unknown> = {}) {
  return render(
    <PdfEditorCore
      pdf={pdfStub}
      initialFields={[manualField]}
      numPages={1}
      initialMode="FILL"
      enableExerciseActions
      {...props}
    />,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  captured.viewer = null;
  pdfStub.getData.mockResolvedValue(new Uint8Array([1, 2, 3]));
});

describe('E5.1 PdfEditorCore — suggestions, single accept/reject, merge & raw line', () => {
  it('filters high-IoU suggestion over existing field, and accepts one suggestion without touching manual', async () => {
    mockDetect.mockResolvedValue({
      fields: [
        makeTestField({ id: 'overlap', rect: { x: 100, y: 700, width: 100, height: 20 } }),
        makeTestField({
          id: 'new-cell',
          rect: { x: 200, y: 667, width: 122, height: 34 },
          detectionCandidateType: 'TABLE_CELL',
          detectionSource: 'TABLE_CELL',
        }),
      ],
      lines: [],
      diagnostics: { total_candidates: 2, processing_time_ms: 1 },
    });
    const onFieldsChange = vi.fn();
    renderCore({ onFieldsChange });

    fireEvent.click(screen.getByRole('button', { name: 'Найти поля' }));
    await waitFor(() => expect(mockDetect).toHaveBeenCalled());

    // Overlap filtered out; only new-cell remains as suggestion.
    expect(await screen.findByTestId('viewer-suggestion-new-cell')).toBeInTheDocument();
    expect(screen.queryByTestId('viewer-suggestion-overlap')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Добавить все новые (1)' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'accept-new-cell' }));
    await waitFor(() => {
      const last = onFieldsChange.mock.calls.at(-1)?.[0] as PdfExerciseField[];
      expect(last.map((f) => f.id)).toEqual(['manual-1', 'new-cell']);
    });
    expect(screen.queryByTestId('viewer-suggestion-new-cell')).not.toBeInTheDocument();
  });

  it('reject removes suggestion without adding a field', async () => {
    mockDetect.mockResolvedValue({
      fields: [makeTestField({ id: 'rejected', rect: { x: 200, y: 667, width: 122, height: 34 } })],
      lines: [],
      diagnostics: { total_candidates: 1, processing_time_ms: 1 },
    });
    const onFieldsChange = vi.fn();
    renderCore({ onFieldsChange });

    fireEvent.click(screen.getByRole('button', { name: 'Найти поля' }));
    await screen.findByTestId('viewer-suggestion-rejected');
    fireEvent.click(screen.getByRole('button', { name: 'reject-rejected' }));
    await waitFor(() => {
      expect(screen.queryByTestId('viewer-suggestion-rejected')).not.toBeInTheDocument();
    });
    expect(onFieldsChange.mock.calls.at(-1)?.[0]).toEqual([manualField]);
  });

  it('«Добавить все новые» applies batch and Undo reverts it as one step', async () => {
    mockDetect.mockResolvedValue({
      fields: [
        makeTestField({ id: 'det-a', rect: { x: 200, y: 667, width: 122, height: 34 } }),
        makeTestField({ id: 'det-b', rect: { x: 334, y: 667, width: 122, height: 34 } }),
      ],
      lines: [],
      diagnostics: { total_candidates: 2, processing_time_ms: 1 },
    });
    const onFieldsChange = vi.fn();
    renderCore({ onFieldsChange });

    fireEvent.click(screen.getByRole('button', { name: 'Найти поля' }));
    await screen.findByTestId('viewer-suggestion-det-a');
    fireEvent.click(screen.getByRole('button', { name: 'Добавить все новые (2)' }));
    await waitFor(() => {
      const last = onFieldsChange.mock.calls.at(-1)?.[0] as PdfExerciseField[];
      expect(last.map((f) => f.id)).toEqual(['manual-1', 'det-a', 'det-b']);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Отменить' }));
    await waitFor(() => {
      expect(onFieldsChange.mock.calls.at(-1)?.[0]).toEqual([manualField]);
    });
  });

  it('raw line classifiedAsField=false creates TEXT field in one click with snapped baseline rect', async () => {
    mockDetect.mockResolvedValue({
      fields: [],
      lines: [
        { page: 0, x0: 70, x1: 320, y: 600, thickness: 0.8, source: 'VECTOR', classifiedAsField: false },
        { page: 0, x0: 90, x1: 190, y: 540, thickness: 0.8, source: 'VECTOR', classifiedAsField: true },
      ],
      diagnostics: { total_candidates: 1, processing_time_ms: 1 },
    });
    const onFieldsChange = vi.fn();
    renderCore({ onFieldsChange });

    fireEvent.click(screen.getByRole('button', { name: 'Найти поля' }));
    const createBtn = await screen.findByRole('button', { name: /create-line-/ });
    expect(screen.getAllByRole('button', { name: /create-line-/ })).toHaveLength(1);
    fireEvent.click(createBtn);

    await waitFor(() => {
      const last = onFieldsChange.mock.calls.at(-1)?.[0] as PdfExerciseField[];
      const created = last.find((f) => f.id !== 'manual-1');
      expect(created).toBeTruthy();
      expect(created?.type).toBe('TEXT');
      expect(created?.rect).toEqual({ x: 70, y: 600, width: 250, height: 15 });
      expect(created?.detectionBaseline).toEqual({ x0: 70, x1: 320, y: 600 });
      expect(created?.detectionSource).toBe('VECTOR');
    });
  });

  it('flat PDF shows CTA in FILL when there are no fields and no extraction error', () => {
    render(
      <PdfEditorCore
        pdf={pdfStub}
        initialFields={[]}
        numPages={1}
        initialMode="FILL"
        enableExerciseActions
      />,
    );
    const cta = screen.getByTestId('pdf-detect-cta');
    expect(cta).toHaveTextContent('В документе нет готовых полей');
    expect(cta).toHaveTextContent('Нажмите «Найти поля»');
  });

  it('VIEW/DESIGN hide all authoring UI; FILL detects suggestions and preserves them across mode switches', async () => {
    mockDetect.mockResolvedValue({
      fields: [makeTestField({ id: 'from-view', rect: { x: 200, y: 667, width: 122, height: 34 } })],
      lines: [],
      diagnostics: { total_candidates: 1, processing_time_ms: 1 },
    });
    renderCore({ initialMode: 'VIEW' });

    // VIEW and DESIGN are non-authoring: no Т, detect, + Поле, convert or CTA.
    for (const modeButton of [null, 'Дизайн'] as const) {
      if (modeButton) fireEvent.click(screen.getByRole('button', { name: modeButton }));
      expect(screen.queryByTestId('pdf-text-tool-button')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Найти поля' })).not.toBeInTheDocument();
      expect(screen.queryByTestId('pdf-add-field-tool')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Сделать полем ответа' })).not.toBeInTheDocument();
      expect(screen.queryByTestId('pdf-detect-cta')).not.toBeInTheDocument();
      expect(screen.queryByTestId('pdf-view-mode-hint')).not.toBeInTheDocument();
    }

    // FILL owns detection; suggestions appear in FILL.
    fireEvent.click(screen.getByRole('button', { name: 'Заполнить' }));
    fireEvent.click(screen.getByRole('button', { name: 'Найти поля' }));
    expect(await screen.findByTestId('pdf-suggestion-actions')).toBeInTheDocument();
    expect(screen.getByTestId('viewer-suggestion-from-view')).toBeInTheDocument();

    // Switching to DESIGN hides pending authoring suggestions (state preserved).
    fireEvent.click(screen.getByRole('button', { name: 'Дизайн' }));
    expect(screen.queryByTestId('pdf-suggestion-actions')).not.toBeInTheDocument();
    expect(screen.queryByTestId('viewer-suggestion-from-view')).not.toBeInTheDocument();
    expect(captured.viewer!.suggestedFields).toEqual([]);

    // Returning to FILL restores the pending suggestions.
    fireEvent.click(screen.getByRole('button', { name: 'Заполнить' }));
    expect(screen.getByTestId('pdf-suggestion-actions')).toBeInTheDocument();
    expect(screen.getByTestId('viewer-suggestion-from-view')).toBeInTheDocument();
  });

  it('action bar shows per-page breakdown and «Добавить на стр. 1» applies only current page', async () => {
    mockDetect.mockResolvedValue({
      fields: [
        makeTestField({ id: 'p0-a', pageIndex: 0, rect: { x: 200, y: 667, width: 122, height: 34 } }),
        makeTestField({ id: 'p0-b', pageIndex: 0, rect: { x: 334, y: 667, width: 122, height: 34 } }),
        makeTestField({ id: 'p1-a', pageIndex: 1, rect: { x: 200, y: 667, width: 122, height: 34 } }),
      ],
      lines: [
        { page: 0, x0: 70, x1: 320, y: 600, thickness: 0.8, source: 'VECTOR', classifiedAsField: false },
      ],
      diagnostics: { total_candidates: 3, processing_time_ms: 1 },
    });
    const onFieldsChange = vi.fn();
    renderCore({ onFieldsChange, numPages: 2 });

    fireEvent.click(screen.getByRole('button', { name: 'Найти поля' }));
    expect(await screen.findByTestId('pdf-suggestion-actions')).toHaveTextContent(
      'На стр. 1: 2 новых · всего: 3 · пропущенных линий: 1',
    );
    const addPage = screen.getByRole('button', { name: 'Добавить на стр. 1' });
    const addAll = screen.getByRole('button', { name: 'Добавить все новые (3)' });
    expect(addPage).toBeInTheDocument();
    expect(addAll).toBeInTheDocument();

    fireEvent.click(addPage);
    await waitFor(() => {
      const last = onFieldsChange.mock.calls.at(-1)?.[0] as PdfExerciseField[];
      // Current page fields + missed line converted; page 1 field stays pending.
      expect(last.map((f) => f.id)).toEqual(expect.arrayContaining(['manual-1', 'p0-a', 'p0-b']));
      expect(last.some((f) => f.id === 'p1-a')).toBe(false);
      expect(last).toHaveLength(4);
    });
    expect(await screen.findByTestId('viewer-suggestion-p1-a')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Добавить все новые (1)' })).toBeInTheDocument();
  });
});
