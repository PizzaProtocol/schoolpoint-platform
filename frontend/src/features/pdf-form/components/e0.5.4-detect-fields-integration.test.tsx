import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PdfEditorCore } from './PdfEditorCore';
import { detectFieldsWithMetaFromPdfBytes } from '../api/detectorClient';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { makeTestField } from '../model/testUtils';

/**
 * E0.5.4 + E5.1 — integration path through the real PdfEditorCore/PdfToolbar.
 *
 * New E5.1 contract: «Найти поля» no longer blindly overwrites fields via
 * SET_FIELDS; it stores suggestions transiently and applies them only after
 * explicit acceptance via MERGE_DETECTED_FIELDS. The low-level SET_FIELDS
 * behavior remains covered by e0.5-set-fields-clears-undo.test.ts.
 */

vi.mock('./PdfViewer', () => ({
  PdfViewer: () => <div data-testid="pdf-viewer-mock" />,
}));

vi.mock('../api/detectorClient', () => ({
  detectFieldsWithMetaFromPdfBytes: vi.fn(),
}));

const mockDetectFields = detectFieldsWithMetaFromPdfBytes as ReturnType<typeof vi.fn>;

const manualField = makeTestField({ id: 'manual-1' });
const detectedField = makeTestField({
  id: 'detected-1',
  rect: { x: 10, y: 10, width: 120, height: 18 },
  detectionSource: 'OPENCV',
  detectionConfidence: 0.95,
  detectionCandidateType: 'LONG_LINE',
});

function mockPdf(): PDFDocumentProxy {
  return {
    getData: vi.fn().mockResolvedValue(new Uint8Array([1, 2, 3])),
  } as unknown as PDFDocumentProxy;
}

function detectionResult(fields = [detectedField]) {
  return {
    fields,
    lines: [],
    diagnostics: { total_candidates: fields.length, processing_time_ms: 1 },
  };
}

describe('E0.5.4 + E5.1: Detect Fields через PdfEditorCore (ghost suggestions → MERGE)', () => {
  let onFieldsChange: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    onFieldsChange = vi.fn();
    vi.clearAllMocks();
  });

  it('E0.5.1 — ручное поле в начале присутствует в состоянии', async () => {
    mockDetectFields.mockResolvedValue(detectionResult());

    render(
      <PdfEditorCore
        pdf={mockPdf()}
        initialFields={[manualField]}
        numPages={1}
        initialMode="DESIGN"
        enableExerciseActions={true}
        onFieldsChange={onFieldsChange}
      />,
    );

    expect(onFieldsChange).toHaveBeenCalledWith([manualField]);
    expect(onFieldsChange).toHaveBeenLastCalledWith([manualField]);
  });

  it('E5.1 — «Найти поля» shows suggestions and preserves manual field until explicit accept', async () => {
    mockDetectFields.mockResolvedValue(detectionResult());

    render(
      <PdfEditorCore
        pdf={mockPdf()}
        initialFields={[manualField]}
        numPages={1}
        initialMode="DESIGN"
        enableExerciseActions={true}
        onFieldsChange={onFieldsChange}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Найти поля' }));

    await waitFor(() => expect(mockDetectFields).toHaveBeenCalled());
    expect(await screen.findByTestId('pdf-suggestion-actions')).toBeInTheDocument();
    // Not applied yet: manual field remains alone.
    expect(onFieldsChange).toHaveBeenLastCalledWith([manualField]);

    fireEvent.click(screen.getByRole('button', { name: /Добавить все новые/ }));

    await waitFor(() => {
      const lastFields = onFieldsChange.mock.calls[onFieldsChange.mock.calls.length - 1][0];
      expect(lastFields.map((f: { id: string }) => f.id)).toEqual(['manual-1', 'detected-1']);
    });
    expect(screen.queryByTestId('pdf-suggestion-actions')).not.toBeInTheDocument();
  });

  it('негативный кейс: пустой результат показывает «Поля не найдены» и не трогает ручное поле', async () => {
    mockDetectFields.mockResolvedValue(detectionResult([]));

    render(
      <PdfEditorCore
        pdf={mockPdf()}
        initialFields={[manualField]}
        numPages={1}
        initialMode="DESIGN"
        enableExerciseActions={true}
        onFieldsChange={onFieldsChange}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Найти поля' }));

    await waitFor(() => expect(mockDetectFields).toHaveBeenCalled());
    expect(await screen.findByTestId('pdf-detect-message')).toHaveTextContent('Поля не найдены');
    await waitFor(() => {
      expect(onFieldsChange).toHaveBeenLastCalledWith([manualField]);
    });
  });
});
