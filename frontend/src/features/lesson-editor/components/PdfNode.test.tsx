import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { NodeProps, Node } from '@xyflow/react';
import { PdfNode } from './PdfNode';
import { createPdfBlock } from '../model/adapters';
import { useEditorStore } from '../model/editorStore';
import type { CanvasNodeData } from '../model/canvasAdapter';
import { LessonEditorContext } from './LessonEditorContext';
import type { LessonEditorContextValue } from './LessonEditorContext';
import type { PdfBlock } from '../model/types';

vi.mock('../hooks/useLessonAsset', () => ({
  useLessonAssetUpload: () => ({
    mutate: vi.fn(),
    mutateAsync: vi.fn(),
    isPending: false,
    isError: false,
  }),
  // LessonPdfHost downloads bytes through the shared cache; the document
  // loader itself stays mocked below, so bytes never reach pdf.js here.
  downloadAssetBufferShared: () => Promise.resolve(new ArrayBuffer(8)),
}));

vi.mock('../../pdf-form/api/textLayerClient', () => ({
  fetchTextLayer: () => Promise.resolve({ pages: [] }),
}));

// The node hosts the real editor: keep the document loader inert here (its
// lifecycle has its own suite) — this file pins only the interaction zones.
vi.mock('../../pdf-form/hooks/usePdfDocument', () => ({
  usePdfDocument: () => ({
    pdf: null,
    isLoading: false,
    error: null,
    numPages: 0,
    fields: [],
    diagnostics: null,
    fingerprint: null,
    loadDocument: vi.fn(),
    resetDocument: vi.fn(),
  }),
}));

const CONTEXT_VALUE: LessonEditorContextValue = {
  topicId: 1,
  lessonId: 7,
  lessonTitle: 'Test lesson',
  readOnly: false,
  disabled: false,
  canEdit: true,
  canPublish: true,
  canArchive: true,
  canRestore: true,
  canUnpublish: true,
};

function committedBlock(): PdfBlock {
  const shell = createPdfBlock();
  return {
    ...shell,
    data: { ...shell.data, assetId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', title: 'lecture.pdf' },
  };
}

function renderNode(block: PdfBlock) {
  const props = {
    id: block.id,
    data: { kind: 'pdf', blockId: block.id },
  } as unknown as NodeProps<Node<CanvasNodeData>>;
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <LessonEditorContext.Provider value={CONTEXT_VALUE}>
        <PdfNode {...props} />
      </LessonEditorContext.Provider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  useEditorStore.getState().reset();
});

describe('PdfNode interaction contract (Phase 4 close-out)', () => {
  it('top delete button carries nodrag nopan (never starts a node drag)', () => {
    const block = committedBlock();
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [block] });
    const { container } = renderNode(block);

    const button = container.querySelector('.block-delete-button') as HTMLElement | null;
    expect(button).not.toBeNull();
    expect(button!.className).toMatch(/nodrag/);
    expect(button!.className).toMatch(/nopan/);
  });

  it('node content stays draggable: editor content has no nodrag/nopan', () => {
    const block = committedBlock();
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [block] });
    renderNode(block);

    const content = screen.getByTestId('pdf-content');
    expect(content.className).not.toMatch(/nodrag/);
    expect(content.className).not.toMatch(/nopan/);
  });

  it('node renders the block and stays selectable via the store', () => {
    const block = committedBlock();
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [block] });
    const { container } = renderNode(block);

    expect(container.querySelector('[data-block-id]')).not.toBeNull();
    expect(screen.getByText('lecture.pdf')).toBeInTheDocument();
  });
});
