import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import type { ComponentProps } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { PdfEditorCore } from './PdfEditorCore';
import type { PdfExerciseField } from '../model/types';
import type { PdfAnnotation } from '../model/annotationTypes';

const captured = vi.hoisted(() => ({
  toolbar: null as Record<string, unknown> | null,
}));

const serializerMocks = vi.hoisted(() => ({
  serializePdf: vi.fn(),
  createDownloadBlob: vi.fn(),
}));

vi.mock('./PdfToolbar', () => ({
  PdfToolbar: (props: Record<string, unknown>) => {
    captured.toolbar = props;
    return <div data-testid="pdf-toolbar-mock" />;
  },
}));

vi.mock('./PdfViewer', () => ({
  PdfViewer: () => <div data-testid="pdf-viewer-mock" />,
}));

vi.mock('./PdfPreviewDialog', () => ({
  PdfPreviewDialog: () => null,
}));

vi.mock('../pdf/pdfSerializer', () => ({
  serializePdf: serializerMocks.serializePdf,
  createDownloadBlob: serializerMocks.createDownloadBlob,
}));

const pdfBytes = new Uint8Array([1, 2, 3, 4]);
const pdfStub = {
  numPages: 2,
  getData: async () => pdfBytes,
} as unknown as PDFDocumentProxy;

const textField: PdfExerciseField = {
  id: 'f1',
  name: 'answer',
  type: 'TEXT',
  pageIndex: 0,
  rect: { x: 10, y: 20, width: 100, height: 20 },
  value: '',
  required: false,
  readOnly: false,
};

const annotation: PdfAnnotation = {
  id: 'a1',
  pageIndex: 0,
  type: 'TEXT_BOX',
  color: '#ef4444',
  opacity: 1,
  fontSize: 16,
  text: 'Пометка',
  points: [{ x: 40, y: 120 }],
  sortOrder: 0,
  createdAt: 1,
};

function renderCore(props: Partial<ComponentProps<typeof PdfEditorCore>> = {}) {
  return render(
    <PdfEditorCore
      pdf={pdfStub}
      initialFields={[textField]}
      initialAnnotations={[annotation]}
      numPages={2}
      initialMode="DESIGN"
      enableExerciseActions
      {...props}
    />,
  );
}

describe('PdfEditorCore export snapshots include state.annotations', () => {
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;

  beforeEach(() => {
    captured.toolbar = null;
    serializerMocks.serializePdf.mockReset();
    serializerMocks.createDownloadBlob.mockReset();
    serializerMocks.serializePdf.mockResolvedValue(new Uint8Array([5, 6, 7]));
    Object.assign(URL, {
      createObjectURL: vi.fn(() => 'blob:preview-mock'),
      revokeObjectURL: vi.fn(),
    });
  });

  afterEach(() => {
    Object.assign(URL, {
      createObjectURL: originalCreate,
      revokeObjectURL: originalRevoke,
    });
  });

  it('handleSaveFillable passes annotations + fields to serializePdf(..., FILLABLE)', async () => {
    renderCore();
    const handler = captured.toolbar!.onSaveFillable as () => Promise<void>;
    expect(handler).toBeTypeOf('function');

    await act(async () => {
      await handler();
    });

    expect(serializerMocks.serializePdf).toHaveBeenCalledTimes(1);
    const [calledBytes, snapshot, mode] = serializerMocks.serializePdf.mock.calls[0];
    expect(calledBytes).toBe(pdfBytes);
    expect(mode).toBe('FILLABLE');
    expect(snapshot.fields).toEqual([textField]);
    expect(snapshot.annotations).toEqual([annotation]);
    expect(snapshot.sourcePageIndices).toBeNull();
    expect(serializerMocks.createDownloadBlob).toHaveBeenCalledWith(
      new Uint8Array([5, 6, 7]),
      'fillable-form.pdf',
    );
  });

  it('handleSaveFlatten passes annotations + fields to serializePdf(..., FLATTEN)', async () => {
    renderCore();
    const handler = captured.toolbar!.onSaveFlatten as () => Promise<void>;
    expect(handler).toBeTypeOf('function');

    await act(async () => {
      await handler();
    });

    expect(serializerMocks.serializePdf).toHaveBeenCalledTimes(1);
    const [, snapshot, mode] = serializerMocks.serializePdf.mock.calls[0];
    expect(mode).toBe('FLATTEN');
    expect(snapshot.fields).toEqual([textField]);
    expect(snapshot.annotations).toEqual([annotation]);
  });

  it('handlePreview passes annotations + fields to serializePdf(..., FLATTEN)', async () => {
    renderCore();
    const handler = captured.toolbar!.onPreview as () => Promise<void>;
    expect(handler).toBeTypeOf('function');

    await act(async () => {
      await handler();
    });

    expect(serializerMocks.serializePdf).toHaveBeenCalledTimes(1);
    const [, snapshot, mode] = serializerMocks.serializePdf.mock.calls[0];
    expect(mode).toBe('FLATTEN');
    expect(snapshot.fields).toEqual([textField]);
    expect(snapshot.annotations).toEqual([annotation]);
  });
});
