import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { InteractivePdfCard } from './InteractivePdfCard';
import type { QuestionReferenceBlock } from '../../model/types';
import type { PdfExerciseDocumentDto } from '../../../content-studio/exercises/api/pdfExerciseDocument.api';
import { usePdfExerciseDocuments } from '../../../content-studio/exercises/hooks/usePdfExerciseDocuments';
import { pdfExerciseDocumentApi } from '../../../content-studio/exercises/api/pdfExerciseDocument.api';
import { fetchTextLayer } from '../../../pdf-form/api/textLayerClient';

const auth = vi.hoisted(() => ({
  isSystemAdmin: false,
  user: { permissions: ['EXERCISE_EDIT'] as string[] } as { permissions: string[] } | null,
}));

vi.mock('../../../../app/providers/AuthProvider', () => ({
  useOptionalAuthState: () => auth,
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
      promise: Promise.resolve({ numPages: 1, getPage: async () => ({}) }),
      destroy: async () => {},
    })),
  },
  Document: () => null,
  Page: () => null,
}));

vi.mock('../../../pdf-form/components/PdfViewer', () => ({
  PdfViewer: () => <div data-testid="viewer-mock" />,
}));

const mockedDocs = vi.mocked(usePdfExerciseDocuments);
const mockedDownload = vi.mocked(pdfExerciseDocumentApi.downloadFile);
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

function renderCard(): ReturnType<typeof render> {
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
  return render(el);
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.isSystemAdmin = false;
  auth.user = { permissions: ['EXERCISE_EDIT'] };
  mockedDocs.mockReturnValue({ data: [documentDto()], isLoading: false, error: null } as never);
  mockedDownload.mockResolvedValue(
    new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]).buffer as never,
  );
  mockedTextLayer.mockResolvedValue({ pages: [] } as never);
});

describe('InteractivePdfCard — /api/detect-text permission gate (E6)', () => {
  it('author with EXERCISE_EDIT fetches text layer; switching to STUDENT preview does not issue another request', async () => {
    renderCard();
    await waitFor(() => expect(mockedTextLayer).toHaveBeenCalledTimes(1));
    await screen.findByTestId('viewer-mock');
    fireEvent.click(screen.getByRole('button', { name: 'Ученик' }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mockedTextLayer).toHaveBeenCalledTimes(1);
  });

  it('without EXERCISE_EDIT never calls /api/detect-text', async () => {
    auth.user = { permissions: ['EXERCISE_VIEW'] };
    renderCard();
    await screen.findByTestId('viewer-mock');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mockedTextLayer).not.toHaveBeenCalled();
  });
});
