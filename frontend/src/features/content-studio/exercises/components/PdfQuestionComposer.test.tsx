import React from 'react';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PdfQuestionComposer } from './PdfQuestionComposer';
import { ConflictError } from '../../../../shared/api/errors/ConflictError';

const mockLoadDocument = vi.hoisted(() => vi.fn());
const mockResetDocument = vi.hoisted(() => vi.fn());
const mockOnSaveDraft = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
const mockOnSaveExisting = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
const mockDownloadFile = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
const mockUpdatePageGeometry = vi.hoisted(() => vi.fn());
const mockEditorProps = vi.hoisted(() => ({ current: null as null | Record<string, unknown> }));
const mockExtractionError = vi.hoisted(() => ({ current: null as string | null }));
const mockPageGeometry = vi.hoisted(() => ({ current: null as null | Array<{
  pageIndex: number; widthPt: number; heightPt: number; rotation: number;
  cropBoxX: number; cropBoxY: number; cropBoxWidth: number; cropBoxHeight: number;
}> }));

vi.mock('../../../pdf-form/hooks/usePdfDocument', () => ({
  usePdfDocument: () => ({
    pdf: { fingerprints: ['fp1'], metadata: { title: 'test' } },
    fields: [],
    diagnostics: null,
    extractionError: mockExtractionError.current,
    isLoading: false,
    error: null,
    numPages: 1,
    pageGeometry: mockPageGeometry.current,
    loadDocument: mockLoadDocument,
    resetDocument: mockResetDocument,
  }),
}));

vi.mock('../../../pdf-form/components/PdfFormEditor', () => ({
  PdfFormEditor: (props: Record<string, unknown>) => {
    mockEditorProps.current = props;
    return <div data-testid="mock-pdf-form-editor" />;
  },
}));

vi.mock('../api/pdfExerciseDocument.api', () => ({
  pdfExerciseDocumentApi: {
    downloadFile: mockDownloadFile,
    updatePageGeometry: mockUpdatePageGeometry,
  },
}));

vi.mock('../../../../shared/rbac', () => ({
  usePermissions: () => ({ hasPermission: () => false }),
  PermissionCode: { EXERCISE_VIEW: 'EXERCISE_VIEW' },
}));

vi.mock('../hooks/useExerciseAudioDocuments', () => ({
  useStudentExerciseAudioDocuments: () => ({ data: null }),
}));

vi.mock('./ComposerOverflowMenu', () => ({
  ComposerOverflowMenu: () => <div data-testid="mock-overflow" />,
}));

vi.mock('./PdfComposerAudioStrip', () => ({
  PdfComposerAudioStrip: () => <div data-testid="mock-audio-strip" />,
}));

vi.mock('./ExerciseAudioSection', () => ({
  ExerciseAudioSection: () => <div data-testid="mock-audio-section" />,
}));

const defaultProps = {
  open: true,
  onClose: vi.fn(),
  exerciseId: 1,
  onSaveDraft: mockOnSaveDraft,
};

describe('PdfQuestionComposer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPageGeometry.current = null;
    mockExtractionError.current = null;
    mockUpdatePageGeometry.mockReset();
    mockEditorProps.current = null;
    mockDownloadFile.mockReset();
    mockDownloadFile.mockResolvedValue(undefined);
    mockOnSaveExisting.mockReset();
    mockOnSaveExisting.mockResolvedValue(undefined);
    mockOnSaveDraft.mockReset();
    mockOnSaveDraft.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does not call console.log when saving a new draft', async () => {
    const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    render(
      <PdfQuestionComposer
        {...defaultProps}
        onSaveDraft={mockOnSaveDraft}
      />
    );

    const saveButton = screen.getByRole('button', { name: /Сохранить задание/ });
    fireEvent.click(saveButton);

    // Flush all pending async state updates and effects
    await act(async () => {});

    expect(consoleLogSpy).not.toHaveBeenCalled();
  });

  it('does not call console.log when saving an existing document', async () => {
    const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    render(
      <PdfQuestionComposer
        {...defaultProps}
        existingDocument={{
          id: 'doc-1',
          version: 1,
          exerciseId: 1,
          mediaAssetId: 1,
          pageCount: 1,
          sourcePageIndices: null,
          fields: [],
          questionId: null,
          title: 'test.pdf',
          isDeleted: false,
        } as never}
        onSaveExisting={mockOnSaveExisting}
      />
    );

    const saveButton = screen.getByRole('button', { name: /Сохранить изменения/ });
    fireEvent.click(saveButton);

    await act(async () => {});

    expect(consoleLogSpy).not.toHaveBeenCalled();
  });


  it('E1.2: new draft includes extracted pageGeometry', async () => {
    const geometry = [{
      pageIndex: 0, widthPt: 500, heightPt: 700, rotation: 90,
      cropBoxX: 50, cropBoxY: 50, cropBoxWidth: 500, cropBoxHeight: 700,
    }];
    mockPageGeometry.current = geometry;
    render(<PdfQuestionComposer {...defaultProps} onSaveDraft={mockOnSaveDraft} />);

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])], 'test.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [file] } });
    await act(async () => {});

    fireEvent.click(screen.getByRole('button', { name: /Сохранить задание/ }));
    await waitFor(() => expect(mockOnSaveDraft).toHaveBeenCalledTimes(1));
    const draft = mockOnSaveDraft.mock.calls[0][0] as { pageGeometry?: unknown };
    expect(draft.pageGeometry).toEqual(geometry);
  });

  it('E1.2: legacy existing document backfills pageGeometry and updates version before save', async () => {
    const geometry = [{
      pageIndex: 0, widthPt: 612, heightPt: 792, rotation: 0,
      cropBoxX: 0, cropBoxY: 0, cropBoxWidth: 612, cropBoxHeight: 792,
    }];
    mockPageGeometry.current = geometry;
    mockDownloadFile.mockResolvedValue(new ArrayBuffer(8));
    mockUpdatePageGeometry.mockResolvedValue({
      id: 'doc-1', version: 7, exerciseId: 1, mediaAssetId: 1,
      pageCount: 1, sourcePageIndices: null, fields: [], annotations: [],
      questionId: null, title: 'test.pdf', pageGeometry: geometry,
    });
    render(
      <PdfQuestionComposer
        {...defaultProps}
        existingDocument={{
          id: 'doc-1', version: 1, exerciseId: 1, mediaAssetId: 1, pageCount: 1,
          sourcePageIndices: null, fields: [], annotations: [], questionId: null,
          title: 'test.pdf', pageGeometry: null, isDeleted: false,
        } as never}
        onSaveExisting={mockOnSaveExisting}
      />,
    );

    await waitFor(() => expect(mockUpdatePageGeometry).toHaveBeenCalledWith(1, 'doc-1', geometry));
    fireEvent.click(screen.getByRole('button', { name: /Сохранить изменения/ }));
    await waitFor(() => expect(mockOnSaveExisting).toHaveBeenCalledTimes(1));
    expect(mockOnSaveExisting.mock.calls[0][3]).toBe(7);
  });



  it('E1.3: existing document loads annotations and correctAnswers without loss on save', async () => {
    mockDownloadFile.mockResolvedValue(new ArrayBuffer(8));
    const annotations = [{
      id: 'ann-1',
      pageIndex: 0,
      sortOrder: 0,
      type: 'TEXT_BOX',
      color: '#ef4444',
      opacity: 1,
      width: null,
      points: JSON.stringify([{ x: 10, y: 20 }]),
      rects: null,
      textContent: 'Пояснение',
      fontSize: 16,
      clientKey: null,
    }];
    const existingDocument = {
      id: 'doc-1',
      version: 3,
      exerciseId: 1,
      mediaAssetId: 1,
      pageCount: 1,
      sourcePageIndices: null,
      fields: [{
        id: 'field-1', pageIndex: 0, sortOrder: 0, x: 10, y: 20, width: 120, height: 24,
        fieldType: 'TEXT', name: 'answer', required: true, readOnly: false,
        value: 'Ответ', fontSize: 14, textColor: '#123456',
        correctAnswers: JSON.stringify(['Ответ', 'ответ']),
        caseSensitive: true, exactMatch: true, clientKey: null,
      }],
      annotations,
      questionId: null,
      title: 'test.pdf',
      pageGeometry: [{ pageIndex: 0, widthPt: 612, heightPt: 792, rotation: 0, cropBoxX: 0, cropBoxY: 0, cropBoxWidth: 612, cropBoxHeight: 792 }],
      isDeleted: false,
    };
    render(
      <PdfQuestionComposer
        {...defaultProps}
        existingDocument={existingDocument as never}
        onSaveExisting={mockOnSaveExisting}
      />,
    );

    await waitFor(() => expect(screen.getByTestId('mock-pdf-form-editor')).toBeTruthy());
    expect(mockEditorProps.current?.initialAnnotations).toEqual([
      expect.objectContaining({
        id: 'ann-1', pageIndex: 0, type: 'TEXT_BOX', color: '#ef4444',
        text: 'Пояснение', fontSize: 16, points: [{ x: 10, y: 20 }],
      }),
    ]);

    fireEvent.click(screen.getByRole('button', { name: /Сохранить изменения/ }));
    await waitFor(() => expect(mockOnSaveExisting).toHaveBeenCalledTimes(1));
    const call = mockOnSaveExisting.mock.calls[0];
    expect(call[0]).toBe('doc-1');
    expect(call[1][0]).toMatchObject({
      id: 'field-1',
      name: 'answer',
      value: 'Ответ',
      fontSize: 14,
      textColor: '#123456',
      correctAnswers: ['Ответ', 'ответ'],
      caseSensitive: true,
      exactMatch: true,
    });
    expect(call[3]).toBe(3);
    expect(call[4]).toEqual([
      expect.objectContaining({
        id: 'ann-1', type: 'TEXT_BOX', text: 'Пояснение', fontSize: 16,
        points: [{ x: 10, y: 20 }],
      }),
    ]);
  });

  it('E1.3: new draft includes authored annotations', async () => {
    render(<PdfQuestionComposer {...defaultProps} onSaveDraft={mockOnSaveDraft} />);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])], 'test.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [file] } });
    await act(async () => {});
    await waitFor(() => expect(screen.getByTestId('mock-pdf-form-editor')).toBeTruthy());

    const annotation = {
      id: 'local-ann-1', pageIndex: 0, type: 'PENCIL' as const, color: '#000000', opacity: 1,
      width: 1.5, points: [{ x: 1, y: 1 }, { x: 5, y: 5 }], sortOrder: 0, createdAt: 1,
    };
    act(() => {
      (mockEditorProps.current?.onAnnotationsChange as (a: unknown[]) => void)([annotation]);
    });
    fireEvent.click(screen.getByRole('button', { name: /Сохранить задание/ }));
    await waitFor(() => expect(mockOnSaveDraft).toHaveBeenCalledTimes(1));
    expect((mockOnSaveDraft.mock.calls[0][0] as { annotations?: unknown[] }).annotations).toEqual([annotation]);
  });

  it('E1.3: existing save reconciles server IDs and second save sends server annotation/field IDs', async () => {
    mockDownloadFile.mockResolvedValue(new ArrayBuffer(8));
    const existingDocument = {
      id: 'doc-1', version: 2, exerciseId: 1, mediaAssetId: 1, pageCount: 1,
      sourcePageIndices: null, fields: [], annotations: [], questionId: null,
      title: 'test.pdf',
      pageGeometry: [{ pageIndex: 0, widthPt: 612, heightPt: 792, rotation: 0, cropBoxX: 0, cropBoxY: 0, cropBoxWidth: 612, cropBoxHeight: 792 }],
      isDeleted: false,
    };
    mockOnSaveExisting
      .mockResolvedValueOnce({
        version: 5,
        fieldIdMap: { 'local-field': 'server-field' },
        annotationIdMap: { 'local-ann': 'server-ann' },
        savedFields: [{ id: 'server-field', clientKey: 'local-field' }],
        savedAnnotations: [{ id: 'server-ann', clientKey: 'local-ann' }],
      })
      .mockResolvedValueOnce({ version: 6 });

    render(
      <PdfQuestionComposer
        {...defaultProps}
        existingDocument={existingDocument as never}
        onSaveExisting={mockOnSaveExisting}
      />,
    );
    await waitFor(() => expect(screen.getByTestId('mock-pdf-form-editor')).toBeTruthy());

    const field = {
      id: 'local-field', name: 'f', type: 'TEXT' as const, pageIndex: 0,
      rect: { x: 1, y: 1, width: 50, height: 20 }, value: '', required: false, readOnly: false, fontSize: 14,
    };
    const annotation = {
      id: 'local-ann', pageIndex: 0, type: 'PENCIL' as const, color: '#000000', opacity: 1,
      width: 1.5, points: [{ x: 1, y: 1 }, { x: 5, y: 5 }], sortOrder: 0, createdAt: 1,
    };
    act(() => {
      (mockEditorProps.current?.onChange as (f: unknown[]) => void)([field]);
      (mockEditorProps.current?.onAnnotationsChange as (a: unknown[]) => void)([annotation]);
    });

    fireEvent.click(screen.getByRole('button', { name: /Сохранить изменения/ }));
    await waitFor(() => expect(mockOnSaveExisting).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mockEditorProps.current?.idReconciliation).toEqual({
      token: 1,
      fieldIdMap: { 'local-field': 'server-field' },
      annotationIdMap: { 'local-ann': 'server-ann' },
    }));

    fireEvent.click(screen.getByRole('button', { name: /Сохранить изменения/ }));
    await waitFor(() => expect(mockOnSaveExisting).toHaveBeenCalledTimes(2));
    const secondCall = mockOnSaveExisting.mock.calls[1];
    expect(secondCall[3]).toBe(5);
    expect(secondCall[1][0].id).toBe('server-field');
    expect(secondCall[4][0].id).toBe('server-ann');
  });


  it('E1.5: shows non-blocking AcroForm extraction warning while editor remains usable', async () => {
    mockExtractionError.current = 'Broken AcroForm structure';
    render(<PdfQuestionComposer {...defaultProps} />);
    expect(screen.getByTestId('mock-pdf-form-editor')).toBeTruthy();
    expect(screen.getByText(/Не удалось автоматически извлечь поля AcroForm/)).toBeTruthy();
    expect(screen.getByText(/Broken AcroForm structure/)).toBeTruthy();
  });

  it('E1.5: conflict 409 shows friendly message, keeps local state, and adopts currentVersion from error', async () => {
    mockDownloadFile.mockResolvedValue(new ArrayBuffer(8));
    const conflict = Object.assign(
      new ConflictError('Document doc-1 version mismatch', 'BUSINESS_CONFLICT'),
      { currentVersion: 8 },
    );
    mockOnSaveExisting
      .mockRejectedValueOnce(conflict)
      .mockResolvedValueOnce({ version: 9 });
    const existingDocument = {
      id: 'doc-1', version: 2, exerciseId: 1, mediaAssetId: 1, pageCount: 1,
      sourcePageIndices: null, fields: [], annotations: [], questionId: null,
      title: 'test.pdf',
      pageGeometry: [{ pageIndex: 0, widthPt: 612, heightPt: 792, rotation: 0, cropBoxX: 0, cropBoxY: 0, cropBoxWidth: 612, cropBoxHeight: 792 }],
      isDeleted: false,
    };
    render(
      <PdfQuestionComposer
        {...defaultProps}
        existingDocument={existingDocument as never}
        onSaveExisting={mockOnSaveExisting}
      />,
    );
    await waitFor(() => expect(screen.getByTestId('mock-pdf-form-editor')).toBeTruthy());
    const annotation = {
      id: 'local-ann', pageIndex: 0, type: 'PENCIL' as const, color: '#000000', opacity: 1,
      width: 1.5, points: [{ x: 1, y: 1 }, { x: 5, y: 5 }], sortOrder: 0, createdAt: 1,
    };
    act(() => {
      (mockEditorProps.current?.onAnnotationsChange as (a: unknown[]) => void)([annotation]);
    });

    fireEvent.click(screen.getByRole('button', { name: /Сохранить изменения/ }));
    await waitFor(() => expect(screen.getByText(/Документ был изменён в другой сессии/)).toBeTruthy());
    expect(screen.getByTestId('mock-pdf-form-editor')).toBeTruthy();
    expect(defaultProps.onClose).not.toHaveBeenCalled();

    // Retry uses updated version received from conflict error and keeps local annotation.
    fireEvent.click(screen.getByRole('button', { name: /Сохранить изменения/ }));
    await waitFor(() => expect(mockOnSaveExisting).toHaveBeenCalledTimes(2));
    expect(mockOnSaveExisting.mock.calls[1][3]).toBe(8);
    expect(mockOnSaveExisting.mock.calls[1][4][0].id).toBe('local-ann');
  });
});
