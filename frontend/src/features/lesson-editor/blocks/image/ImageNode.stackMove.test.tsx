import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { ImageNode } from '../../components/ImageNode';
import { BlockMeasurementProvider } from '../../components/BlockMeasurementContext';
import { createDividerBlock, createImageBlock, createTextBlock } from '../../model/adapters';
import { useEditorStore } from '../../model/editorStore';
import { usePdfPanelStore } from '../../model/pdfPanelStore';
import { lessonDocumentApi } from '../../api/lessonDocumentApi';
import type { EditorDocument, LessonBlock } from '../../model/types';

/**
 * «Переместить выше» arrow on the ordinary canvas IMAGE node.
 *
 * Document array order is the single source of truth: the picture swaps one
 * slot with its previous canvas neighbour and all y coordinates are re-stacked
 * from the new order (preserving x/width/height, no overlaps). The down
 * control on the node is intentionally absent.
 *
 * The node reads the live rendered heights through the canvas measurement
 * context (the same source «Переместить наверх» uses), so the test supplies a
 * deterministic size map: TEXT 100/80, IMAGE 400.
 */

vi.mock('@xyflow/react', () => ({
  useReactFlow: () => ({ getZoom: () => 1, getViewport: () => ({ x: 0, y: 0, zoom: 1 }) }),
}));

vi.mock('../../api/lessonDocumentApi', () => ({
  lessonDocumentApi: {
    uploadAsset: vi.fn(),
    downloadAsset: vi.fn(),
  },
}));

function docWith(blocks: LessonBlock[]): EditorDocument {
  return { schemaVersion: 1, blocks };
}

function textBlock(text: string, x: number, y: number): LessonBlock {
  return {
    ...createTextBlock([{ type: 'paragraph', children: [{ type: 'text', text }] }]),
    position: { x, y },
  };
}

function imageBlock(x: number, y: number): LessonBlock {
  return {
    ...createImageBlock(),
    data: { assetId: 'asset-1', width: 400 },
    position: { x, y },
  };
}

function nodeElement(blockId: string): ReactNode {
  return (
    <ImageNode
      id={blockId}
      data={{ kind: 'image', blockId } as never}
      selected={false}
      type="image"
      zIndex={0}
      positionAbsoluteX={0}
      positionAbsoluteY={0}
      dragging={false}
      draggable={false}
      selectable={false}
      deletable={false}
      isConnectable={false}
      width={0}
      height={0}
      sourcePosition={undefined as never}
      targetPosition={undefined as never}
      dragHandle={undefined}
      parentId={undefined}
    />
  );
}

function renderNode(blockId: string, heights: Record<string, number>) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <BlockMeasurementProvider
        value={{
          measure: (id) => {
            const height = heights[id];
            return height == null ? undefined : { width: 400, height };
          },
          isCanvasBlock: () => true,
        }}
      >
        {nodeElement(blockId)}
      </BlockMeasurementProvider>
    </QueryClientProvider>,
  );
}

let text1: LessonBlock;
let text2: LessonBlock;
let image: LessonBlock;

beforeEach(() => {
  useEditorStore.getState().reset();
  usePdfPanelStore.setState({ expandedBlockId: null, isCollapsed: false });
  // The authenticated download never settles in this suite: the arrows are
  // rendered from selection/asset state, not from the decoded bitmap.
  vi.mocked(lessonDocumentApi.downloadAsset).mockReturnValue(new Promise(() => {}));
  text1 = textBlock('A', 40, 0);
  text2 = textBlock('B', 60, 900);
  image = imageBlock(80, 1500);
  useEditorStore.getState().setDocument(docWith([text1, text2, image]));
  useEditorStore.getState().selectBlock(image.id);
});

afterEach(() => {
  vi.mocked(lessonDocumentApi.downloadAsset).mockReset();
});

describe('ImageNode — «Переместить выше» (position-only dock, no down control)', () => {
  it('up: docks the IMAGE under the previous block without reordering the array', () => {
    renderNode(image.id, { [text1.id]: 100, [text2.id]: 80, [image.id]: 400 });

    fireEvent.click(screen.getByRole('button', { name: 'Переместить выше' }));

    const state = useEditorStore.getState();
    // Array order unchanged — IMAGE stays after text2.
    expect(state.document.blocks.map((block) => block.id)).toEqual([
      text1.id,
      text2.id,
      image.id,
    ]);
    // Docked under TEXT2 (nearest content block above by y) and aligned to
    // its column (x=60): 900 + 80 + 16 = 996.
    expect(state.document.blocks[0].position).toEqual({ x: 40, y: 0 });
    expect(state.document.blocks[1].position).toEqual({ x: 60, y: 900 });
    expect(state.document.blocks[2].position).toEqual({ x: 60, y: 900 + 80 + 16 });
    // IMAGE moved up from y=1500 to y=996, not to y=0.
    expect(state.document.blocks[2].position.y).toBeLessThan(1500);
    expect(state.document.blocks[2].position.y).not.toBe(0);
  });

  it('up under a divider is enabled, docks strictly under the divider, keeps divider slot', () => {
    const topText = textBlock('Top', 40, 0);
    const divider = { ...createDividerBlock(), position: { x: 40, y: 116 } };
    const picture = imageBlock(40, 900);
    useEditorStore.getState().setDocument(docWith([topText, divider, picture]), { force: true });
    useEditorStore.getState().selectBlock(picture.id);
    renderNode(picture.id, {
      [topText.id]: 100,
      // Stale measured height must not change the divider footprint.
      [divider.id]: 1,
      [picture.id]: 400,
    });

    const up = screen.getByRole('button', { name: 'Переместить выше' });
    expect(up).toBeEnabled();
    fireEvent.click(up);

    const blocks = useEditorStore.getState().document.blocks;
    // Array order unchanged — divider stays at index 1, picture stays after it.
    expect(blocks.map((block) => block.id)).toEqual([topText.id, divider.id, picture.id]);
    expect(blocks[1].type).toBe('DIVIDER');
    // Divider keeps its own position.
    expect(blocks[1].position).toEqual({ x: 40, y: 116 });
    // Picture docks strictly UNDER the divider: 116 + 49 + 16 = 181.
    // It must never overlap the divider (the divider height is fixed and
    // ignores the stale measured height of 1 above).
    expect(blocks[2].position).toEqual({ x: 40, y: 116 + 49 + 16 });
    expect(blocks[2].position.y).toBeGreaterThan(blocks[1].position.y + 49);
    // x is preserved — not forced to 0.
    expect(blocks[2].position.x).toBe(40);
  });

  it('renders only the up control — no «Переместить ниже» button', () => {
    const { container } = renderNode(image.id, { [text1.id]: 100, [text2.id]: 80, [image.id]: 400 });

    expect(screen.getByRole('button', { name: 'Переместить выше' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Переместить ниже' })).toBeNull();
    const containerEl = container.querySelector('[data-image-move-control="true"]');
    expect(containerEl).not.toBeNull();
    expect(containerEl!.querySelectorAll('button')).toHaveLength(1);
  });

  it('up is enabled when IMAGE is first in the array but visually below content (y wins)', () => {
    const topText = textBlock('Top', 40, 0);
    const midText = textBlock('Mid', 60, 900);
    const firstImage = imageBlock(80, 1500);
    useEditorStore.getState().setDocument(docWith([firstImage, topText, midText]), { force: true });
    useEditorStore.getState().selectBlock(firstImage.id);
    renderNode(firstImage.id, { [topText.id]: 100, [midText.id]: 80, [firstImage.id]: 400 });

    expect(screen.getByRole('button', { name: 'Переместить выше' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Переместить ниже' })).toBeNull();
  });

  it('click up on an array-first but visually-last block docks under nearest visual content neighbour', () => {
    const topText = textBlock('Top', 40, 0);
    const midText = textBlock('Mid', 60, 900);
    const firstImage = imageBlock(80, 1500);
    useEditorStore.getState().setDocument(docWith([firstImage, topText, midText]), { force: true });
    useEditorStore.getState().selectBlock(firstImage.id);
    renderNode(firstImage.id, { [topText.id]: 100, [midText.id]: 80, [firstImage.id]: 400 });

    fireEvent.click(screen.getByRole('button', { name: 'Переместить выше' }));

    const state = useEditorStore.getState();
    // Array order unchanged — IMAGE stays first in the array.
    expect(state.document.blocks.map((block) => block.id)).toEqual([
      firstImage.id,
      topText.id,
      midText.id,
    ]);
    // Docked under MidText (nearest content block above by y, not topText)
    // and aligned to MidText's column (x=60):
    // MidText.y(900) + MidText.height(80) + STACK_GAP(16) = 996.
    expect(state.document.blocks[0].position).toEqual({ x: 60, y: 900 + 80 + 16 });
    // IMAGE moved up from y=1500 to y=996, not to y=0.
    expect(state.document.blocks[0].position.y).toBeLessThan(1500);
    expect(state.document.blocks[0].position.y).not.toBe(0);
    // x joins the neighbour column (60), not its old 80.
    expect(state.document.blocks[0].position.x).toBe(60);
  });

  it('up is disabled when IMAGE is visually first (above every other block)', () => {
    const firstImage = imageBlock(80, 0);
    const belowText = textBlock('Below', 40, 400);
    useEditorStore.getState().setDocument(docWith([firstImage, belowText]), { force: true });
    useEditorStore.getState().selectBlock(firstImage.id);
    renderNode(firstImage.id, { [firstImage.id]: 400, [belowText.id]: 100 });

    expect(screen.getByRole('button', { name: 'Переместить выше' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Переместить ниже' })).toBeNull();
  });

  it('up is disabled when the only block above is pinned AUDIO', () => {
    const pinnedAudio: LessonBlock = {
      id: 'pinned-audio-1',
      type: 'AUDIO',
      version: 1,
      position: { x: 0, y: 0 },
      data: { assetId: 'audio-1', pinned: true },
    } as unknown as LessonBlock;
    const belowImage = imageBlock(80, 500);
    useEditorStore.getState().setDocument(docWith([pinnedAudio, belowImage]), { force: true });
    useEditorStore.getState().selectBlock(belowImage.id);
    renderNode(belowImage.id, { [belowImage.id]: 400 });

    expect(screen.getByRole('button', { name: 'Переместить выше' })).toBeDisabled();
  });
});
