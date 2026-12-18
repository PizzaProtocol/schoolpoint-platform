import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { DividerNode } from '../../components/DividerNode';
import { BlockMeasurementProvider } from '../../components/BlockMeasurementContext';
import { createDividerBlock, createImageBlock, createTextBlock } from '../../model/adapters';
import { useEditorStore } from '../../model/editorStore';
import { usePdfPanelStore } from '../../model/pdfPanelStore';
import type { EditorDocument, LessonBlock } from '../../model/types';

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

function dividerBlock(x: number, y: number): LessonBlock {
  return { ...createDividerBlock(), position: { x, y } };
}

function nodeElement(blockId: string): ReactNode {
  return (
    <DividerNode
      id={blockId}
      data={{ kind: 'divider', blockId } as never}
      selected={false}
      type="divider"
      zIndex={0}
      positionAbsoluteX={0}
      positionAbsoluteY={0}
      dragging={false}
      draggable={false}
      selectable={false}
      deletable={false}
      isConnectable={false}
      width={600}
      height={49}
      sourcePosition={undefined as never}
      targetPosition={undefined as never}
      dragHandle={undefined}
      parentId={undefined}
    />
  );
}

function renderNode(blockId: string, heights: Record<string, number>) {
  return render(
    <BlockMeasurementProvider
      value={{
        measure: (id) => {
          const height = heights[id];
          return height == null ? undefined : { width: 600, height };
        },
        isCanvasBlock: () => true,
      }}
    >
      {nodeElement(blockId)}
    </BlockMeasurementProvider>,
  );
}

beforeEach(() => {
  useEditorStore.getState().reset();
  usePdfPanelStore.setState({ expandedBlockId: null, isCollapsed: false });
});

afterEach(() => {
  useEditorStore.getState().reset();
});

describe('DividerNode — move controls', () => {
  it('enables «↑» and docks the divider strictly under the previous block', () => {
    const top = textBlock('Top', 40, 0);
    const divider = dividerBlock(40, 900);
    const bottom = textBlock('Bottom', 40, 1200);
    useEditorStore.getState().setDocument(docWith([top, divider, bottom]), { force: true });
    renderNode(divider.id, { [top.id]: 100, [divider.id]: 1, [bottom.id]: 80 });

    const up = screen.getByRole('button', { name: 'Переместить выше' });
    expect(up).toBeEnabled();
    fireEvent.click(up);

    const blocks = useEditorStore.getState().document.blocks;
    // Array order untouched.
    expect(blocks.map((block) => block.id)).toEqual([top.id, divider.id, bottom.id]);
    expect(blocks[0]).toBe(top);
    // Divider under Top with exactly STACK_GAP: 0 + 100 + 16 = 116.
    expect(blocks[1].position).toEqual({ x: 40, y: 116 });
    // Suffix pulled under the divider (49px slot): 116 + 49 + 16 = 181.
    expect(blocks[2].position).toEqual({ x: 40, y: 181 });
  });

  it('disables «↑» when the divider is visually first', () => {
    const divider = dividerBlock(40, 0);
    const below = textBlock('Below', 40, 200);
    useEditorStore.getState().setDocument(docWith([divider, below]), { force: true });
    renderNode(divider.id, { [below.id]: 80 });

    expect(screen.getByRole('button', { name: 'Переместить выше' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Переместить ниже' })).toBeEnabled();
  });

  it('disables «↓» when the divider is visually last', () => {
    const above = textBlock('Above', 40, 0);
    const divider = dividerBlock(40, 116);
    useEditorStore.getState().setDocument(docWith([above, divider]), { force: true });
    renderNode(divider.id, { [above.id]: 100 });

    expect(screen.getByRole('button', { name: 'Переместить выше' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Переместить ниже' })).toBeDisabled();
  });

  it('moves down strictly above the nearest block below', () => {
    const divider = dividerBlock(40, 116);
    const picture = imageBlock(40, 900);
    useEditorStore.getState().setDocument(docWith([divider, picture]), { force: true });
    renderNode(divider.id, { [picture.id]: 400 });

    fireEvent.click(screen.getByRole('button', { name: 'Переместить ниже' }));

    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks.map((block) => block.id)).toEqual([divider.id, picture.id]);
    // Above IMAGE: 900 - 49 - 16 = 835.
    expect(blocks[0].position).toEqual({ x: 40, y: 900 - 49 - 16 });
  });

  it('hides move controls in read-only mode', () => {
    const above = textBlock('Above', 40, 0);
    const divider = dividerBlock(40, 116);
    useEditorStore.getState().setDocument(docWith([above, divider]), { force: true });
    useEditorStore.getState().setReadOnly(true);
    renderNode(divider.id, { [above.id]: 100 });

    expect(screen.queryByRole('button', { name: 'Переместить выше' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Переместить ниже' })).toBeNull();
  });
});
