import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { Node, NodeProps } from '@xyflow/react';
import { ReactFlowProvider } from '@xyflow/react';

import { PdfNode } from './PdfNode';
import { LessonEditorContext } from './LessonEditorContext';
import type { LessonEditorContextValue } from './LessonEditorContext';
import { useLessonAssetUpload } from '../hooks/useLessonAsset';
import { useEditorStore } from '../model/editorStore';
import { usePdfPanelStore } from '../model/pdfPanelStore';
import type { CanvasNodeData } from '../model/canvasAdapter';

/**
 * PDF canvas node across panel states (collapsed-inline contract).
 *
 * - Neutral: ordinary visible node (asset-less shell → upload dropzone).
 * - Docked (expanded, not collapsed): node hidden (`display: none`,
 *   `aria-hidden`), editor stays mounted for the dock portal.
 * - Collapsed-inline (expanded + collapsed): dock unmounted — the node
 *   renders as an ordinary VISIBLE compact block (tight in-chain
 *   adjacency), no hidden camouflage. The viewer runtime parks invisibly
 *   via the transplant fallback (covered by `pdfPortalTransplant`).
 *
 * Asset-less shells are used so `LessonPdfHost` (download machinery) never
 * mounts — visibility gating is pure presentation.
 */

vi.mock('../hooks/useLessonAsset', () => ({
  useLessonAssetUpload: vi.fn(() => ({ mutate: vi.fn(), isPending: false, isError: false })),
}));

function contextValue(): LessonEditorContextValue {
  return {
    topicId: 1,
    lessonId: 7,
    lessonTitle: 'Lesson',
    readOnly: false,
    disabled: false,
    canEdit: true,
    canPublish: false,
    canArchive: false,
    canRestore: false,
    canUnpublish: false,
  };
}

function insertPdfShell(): string {
  const id = useEditorStore.getState().insertBlockAt('PDF', useEditorStore.getState().document.blocks.length)!;
  return id;
}

function nodeProps(blockId: string): NodeProps<Node<CanvasNodeData>> {
  return {
    id: blockId,
    data: { kind: 'pdf', blockId },
  } as unknown as NodeProps<Node<CanvasNodeData>>;
}

function renderNode(blockId: string) {
  return render(
    <LessonEditorContext.Provider value={contextValue()}>
      {/* Resize handles require the Flow store (fresh inserts are selected). */}
      <ReactFlowProvider>
        <PdfNode {...nodeProps(blockId)} />
      </ReactFlowProvider>
    </LessonEditorContext.Provider>,
  );
}

beforeEach(() => {
  cleanup();
  localStorage.clear();
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
  usePdfPanelStore.getState().close();
  vi.mocked(useLessonAssetUpload).mockReturnValue({
    mutate: vi.fn(),
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useLessonAssetUpload>);
});

describe('PdfNode collapsed-inline visibility', () => {
  it('neutral: visible node with the upload dropzone, no hidden camouflage', () => {
    const id = insertPdfShell();
    const { container } = renderNode(id);
    expect(screen.getByText('Загрузить PDF')).toBeInTheDocument();
    expect(container.querySelector('[data-block-id][aria-hidden="true"]')).toBeNull();
  });

  it('docked: node hidden with display:none while the editor stays mounted', () => {
    const id = insertPdfShell();
    const { container } = renderNode(id);
    act(() => {
      usePdfPanelStore.getState().open(id);
      usePdfPanelStore.getState().setMaximized(true);
    });
    const hidden = container.querySelector('[data-block-id][aria-hidden="true"]') as HTMLElement | null;
    expect(hidden).not.toBeNull();
    expect(hidden).toHaveStyle({ display: 'none' });
  });

  it('collapsed-inline: ordinary visible compact node, dock states aside', () => {
    const id = insertPdfShell();
    const { container } = renderNode(id);
    act(() => {
      usePdfPanelStore.getState().open(id);
      usePdfPanelStore.getState().collapsePanel();
    });
    // No hidden camouflage: the block is a regular visible canvas node,
    // so it keeps its tight in-chain position right below its neighbours.
    expect(container.querySelector('[data-block-id][aria-hidden="true"]')).toBeNull();
    expect(screen.getByText('Загрузить PDF')).toBeInTheDocument();
    // …while the panel store still remembers the expansion (expandPanel
    // restores the dock without touching the document).
    expect(usePdfPanelStore.getState().expandedBlockId).toBe(id);
  });
});
