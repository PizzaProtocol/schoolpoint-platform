/**
 * Real-render coverage for InteractivePdfCard mode-based toolbar.
 *
 * The card owns the toolbar wiring inline (activeTool / showFieldTools /
 * showAnnotationTools per mode), so unit tests of FormEditorToolbar alone
 * cannot catch a regression here. These tests mount the real card (pinned
 * workspace, viewer stubbed) and assert the toolbar rebuilds on tab switch:
 * DESIGN owns field creation, FILL/VIEW hide it.
 */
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
    pdfExerciseDocumentApi: { ...actual.pdfExerciseDocumentApi, downloadFile: vi.fn() },
  };
});

vi.mock('../../../pdf-form/api/textLayerClient', () => ({
  fetchTextLayer: vi.fn(),
}));

// No canvas/pdf.js in jsdom: resolve a minimal proxy, stub the viewer.
// The toolbar under test renders above the viewer and is unaffected.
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
  PdfViewer: () => null,
}));

const mockedDocs = vi.mocked(usePdfExerciseDocuments);
const mockedDownload = vi.mocked(pdfExerciseDocumentApi.downloadFile);
const mockedTextLayer = vi.mocked(fetchTextLayer);

function documentDto(): PdfExerciseDocumentDto {
  return {
    id: 'doc-pdf-1',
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
  return {
    id: 'b10',
    type: 'question_reference',
    data: { questionId: 10 },
  } as unknown as QuestionReferenceBlock;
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
  mockedDocs.mockReturnValue({
    data: [documentDto()],
    isLoading: false,
    error: null,
  } as never);
  // ≥5 bytes starting with %PDF- (see InteractivePdfCard pdf-header guard).
  mockedDownload.mockResolvedValue(
    new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]).buffer as never,
  );
  mockedTextLayer.mockResolvedValue(null as never);
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** Toolbar is mounted once the pinned workspace loads (initial mode VIEW). */
async function renderInView(): Promise<void> {
  renderCard();
  await screen.findByRole('button', { name: 'Просмотр' });
  await waitFor(() => {
    expect(screen.getByRole('button', { name: 'Просмотр' })).toHaveAttribute('aria-pressed', 'true');
  });
}

describe('InteractivePdfCard — mode-based toolbar', () => {
  it('VIEW keeps quick Т (and hides + Поле/design/drawing tools) plus modes + zoom', async () => {
    await renderInView();
    expect(screen.getByTestId('pdf-text-tool-button')).toBeInTheDocument();
    expect(screen.queryByTestId('pdf-add-field-tool')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Флажок' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Выбор' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Карандаш' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Заполнить' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Дизайн' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Увеличить' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Уменьшить' })).toBeInTheDocument();
  });

  it('FILL shows quick Т and + Поле, hides DESIGN field tools/drawing tools', async () => {
    await renderInView();
    fireEvent.click(screen.getByRole('button', { name: 'Заполнить' }));
    expect(screen.getByTestId('pdf-text-tool-button')).toBeInTheDocument();
    expect(screen.getByTestId('pdf-add-field-tool')).toBeInTheDocument();
    // The whole creation segment (Выбор/Текст/Флажок) is a DESIGN-only tool.
    expect(screen.queryByTestId('image-design-toolbar')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Выбор' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Флажок' })).toBeNull();
    // Drawing tools are hidden in FILL (only active in DESIGN with active tool).
    expect(screen.queryByRole('button', { name: 'Карандаш' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Увеличить' })).toBeInTheDocument();
  });

  it('DESIGN shows quick Т + Поле and field creation (Флажок disabled for PDF), hides drawing tools', async () => {
    await renderInView();
    fireEvent.click(screen.getByRole('button', { name: 'Дизайн' }));
    expect(await screen.findByRole('button', { name: 'Выбор' })).toBeInTheDocument();
    expect(screen.getByTestId('pdf-text-tool-button')).toBeInTheDocument();
    expect(screen.getByTestId('pdf-add-field-tool')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Флажок' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Карандаш' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ластик' })).toBeNull();
  });

  it('switching back to FILL hides DESIGN field tools again, keeps quick tools', async () => {
    await renderInView();
    fireEvent.click(screen.getByRole('button', { name: 'Дизайн' }));
    expect(await screen.findByRole('button', { name: 'Выбор' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Заполнить' }));
    expect(screen.queryByTestId('image-design-toolbar')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Флажок' })).toBeNull();
    expect(screen.getByTestId('pdf-text-tool-button')).toBeInTheDocument();
    expect(screen.getByTestId('pdf-add-field-tool')).toBeInTheDocument();
  });
});
