import { describe, expect, it, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { HeadingNode } from './HeadingNode';
import { useEditorStore } from '../model/editorStore';
import { useCanvasToolStore } from '../model/canvasTool';
import { documentToPayload, payloadToDocument, createHeadingBlock } from '../model/adapters';
import type { BlockChildNode, EditorDocument, HeadingBlock } from '../model/types';
import { DOCUMENT_SCHEMA_VERSION } from '../model/types';
import type { CanvasNodeData } from '../model/canvasAdapter';

// The resize controls need React Flow context (useStoreApi) — outside a real
// flow they are only MOUNTED when visible (selected / hovered), so the real
// controls would crash the unit render. They are stubbed with a marker div:
// which control renders (corner handle, edge lines, none) is still decided by
// the component under test.
vi.mock('@xyflow/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@xyflow/react')>();
  return {
    ...actual,
    NodeResizeControl: (props: { className?: string }) => (
      <div
        data-testid="heading-node-resize"
        className={`react-flow__resize-control ${props.className ?? ''}`}
      />
    ),
  };
});

beforeEach(() => {
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
  useCanvasToolStore.getState().setTool('select');
  useCanvasToolStore.getState().setTemporaryPan(false);
});

function renderHeadingNode(blockId: string): HTMLElement {
  const { container } = render(
    <HeadingNode
      id={blockId}
      data={{ kind: 'heading', blockId } as CanvasNodeData}
      selected={false}
      selectable
      deletable
      draggable
      isConnectable={false}
      type="heading"
      zIndex={1}
      positionAbsoluteX={0}
      positionAbsoluteY={0}
      dragging={false}
    />,
  );
  return container;
}

function nodeBox(container: HTMLElement): HTMLElement {
  const box = container.querySelector('[data-canvas-block="heading"]');
  if (box == null) throw new Error('heading node box not rendered');
  return box as HTMLElement;
}

function editable(container: HTMLElement): HTMLElement {
  const el = container.querySelector('[contenteditable="true"]');
  if (el == null) throw new Error('contenteditable not rendered');
  return el as HTMLElement;
}

function enterEditing(id: string): HTMLElement {
  const container = renderHeadingNode(id);
  fireEvent.doubleClick(nodeBox(container));
  return container;
}

function setChildren(id: string, text: string): void {
  const block = useEditorStore.getState().document.blocks.find((b) => b.id === id);
  if (block == null) throw new Error('block not found');
  useEditorStore
    .getState()
    .updateBlock(id, () => ({
      level: (block.data as { level: number }).level,
      children: [{ type: 'text', text }] as BlockChildNode[],
    }));
}

/** Create a block, put it in the store, then (optionally) fill its children. */
function docWith(block: HeadingBlock, text?: string): void {
  act(() => {
    useEditorStore.getState().setDocument({ schemaVersion: DOCUMENT_SCHEMA_VERSION, blocks: [block] } satisfies EditorDocument);
  });
  if (text != null) setChildren(block.id, text);
}

describe('HeadingNode (canvas HEADING block) — interaction with the existing document model', () => {
  it('adds a HEADING block with the default level via the palette flow', () => {
    useEditorStore.getState().insertBlockAt('HEADING', 0);
    const block = useEditorStore.getState().document.blocks[0];
    expect(block.type).toBe('HEADING');
    expect((block.data as { level: number }).level).toBe(2);
    expect((block.data as { children: unknown[] }).children).toEqual([]);
  });

  it('renders idle as a semantic h1/h2/h3 for levels 1/2/3 without editor chrome', () => {
    for (const [level, tag] of [[1, 'h1'], [2, 'h2'], [3, 'h3']] as const) {
      const block = createHeadingBlock(level);
      docWith(block, `Заголовок ${level}`);
      const container = renderHeadingNode(block.id);
      const el = container.querySelector(tag);
      expect(el).not.toBeNull();
      expect(el?.textContent).toBe(`Заголовок ${level}`);
      // Idle has no «H1»/«Редактировать»/«Готово» chrome
      expect(screen.queryByRole('button', { name: /Заголовок уровня [123]$/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Редактировать' })).not.toBeInTheDocument();
      container.remove();
    }
  });

  it('regression: H4/H5/H6 documents render as-is and round-trip unchanged (never downgraded)', () => {
    for (const level of [4, 5, 6] as const) {
      const block = createHeadingBlock(level);
      docWith(block, `Подраздел ${level}`);
      const container = renderHeadingNode(block.id);
      const el = container.querySelector(`h${level}`);
      expect(el).not.toBeNull();
      expect(el?.textContent).toBe(`Подраздел ${level}`);

      const payload = documentToPayload(useEditorStore.getState().document);
      const restored = payloadToDocument(JSON.parse(JSON.stringify(payload)));
      expect(restored).not.toBeNull();
      expect(restored!.blocks[0].type).toBe('HEADING');
      expect((restored!.blocks[0].data as { level: number }).level).toBe(level);
      container.remove();
    }
  });

  it('editing is entered by double click (focusedBlockId === block.id) and shows the text surface', () => {
    const block = createHeadingBlock(2);
    docWith(block, 'Сложение чисел');
    const container = renderHeadingNode(block.id);
    expect(useEditorStore.getState().focusedBlockId).toBeNull();

    fireEvent.doubleClick(nodeBox(container));
    expect(useEditorStore.getState().focusedBlockId).toBe(block.id);
    expect(editable(container)).not.toBeNull();
  });

  it('typing commits to children (live commit, revision grows)', () => {
    const block = createHeadingBlock(2);
    docWith(block);
    const container = enterEditing(block.id);
    const surface = editable(container);
    const before = useEditorStore.getState().revision;
    fireEvent.input(surface, { target: { innerHTML: '<p>Сложение чисел</p>' } });

    const stored = useEditorStore.getState().document.blocks[0].data as { children: BlockChildNode[] };
    const text = stored.children[0];
    expect(text.type === 'text' && text.text).toBe('Сложение чисел');
    expect(useEditorStore.getState().revision).toBeGreaterThan(before);
  });

  it('shows the placeholder «Введите заголовок» in the editor but never writes it to children', () => {
    const block = createHeadingBlock(2);
    docWith(block);
    const container = enterEditing(block.id);
    const surface = editable(container);
    expect(surface.getAttribute('data-placeholder')).toBe('Введите заголовок');
    expect(
      (useEditorStore.getState().document.blocks[0].data as { children: unknown[] }).children,
    ).toEqual([]);
  });

  it('editing has no formatting toolbar (heading is a plain single line)', () => {
    const block = createHeadingBlock(2);
    docWith(block);
    const container = enterEditing(block.id);
    expect(editable(container)).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Жирный' })).not.toBeInTheDocument();
  });

  it('the level selector switches H1→H2→H3 and commits without touching children', () => {
    const block = createHeadingBlock(1);
    docWith(block, 'Важный заголовок');
    enterEditing(block.id);

    fireEvent.click(screen.getByRole('button', { name: 'Заголовок уровня 2' }));
    expect((useEditorStore.getState().document.blocks[0].data as { level: number }).level).toBe(2);
    fireEvent.click(screen.getByRole('button', { name: 'Заголовок уровня 3' }));
    expect((useEditorStore.getState().document.blocks[0].data as { level: number }).level).toBe(3);
    expect(
      (useEditorStore.getState().document.blocks[0].data as { children: BlockChildNode[] }).children,
    ).toHaveLength(1);
  });

  it('a persisted H4 opens with a read-only level indicator and keeps level 4 until a user change', () => {
    const block = createHeadingBlock(4);
    docWith(block, 'Подраздел');
    enterEditing(block.id);

    expect(
      screen.getByLabelText('Заголовок уровня 4 (не редактируется в этой версии)'),
    ).toBeInTheDocument();
    expect((useEditorStore.getState().document.blocks[0].data as { level: number }).level).toBe(4);

    fireEvent.click(screen.getByRole('button', { name: 'Заголовок уровня 2' }));
    expect((useEditorStore.getState().document.blocks[0].data as { level: number }).level).toBe(2);
  });

  it('Enter finishes the editing session without inserting a line break', () => {
    const block = createHeadingBlock(2);
    docWith(block, 'Одна строка');
    const container = enterEditing(block.id);
    const surface = editable(container);

    fireEvent.keyDown(surface, { key: 'Enter' });
    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    const stored = useEditorStore.getState().document.blocks[0].data as { children: BlockChildNode[] };
    expect(stored.children).toHaveLength(1);
    expect(stored.children[0].type).toBe('text');
  });

  it('a double click on the resize control is a resize gesture, not an edit', () => {
    const block = createHeadingBlock(2);
    docWith(block);
    useEditorStore.getState().selectBlock(block.id);
    const container = renderHeadingNode(block.id);
    const resize = container.querySelector('[data-testid="heading-node-resize"]');
    expect(resize).not.toBeNull();

    fireEvent.doubleClick(resize as HTMLElement);
    expect(useEditorStore.getState().focusedBlockId).toBeNull();
  });

  it('the floating delete button removes the block from the canonical document', () => {
    const block = createHeadingBlock(2);
    docWith(block, 'К удалению');
    const container = renderHeadingNode(block.id);
    fireEvent.click(container.querySelector('[aria-label="Удалить"]') as HTMLElement);
    expect(useEditorStore.getState().document.blocks).toHaveLength(0);
  });

  it('long text wraps inside the node instead of overflowing', () => {
    const block = createHeadingBlock(1);
    docWith(block, 'Очень длинный заголовок, который обязан переноситься, а не выходить за границы узла');
    const container = renderHeadingNode(block.id);
    const inner = container.querySelector('h1, h2, h3, h4, h5, h6')?.parentElement;
    expect(inner).not.toBeUndefined();
    expect(getComputedStyle(inner as HTMLElement).wordBreak).toBe('break-word');
    expect(getComputedStyle(inner as HTMLElement).whiteSpace).toBe('pre-wrap');
  });
});
