import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { act } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { LessonPdfHost } from './LessonPdfHost';
import { createPdfBlock } from '../../model/adapters';
import { useEditorStore } from '../../model/editorStore';
import { usePdfPanelStore } from '../../model/pdfPanelStore';
import type { PdfBlock } from '../../model/types';

/**
 * Closed-PDF compact contract (`LessonPdfHost`).
 *
 * A never-expanded (closed) committed block renders NO viewer: the canvas
 * node stays a compact strip (placeholder + controls), so it can never
 * overlap its neighbours. The viewer parks invisibly in the permanently
 * hidden inline anchor — closed AND collapsed alike (the same parked
 * mode) — keeping its full runtime without remount or re-download.
 *
 * The real `PdfEditorCore` (wavesurfer-scale weight: pdf.js raster,
 * history, layers) is stubbed out; `usePdfDocument` reports a loaded
 * proxy so the host takes the viewer branch. Download bytes never move.
 */

vi.mock('../../../pdf-form/components/PdfEditorCore', () => ({
  PdfEditorCore: () => <div data-testid="stub-editor-core" />,
}));

vi.mock('../../../pdf-form/hooks/usePdfDocument', () => ({
  usePdfDocument: () => ({
    pdf: { numPages: 3 },
    isLoading: false,
    error: null,
    numPages: 3,
    loadDocument: vi.fn(),
    resetDocument: vi.fn(),
  }),
}));

vi.mock('../../hooks/useLessonAsset', () => ({
  downloadAssetBufferShared: () => Promise.resolve(new ArrayBuffer(8)),
  useLessonAssetUpload: () => ({ mutateAsync: vi.fn() }),
}));

vi.mock('../../components/LessonEditorContext', () => ({
  useLessonEditorContext: () => ({ lessonId: 1 }),
}));

vi.mock('../../../pdf-form/api/textLayerClient', () => ({
  fetchTextLayer: () => Promise.resolve({ pages: [] }),
}));

const ASSET_UUID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

function committedBlock(): PdfBlock {
  const shell = createPdfBlock();
  return {
    ...shell,
    data: { ...shell.data, assetId: ASSET_UUID, title: 'lecture.pdf' },
  };
}

function inlineAnchor(): HTMLElement | null {
  return document.querySelector('[data-testid="lesson-pdf-inline-target"]') as HTMLElement | null;
}

function renderHost(block: PdfBlock, readOnly: boolean) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <LessonPdfHost block={block} readOnly={readOnly} />
    </QueryClientProvider>,
  );
}

function viewerInsideHiddenInline(): boolean {
  const stub = screen.queryByTestId('stub-editor-core');
  const anchor = inlineAnchor();
  if (stub == null || anchor == null) return false;
  return anchor.contains(stub) && getComputedStyle(anchor).display === 'none';
}

beforeEach(() => {
  cleanup();
  localStorage.clear();
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
  usePdfPanelStore.getState().close();
  const block = committedBlock();
  useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [block] });
});

describe('LessonPdfHost closed-compact parking', () => {
  it('closed: viewer parked invisibly in the hidden inline anchor', async () => {
    const block = useEditorStore.getState().document.blocks[0] as PdfBlock;
    renderHost(block, false);
    await waitFor(() => expect(screen.getByTestId('stub-editor-core')).toBeInTheDocument());
    // Mounted (runtime alive, no re-download on expand) but invisible:
    // the anchor is display:none, so the canvas node measures compact.
    expect(viewerInsideHiddenInline()).toBe(true);
    expect(usePdfPanelStore.getState().expandedBlockId).toBeNull();
  });

  it('collapsed: same parking, expansion remembered', async () => {
    const block = useEditorStore.getState().document.blocks[0] as PdfBlock;
    renderHost(block, false);
    await waitFor(() => expect(screen.getByTestId('stub-editor-core')).toBeInTheDocument());
    act(() => {
      usePdfPanelStore.getState().open(block.id);
      usePdfPanelStore.getState().collapsePanel();
    });
    expect(viewerInsideHiddenInline()).toBe(true);
    expect(usePdfPanelStore.getState().expandedBlockId).toBe(block.id);
  });

  it('docked without a bound target falls back to the hidden inline anchor (no crash)', async () => {
    const block = useEditorStore.getState().document.blocks[0] as PdfBlock;
    renderHost(block, false);
    await waitFor(() => expect(screen.getByTestId('stub-editor-core')).toBeInTheDocument());
    // Maximized but no dock mounted (unit harness has no PdfPanelDock):
    // the pre-existing `panelTarget ?? inlineEl` fallback applies.
    act(() => {
      usePdfPanelStore.getState().open(block.id);
      usePdfPanelStore.getState().setMaximized(true);
    });
    expect(viewerInsideHiddenInline()).toBe(true);
  });
});
