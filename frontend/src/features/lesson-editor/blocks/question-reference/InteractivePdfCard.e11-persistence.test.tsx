import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';

import { InteractivePdfCard } from './InteractivePdfCard';
import type { QuestionReferenceBlock } from '../../model/types';
import type { PdfExerciseDocumentDto } from '../../../content-studio/exercises/api/pdfExerciseDocument.api';
import { usePdfExerciseDocuments } from '../../../content-studio/exercises/hooks/usePdfExerciseDocuments';
import { pdfExerciseDocumentApi } from '../../../content-studio/exercises/api/pdfExerciseDocument.api';
import { fetchTextLayer } from '../../../pdf-form/api/textLayerClient';

vi.mock('../../../content-studio/exercises/hooks/usePdfExerciseDocuments', async () => {
  const actual = await vi.importActual<
    typeof import('../../../content-studio/exercises/hooks/usePdfExerciseDocuments')
  >('../../../content-studio/exercises/hooks/usePdfExerciseDocuments');
  return { ...actual, usePdfExerciseDocuments: vi.fn() };
});

vi.mock('../../../content-studio/exercises/api/pdfExerciseDocument.api', async () => {
  const actual = await vi.importActual<
    typeof import('../../../content-studio/exercises/api/pdfExerciseDocument.api')
  >('../../../content-studio/exercises/api/pdfExerciseDocument.api');
  return {
    ...actual,
    pdfExerciseDocumentApi: {
      ...actual.pdfExerciseDocumentApi,
      downloadFile: vi.fn(),
      replaceFields: vi.fn(),
      replaceAnnotations: vi.fn(),
    },
  };
});

vi.mock('../../../pdf-form/api/textLayerClient', () => ({ fetchTextLayer: vi.fn() }));

vi.mock('react-pdf', () => ({
  pdfjs: {
    GlobalWorkerOptions: {},
    getDocument: vi.fn(() => ({
      promise: Promise.resolve({ numPages: 1, getPage: async () => ({}) }),
      destroy: async () => {},
    })),
  },
  Document: () => null,
  Page: () => null,
}));

vi.mock('../../../pdf-form/components/PdfViewer', () => ({
  PdfViewer: (props: {
    fields: Array<{ id: string }>;
    annotations: Array<{ id: string }>;
    onFieldAdd?: (f: unknown) => void;
    onAnnotationAdd?: (a: unknown) => void;
  }) => (
    <div>
      <div data-testid="viewer-field-ids">{props.fields.map((f) => f.id).join(',')}</div>
      <div data-testid="viewer-annotation-ids">{props.annotations.map((a) => a.id).join(',')}</div>
      <button
        data-testid="viewer-add-field"
        onClick={() => {
          const next = props.fields.some((f) => f.id === 'local-1') ? 'local-2' : 'local-1';
          props.onFieldAdd?.({
            id: next,
            name: next,
            type: 'TEXT',
            pageIndex: 0,
            rect: { x: 10, y: 10, width: 100, height: 20 },
            value: '',
            required: false,
            readOnly: false,
            fontSize: 12,
            textColor: '#000000',
          });
        }}
      >
        add-field
      </button>
      <button
        data-testid="viewer-add-annotation"
        onClick={() => {
          const next = props.annotations.some((a) => a.id === 'local-a1') ? 'local-a2' : 'local-a1';
          props.onAnnotationAdd?.({
            id: next,
            pageIndex: 0,
            type: 'PENCIL',
            color: '#000000',
            opacity: 1,
            width: 1.5,
            points: [{ x: 1, y: 1 }, { x: 5, y: 5 }],
            sortOrder: props.annotations.length,
            createdAt: 1,
          });
        }}
      >
        add-annotation
      </button>
    </div>
  ),
}));

const mockedDocs = vi.mocked(usePdfExerciseDocuments);
const mockedDownload = vi.mocked(pdfExerciseDocumentApi.downloadFile);
const mockedReplaceFields = vi.mocked(pdfExerciseDocumentApi.replaceFields);
const mockedReplaceAnnotations = vi.mocked(pdfExerciseDocumentApi.replaceAnnotations);
const mockedTextLayer = vi.mocked(fetchTextLayer);

function documentDto(): PdfExerciseDocumentDto {
  return {
    id: 'doc-pdf-1',
    version: 10,
    exerciseId: 7,
    originalName: 'q1.pdf',
    fileKey: 'k',
    pageCount: 1,
    sizeBytes: 8,
    fields: [],
    annotations: [],
    questionId: 10,
    title: 'Q1',
    sourceType: 'PDF',
    imageWidth: null,
    imageHeight: null,
    sourcePageIndices: null,
  } as unknown as PdfExerciseDocumentDto;
}

function block(): QuestionReferenceBlock {
  return { id: 'b10', type: 'question_reference', data: { questionId: 10 } } as unknown as QuestionReferenceBlock;
}

function renderCard(): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const el: ReactElement = (
    <QueryClientProvider client={client}>
      <InteractivePdfCard
        block={block()}
        exerciseId={7}
        collapsed={false}
        pinned
        onToggleCollapsed={() => {}}
        onTogglePinned={() => {}}
      />
    </QueryClientProvider>
  );
  render(el);
}

beforeEach(() => {
  vi.clearAllMocks();
  mockedDocs.mockReturnValue({ data: [documentDto()], isLoading: false, error: null } as never);
  mockedDownload.mockResolvedValue(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]).buffer as never);
  mockedTextLayer.mockResolvedValue(null as never);
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function enterDesign(): Promise<void> {
  renderCard();
  await screen.findByRole('button', { name: 'Дизайн' });
  fireEvent.click(screen.getByRole('button', { name: 'Дизайн' }));
  await screen.findByTestId('viewer-add-field');
}

describe('InteractivePdfCard E1.1 persistence — id:null + clientKey + reconciliation', () => {
  it('sends new field with id:null/clientKey and reconciles server id', async () => {
    mockedReplaceFields.mockResolvedValueOnce({
      version: 11,
      fields: [
        {
          id: 'server-field-1', pageIndex: 0, sortOrder: 0, x: 10, y: 10, width: 100, height: 20,
          fieldType: 'TEXT', name: 'local-1', required: false, readOnly: false,
          clientKey: 'local-1',
        },
      ],
    } as never);
    await enterDesign();
    fireEvent.click(screen.getByTestId('viewer-add-field'));

    await waitFor(() => expect(mockedReplaceFields).toHaveBeenCalledTimes(1), { timeout: 2000 });
    const sent = mockedReplaceFields.mock.calls[0][2][0];
    expect(mockedReplaceFields.mock.calls[0][3]).toBe(10);
    expect(sent.id).toBeNull();
    expect(sent.clientKey).toBe('local-1');
    await waitFor(() => expect(screen.getByTestId('viewer-field-ids').textContent).toBe('server-field-1'));
  });

  it('single-flight: second field added while first save is in flight is sent after reconciliation with server id for first', async () => {
    let resolveFirst!: (value: { fields: unknown[]; version?: number }) => void;
    const firstPromise = new Promise<{ fields: unknown[]; version?: number }>((resolve) => { resolveFirst = resolve; });
    mockedReplaceFields
      .mockImplementationOnce(() => firstPromise as never)
      .mockResolvedValueOnce({
        version: 12,
        fields: [
          { id: 'server-1', clientKey: null },
          { id: 'server-2', clientKey: 'local-2' },
        ],
      } as never);

    await enterDesign();
    fireEvent.click(screen.getByTestId('viewer-add-field'));
    await waitFor(() => expect(mockedReplaceFields).toHaveBeenCalledTimes(1), { timeout: 2000 });

    // Add second field while first request is still pending.
    fireEvent.click(screen.getByTestId('viewer-add-field'));
    await new Promise((r) => setTimeout(r, 600));
    expect(mockedReplaceFields).toHaveBeenCalledTimes(1);

    resolveFirst({ version: 11, fields: [{ id: 'server-1', clientKey: 'local-1' }] });
    await waitFor(() => expect(mockedReplaceFields).toHaveBeenCalledTimes(2), { timeout: 2000 });
    const secondSent = mockedReplaceFields.mock.calls[1][2];
    expect(mockedReplaceFields.mock.calls[1][3]).toBe(11);
    expect(secondSent.map((f) => [f.id, f.clientKey])).toEqual([
      ['server-1', null],
      [null, 'local-2'],
    ]);
    await waitFor(() => expect(screen.getByTestId('viewer-field-ids').textContent).toBe('server-1,server-2'));
  }, 10000);

  it('sends new annotation with id:null/clientKey and reconciles annotation id', async () => {
    mockedReplaceAnnotations.mockResolvedValueOnce({
      version: 11,
      annotations: [
        { id: 'server-ann-1', clientKey: 'local-a1' },
      ],
    } as never);
    await enterDesign();
    fireEvent.click(screen.getByRole('button', { name: 'Заполнить' }));
    await screen.findByTestId('viewer-add-annotation');
    fireEvent.click(screen.getByTestId('viewer-add-annotation'));

    await waitFor(() => expect(mockedReplaceAnnotations).toHaveBeenCalledTimes(1), { timeout: 2000 });
    const sent = mockedReplaceAnnotations.mock.calls[0][2][0];
    expect(mockedReplaceAnnotations.mock.calls[0][3]).toBe(10);
    expect(sent.id).toBeNull();
    expect(sent.clientKey).toBe('local-a1');
    await waitFor(() => expect(screen.getByTestId('viewer-annotation-ids').textContent).toBe('server-ann-1'));
  });


  it('E1.5: coalesced annotation save after in-flight first save uses updated ETag version', async () => {
    let resolveFirst!: (value: { annotations: unknown[]; version?: number }) => void;
    const firstPromise = new Promise<{ annotations: unknown[]; version?: number }>((resolve) => {
      resolveFirst = resolve;
    });
    mockedReplaceAnnotations
      .mockImplementationOnce(() => firstPromise as never)
      .mockResolvedValueOnce({
        version: 12,
        annotations: [
          { id: 'server-a1', clientKey: 'local-a1' },
          { id: 'server-a2', clientKey: 'local-a2' },
        ],
      } as never);

    await enterDesign();
    fireEvent.click(screen.getByRole('button', { name: 'Заполнить' }));
    await screen.findByTestId('viewer-add-annotation');
    fireEvent.click(screen.getByTestId('viewer-add-annotation'));
    await waitFor(() => expect(mockedReplaceAnnotations).toHaveBeenCalledTimes(1), { timeout: 2000 });

    fireEvent.click(screen.getByTestId('viewer-add-annotation'));
    await new Promise((r) => setTimeout(r, 600));
    expect(mockedReplaceAnnotations).toHaveBeenCalledTimes(1);

    resolveFirst({ version: 11, annotations: [{ id: 'server-a1', clientKey: 'local-a1' }] });
    await waitFor(() => expect(mockedReplaceAnnotations).toHaveBeenCalledTimes(2), { timeout: 2000 });
    expect(mockedReplaceAnnotations.mock.calls[0][3]).toBe(10);
    expect(mockedReplaceAnnotations.mock.calls[1][3]).toBe(11);
    const secondSent = mockedReplaceAnnotations.mock.calls[1][2];
    expect(secondSent.map((a: { id: string | null; clientKey: string | null }) => [a.id, a.clientKey])).toEqual([
      ['server-a1', null],
      [null, 'local-a2'],
    ]);
  }, 10000);
});
