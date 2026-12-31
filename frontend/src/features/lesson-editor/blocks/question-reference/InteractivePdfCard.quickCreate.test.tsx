import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';

import { InteractivePdfCard } from './InteractivePdfCard';
import type { QuestionReferenceBlock } from '../../model/types';
import type { PdfExerciseDocumentDto } from '../../../content-studio/exercises/api/pdfExerciseDocument.api';
import { usePdfExerciseDocuments, pdfDocumentKeys } from '../../../content-studio/exercises/hooks/usePdfExerciseDocuments';
import { pdfExerciseDocumentApi } from '../../../content-studio/exercises/api/pdfExerciseDocument.api';
import { fetchTextLayer } from '../../../pdf-form/api/textLayerClient';

const capture = vi.hoisted(() => ({
  viewer: null as null | Record<string, unknown>,
}));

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
      promise: Promise.resolve({ numPages: 3, getPage: async () => ({}) }),
      destroy: async () => {},
    })),
  },
  Document: () => null,
  Page: () => null,
}));

vi.mock('../../../pdf-form/components/PdfViewer', () => ({
  PdfViewer: (props: Record<string, unknown>) => {
    capture.viewer = props;
    const place = props.onFieldPlaceAtPoint as ((pageIndex: number, point: { x: number; y: number }) => void) | undefined;
    const addAnnotation = props.onAnnotationAdd as ((annotation: unknown) => void) | undefined;
    return (
      <div data-testid="viewer-mock">
        <button
          data-testid="viewer-place-field"
          onClick={() => place?.(1, { x: 120, y: 240 })}
        >
          place-field
        </button>
        <button
          data-testid="viewer-add-text"
          onClick={() => addAnnotation?.({
            id: 'local-text-1',
            pageIndex: 1,
            type: 'TEXT_BOX',
            color: '#000000',
            opacity: 1,
            fontSize: 16,
            text: 'Текст',
            points: [{ x: 60, y: 80 }],
            rects: [{ x: 60, y: 62, width: 160, height: 18 }],
            sortOrder: 0,
            createdAt: 1,
          })}
        >
          add-text
        </button>
      </div>
    );
  },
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
    pageCount: 3,
    sizeBytes: 8,
    fields: [],
    annotations: [],
    questionId: 'q-10',
    title: 'Q1',
    sourceType: 'PDF',
    imageWidth: null,
    imageHeight: null,
    sourcePageIndices: null,
  } as unknown as PdfExerciseDocumentDto;
}

function block(): QuestionReferenceBlock {
  return { id: 'b10', type: 'question_reference', data: { questionId: 'q-10' } } as unknown as QuestionReferenceBlock;
}

function renderCard(options: { readOnly?: boolean } = {}): QueryClient {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(pdfDocumentKeys.list(7), [documentDto()]);
  client.setQueryData(pdfDocumentKeys.detail(7, 'doc-pdf-1'), documentDto());
  const el: ReactElement = (
    <QueryClientProvider client={client}>
      <InteractivePdfCard
        block={block()}
        exerciseId={7}
        collapsed={false}
        pinned
        onToggleCollapsed={() => {}}
        onTogglePinned={() => {}}
        readOnly={options.readOnly ?? false}
      />
    </QueryClientProvider>
  );
  render(el);
  return client;
}

beforeEach(() => {
  vi.clearAllMocks();
  capture.viewer = null;
  mockedDocs.mockReturnValue({ data: [documentDto()], isLoading: false, error: null } as never);
  mockedDownload.mockResolvedValue(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]).buffer as never);
  mockedTextLayer.mockResolvedValue(null as never);
  mockedReplaceFields.mockImplementation(async (_exerciseId, _documentId, fields) => ({
    version: 11,
    fields: (fields as Array<Record<string, unknown>>).map((field, index) => ({
      ...field,
      id: field.id ?? `server-field-${index + 1}`,
      sortOrder: index,
    })),
  }) as never);
  mockedReplaceAnnotations.mockImplementation(async (_exerciseId, _documentId, annotations) => ({
    version: 12,
    annotations: (annotations as Array<Record<string, unknown>>).map((annotation, index) => ({
      ...annotation,
      id: annotation.id ?? `server-ann-${index + 1}`,
      sortOrder: index,
    })),
  }) as never);
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function renderReady(options: { readOnly?: boolean } = {}): Promise<QueryClient> {
  const client = renderCard(options);
  await screen.findByTestId('viewer-mock');
  return client;
}

describe('InteractivePdfCard — quick Т / + Поле tools', () => {
  it('only FILL shows Т and + Поле; VIEW and DESIGN hide both for content manager', async () => {
    await renderReady();
    expect(screen.queryByTestId('pdf-text-tool-button')).toBeNull();
    expect(screen.queryByTestId('pdf-add-field-tool')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Дизайн' }));
    expect(screen.queryByTestId('pdf-text-tool-button')).toBeNull();
    expect(screen.queryByTestId('pdf-add-field-tool')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Заполнить' }));
    expect(screen.getByTestId('pdf-text-tool-button')).toBeInTheDocument();
    expect(screen.getByTestId('pdf-add-field-tool')).toBeInTheDocument();
  });

  it('hides Т and + Поле in preview roles and shows them only in FILL for Контент-менеджер', async () => {
    await renderReady();
    fireEvent.click(screen.getByRole('button', { name: 'Заполнить' }));
    expect(screen.getByTestId('pdf-text-tool-button')).toBeInTheDocument();
    expect(screen.getByTestId('pdf-add-field-tool')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Ученик' }));
    expect(screen.queryByTestId('pdf-text-tool-button')).toBeNull();
    expect(screen.queryByTestId('pdf-add-field-tool')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Учитель' }));
    expect(screen.queryByTestId('pdf-text-tool-button')).toBeNull();
    expect(screen.queryByTestId('pdf-add-field-tool')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Выйти из предпросмотра' }));
    // Returning to manager restores authoring tools in FILL.
    expect(screen.getByTestId('pdf-text-tool-button')).toBeInTheDocument();
    expect(screen.getByTestId('pdf-add-field-tool')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Дизайн' }));
    expect(screen.queryByTestId('pdf-text-tool-button')).toBeNull();
    expect(screen.queryByTestId('pdf-add-field-tool')).toBeNull();
  });

  it('hides Т and + Поле when the lesson editor is readOnly, but keeps page navigation', async () => {
    await renderReady({ readOnly: true });
    expect(screen.queryByTestId('pdf-text-tool-button')).toBeNull();
    expect(screen.queryByTestId('pdf-add-field-tool')).toBeNull();
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Заполнить' }));
    expect(screen.queryByTestId('pdf-text-tool-button')).toBeNull();
    expect(screen.queryByTestId('pdf-add-field-tool')).toBeNull();
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Дизайн' }));
    expect(screen.queryByTestId('pdf-text-tool-button')).toBeNull();
    expect(screen.queryByTestId('pdf-add-field-tool')).toBeNull();
  });

  it('page navigation switches 1 → 2 → 3 → 1 with boundary disabled states for all roles/modes', async () => {
    await renderReady();
    const prev = () => screen.getByRole('button', { name: 'Предыдущая страница' });
    const next = () => screen.getByRole('button', { name: 'Следующая страница' });

    expect(screen.getByText('1 / 3')).toBeInTheDocument();
    expect(prev()).toBeDisabled();
    expect(next()).not.toBeDisabled();
    expect(capture.viewer?.currentPageIndex).toBe(0);

    fireEvent.click(next());
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
    expect(capture.viewer?.currentPageIndex).toBe(1);
    expect(prev()).not.toBeDisabled();
    expect(next()).not.toBeDisabled();

    fireEvent.click(next());
    expect(screen.getByText('3 / 3')).toBeInTheDocument();
    expect(capture.viewer?.currentPageIndex).toBe(2);
    expect(prev()).not.toBeDisabled();
    expect(next()).toBeDisabled();

    fireEvent.click(prev());
    fireEvent.click(prev());
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
    expect(capture.viewer?.currentPageIndex).toBe(0);
    expect(prev()).toBeDisabled();

    // Navigation stays visible and functional in FILL/DESIGN and for preview roles.
    fireEvent.click(screen.getByRole('button', { name: 'Заполнить' }));
    fireEvent.click(next());
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
    expect(capture.viewer?.currentPageIndex).toBe(1);

    fireEvent.click(screen.getByRole('button', { name: 'Дизайн' }));
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
    fireEvent.click(next());
    expect(screen.getByText('3 / 3')).toBeInTheDocument();
    expect(capture.viewer?.currentPageIndex).toBe(2);

    fireEvent.click(screen.getByRole('button', { name: 'Ученик' }));
    expect(screen.getByText('3 / 3')).toBeInTheDocument();
    fireEvent.click(prev());
    expect(screen.getByText('2 / 3')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Учитель' }));
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Предыдущая страница' })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: 'Следующая страница' })).not.toBeDisabled();
  });

  it('Т toggles the click-to-place text tool in FILL and adds/saves a text box on the clicked page', async () => {
    const client = await renderReady();
    fireEvent.click(screen.getByRole('button', { name: 'Заполнить' }));
    const textBtn = screen.getByTestId('pdf-text-tool-button');
    fireEvent.click(textBtn);
    expect(capture.viewer?.annotationTool).toBe('TEXT_BOX');
    expect(textBtn).toHaveAttribute('aria-pressed', 'true');

    // second click toggles off
    fireEvent.click(textBtn);
    expect(capture.viewer?.annotationTool).toBe('SELECT');
    expect(textBtn).toHaveAttribute('aria-pressed', 'false');

    // navigate to page 2, arm again and commit a text box on that active page
    fireEvent.click(screen.getByRole('button', { name: 'Следующая страница' }));
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
    expect(capture.viewer?.currentPageIndex).toBe(1);
    fireEvent.click(textBtn);
    fireEvent.click(screen.getByTestId('viewer-add-text'));
    expect(screen.getByText(/1 аннотаций/)).toBeInTheDocument();

    await waitFor(() => expect(mockedReplaceAnnotations).toHaveBeenCalledTimes(1), { timeout: 2500 });
    const sent = mockedReplaceAnnotations.mock.calls[0][2];
    expect(sent).toHaveLength(1);
    expect(sent[0].pageIndex).toBe(1);
    expect(sent[0].textContent).toBe('Текст');
    expect(sent[0].id).toBeNull();

    await waitFor(() => {
      const cached = client.getQueryData<PdfExerciseDocumentDto[]>(pdfDocumentKeys.list(7));
      expect(cached?.[0].annotations?.[0]?.id).toBe('server-ann-1');
      expect(cached?.[0].version).toBe(12);
    });
  });

  it('+ Поле arms one-shot placement in FILL and adds/saves a field on the clicked page', async () => {
    const client = await renderReady();
    fireEvent.click(screen.getByRole('button', { name: 'Заполнить' }));
    fireEvent.click(screen.getByRole('button', { name: 'Следующая страница' }));
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
    const addBtn = screen.getByTestId('pdf-add-field-tool');
    fireEvent.click(addBtn);
    expect(addBtn).toHaveAttribute('aria-pressed', 'true');
    expect(capture.viewer?.fieldPlacementActive).toBe(true);

    fireEvent.click(screen.getByTestId('viewer-place-field'));
    expect(screen.getByText(/1 полей/)).toBeInTheDocument();
    expect(screen.getByText(/0 аннотаций/)).toBeInTheDocument();
    expect(screen.getByText('Поле #1 выбрано')).toBeInTheDocument();
    await waitFor(() => expect(capture.viewer?.fieldPlacementActive).toBe(false));
    expect(addBtn).toHaveAttribute('aria-pressed', 'false');

    await waitFor(() => expect(mockedReplaceFields).toHaveBeenCalledTimes(1), { timeout: 2500 });
    const sent = mockedReplaceFields.mock.calls[0][2];
    expect(sent).toHaveLength(1);
    expect(sent[0].pageIndex).toBe(1);
    expect(sent[0].fieldType).toBe('TEXT');
    expect(sent[0].id).toBeNull();
    expect(sent[0].clientKey).toBeTruthy();

    await waitFor(() => {
      const cached = client.getQueryData<PdfExerciseDocumentDto[]>(pdfDocumentKeys.list(7));
      expect(cached?.[0].fields?.[0]?.id).toBe('server-field-1');
      expect(cached?.[0].version).toBe(11);
    });
  });
});
