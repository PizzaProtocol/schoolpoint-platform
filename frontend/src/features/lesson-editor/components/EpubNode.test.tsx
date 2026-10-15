import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { Node, NodeProps } from '@xyflow/react';
import { ReactFlowProvider } from '@xyflow/react';

import { EpubNode } from './EpubNode';
import { LessonEditorContext } from './LessonEditorContext';
import type { LessonEditorContextValue } from './LessonEditorContext';
import { useLessonAssetUpload } from '../hooks/useLessonAsset';
import { useEditorStore } from '../model/editorStore';
import { usePdfPanelStore } from '../model/pdfPanelStore';
import type { CanvasNodeData } from '../model/canvasAdapter';

/**
 * PREPARED, NOT RUN (verification scope forbids test execution):
 * `npx vitest run src/features/lesson-editor/components/EpubNode.test.tsx`.
 *
 * EPUB canvas node across unified-panel states (PDF `PdfNodeCollapsed`
 * precedent + kind isolation):
 * - Neutral: ordinary visible node (asset-less shell → upload dropzone).
 * - Docked as EPUB (expanded EPUB, not collapsed): node hidden
 *   (`display: none`, `aria-hidden`), editor stays mounted for the dock
 *   portal.
 * - An open PDF never hides the EPUB node (kind guard).
 * - Collapsed-inline (expanded + collapsed): ordinary VISIBLE compact node.
 *
 * Asset-less shells are used so `LessonEpubHost` (download machinery) never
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

function insertEpubShell(): string {
  return useEditorStore.getState().insertBlockAt('EPUB', useEditorStore.getState().document.blocks.length)!;
}

function nodeProps(blockId: string): NodeProps<Node<CanvasNodeData>> {
  return {
    id: blockId,
    data: { kind: 'epub', blockId },
  } as unknown as NodeProps<Node<CanvasNodeData>>;
}

function renderNode(blockId: string) {
  return render(
    <LessonEditorContext.Provider value={contextValue()}>
      {/* Resize handles require the Flow store (fresh inserts are selected). */}
      <ReactFlowProvider>
        <EpubNode {...nodeProps(blockId)} />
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

describe('EpubNode unified-panel visibility', () => {
  it('neutral: visible node with the upload dropzone, no hidden camouflage', () => {
    const id = insertEpubShell();
    const { container } = renderNode(id);
    expect(screen.getByText('Загрузить EPUB')).toBeInTheDocument();
    expect(container.querySelector('[data-block-id][aria-hidden="true"]')).toBeNull();
  });

  it('docked as EPUB: node hidden with display:none while the editor stays mounted', () => {
    const id = insertEpubShell();
    const { container } = renderNode(id);
    act(() => {
      usePdfPanelStore.getState().open(id, 'EPUB');
      usePdfPanelStore.getState().setMaximized(true);
    });
    const hidden = container.querySelector('[data-block-id][aria-hidden="true"]') as HTMLElement | null;
    expect(hidden).not.toBeNull();
    expect(hidden).toHaveStyle({ display: 'none' });
  });

  it('an open PDF never hides the EPUB node (kind isolation)', () => {
    const epub = insertEpubShell();
    const pdf = useEditorStore.getState().insertBlockAt('PDF', 1)!;
    const { container } = renderNode(epub);
    act(() => {
      usePdfPanelStore.getState().open(pdf);
      usePdfPanelStore.getState().setMaximized(true);
    });
    expect(container.querySelector('[data-block-id][aria-hidden="true"]')).toBeNull();
    expect(screen.getByText('Загрузить EPUB')).toBeInTheDocument();
  });

  it('collapsed-inline: ordinary visible compact node, dock states aside', () => {
    const id = insertEpubShell();
    const { container } = renderNode(id);
    act(() => {
      usePdfPanelStore.getState().open(id, 'EPUB');
      usePdfPanelStore.getState().collapsePanel();
    });
    // No hidden camouflage: the block is a regular visible canvas node,
    // so it keeps its tight in-chain position right below its neighbours.
    expect(container.querySelector('[data-block-id][aria-hidden="true"]')).toBeNull();
    expect(screen.getByText('Загрузить EPUB')).toBeInTheDocument();
    // …while the panel store still remembers the expansion (expandPanel
    // restores the dock without touching the document).
    expect(usePdfPanelStore.getState().expandedBlockId).toBe(id);
    expect(usePdfPanelStore.getState().expandedBlockKind).toBe('EPUB');
  });
});
