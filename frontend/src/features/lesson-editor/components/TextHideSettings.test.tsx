import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReactFlowProvider } from '@xyflow/react';
import { TextFormattingToolbar } from './TextFormattingToolbar';
import type { SelectionMarkState } from '../model/textSelection';
import { useEditorStore } from '../model/editorStore';
import { useCanvasToolStore } from '../model/canvasTool';
import { TextNode } from './TextNode';
import type { CanvasNodeData } from '../model/canvasAdapter';
import type { TextBlock, TextBlockData } from '../model/types';

vi.mock('@xyflow/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@xyflow/react')>();
  return {
    ...actual,
    NodeResizeControl: (props: { className?: string }) => (
      <div
        data-testid="text-node-resize"
        className={`react-flow__resize-control ${props.className ?? ''}`}
      />
    ),
  };
});

const NO_MARKS: SelectionMarkState = {
  bold: 'inactive',
  italic: 'inactive',
  underline: 'inactive',
  strikethrough: 'inactive',
  inlineCode: 'inactive',
  textColor: undefined,
  fontSize: undefined,
};

function renderToolbar(extra: Partial<ComponentProps<typeof TextFormattingToolbar>> = {}) {
  const callbacks = {
    onToggleLegacyMark: vi.fn(),
    onSetTextColor: vi.fn(),
    onClearTextColor: vi.fn(),
    onSetFontSize: vi.fn(),
    onClearFontSize: vi.fn(),
    onLinkClick: vi.fn(),
    onPickerOpenChange: vi.fn(),
  };
  render(<TextFormattingToolbar marks={NO_MARKS} {...callbacks} {...extra} />);
  return callbacks;
}

function renderTextNode(blockId: string) {
  return render(
    <ReactFlowProvider>
      <TextNode
        id={blockId}
        data={{ kind: 'text', blockId } as CanvasNodeData}
        selected={false}
        selectable
        deletable
        draggable
        isConnectable={false}
        type="text"
        zIndex={1}
        positionAbsoluteX={0}
        positionAbsoluteY={0}
        dragging={false}
        width={600}
        height={120}
      />
    </ReactFlowProvider>,
  );
}

beforeEach(() => {
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
  useCanvasToolStore.getState().setTool('select');
  useCanvasToolStore.getState().setTemporaryPan(false);
});

describe('TextFormattingToolbar — text hide settings', () => {
  it('offers hide modes and hiddenByDefault controls through the menu', async () => {
    const user = userEvent.setup();
    const onHideModeChange = vi.fn();
    const onHiddenByDefaultChange = vi.fn();
    renderToolbar({
      hideMode: 'none',
      hiddenByDefault: false,
      onHideModeChange,
      onHiddenByDefaultChange,
    });

    await user.click(screen.getByRole('button', { name: 'Скрытие текста' }));
    expect(screen.getByRole('menuitem', { name: 'Не скрывать' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Размытие (блюр)' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Сворачивание' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Скрыт по умолчанию' })).toBeInTheDocument();

    await user.click(screen.getByRole('menuitem', { name: 'Размытие (блюр)' }));
    expect(onHideModeChange).toHaveBeenCalledWith('blur');
    expect(screen.queryByRole('menuitem', { name: 'Размытие (блюр)' })).not.toBeInTheDocument();
  });

  it('enabling hiddenByDefault when mode is none selects blur for predictability', async () => {
    const user = userEvent.setup();
    const onHideModeChange = vi.fn();
    const onHiddenByDefaultChange = vi.fn();
    renderToolbar({
      hideMode: 'none',
      hiddenByDefault: false,
      onHideModeChange,
      onHiddenByDefaultChange,
    });

    await user.click(screen.getByRole('button', { name: 'Скрытие текста' }));
    await user.click(screen.getByRole('menuitem', { name: 'Скрыт по умолчанию' }));

    expect(onHideModeChange).toHaveBeenCalledWith('blur');
    expect(onHiddenByDefaultChange).toHaveBeenCalledWith(true);
  });

  it('selecting "Не скрывать" turns off hiddenByDefault', async () => {
    const user = userEvent.setup();
    const onHideModeChange = vi.fn();
    const onHiddenByDefaultChange = vi.fn();
    renderToolbar({
      hideMode: 'collapse',
      hiddenByDefault: true,
      onHideModeChange,
      onHiddenByDefaultChange,
    });

    await user.click(screen.getByRole('button', { name: 'Скрытие текста' }));
    await user.click(screen.getByRole('menuitem', { name: 'Не скрывать' }));

    expect(onHideModeChange).toHaveBeenCalledWith('none');
    expect(onHiddenByDefaultChange).toHaveBeenCalledWith(false);
  });
});

describe('Text editor — hide settings persist on the TEXT block', () => {
  it('commits mode and hiddenByDefault through the canonical updateBlock pipeline', async () => {
    const user = userEvent.setup();
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    useEditorStore.getState().updateBlockData(id, {
      children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Текст урока' }] }],
    } as TextBlockData);

    const { container } = renderTextNode(id);
    const node = container.querySelector('[data-canvas-block="text"]') as HTMLElement;
    fireEvent.click(node);

    await user.click(screen.getByRole('button', { name: 'Скрытие текста' }));
    await user.click(screen.getByRole('menuitem', { name: 'Размытие (блюр)' }));

    let block = useEditorStore.getState().document.blocks.find((b) => b.id === id) as TextBlock;
    expect(block.data.hideMode).toBe('blur');
    expect(block.data.children).toEqual([
      { type: 'paragraph', children: [{ type: 'text', text: 'Текст урока' }] },
    ]);

    await user.click(screen.getByRole('button', { name: 'Скрытие текста' }));
    await user.click(screen.getByRole('menuitem', { name: 'Сворачивание' }));
    block = useEditorStore.getState().document.blocks.find((b) => b.id === id) as TextBlock;
    expect(block.data.hideMode).toBe('collapse');

    await user.click(screen.getByRole('button', { name: 'Скрытие текста' }));
    await user.click(screen.getByRole('menuitem', { name: 'Скрыт по умолчанию' }));
    block = useEditorStore.getState().document.blocks.find((b) => b.id === id) as TextBlock;
    expect(block.data.hiddenByDefault).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Скрытие текста' }));
    await user.click(screen.getByRole('menuitem', { name: 'Не скрывать' }));
    block = useEditorStore.getState().document.blocks.find((b) => b.id === id) as TextBlock;
    expect(block.data.hideMode).toBe('none');
    expect(block.data.hiddenByDefault).toBe(false);
  });

  it('typing in the text content preserves configured hide settings', async () => {
    const user = userEvent.setup();
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    useEditorStore.getState().updateBlockData(id, {
      children: [{ type: 'paragraph', children: [{ type: 'text', text: 'A' }] }],
      hideMode: 'blur',
      hiddenByDefault: true,
    } as TextBlockData);

    const { container } = renderTextNode(id);
    const node = container.querySelector('[data-canvas-block="text"]') as HTMLElement;
    fireEvent.click(node);
    const editable = container.querySelector('[contenteditable="true"]') as HTMLElement;
    editable.focus();
    await user.keyboard('B');

    const block = useEditorStore.getState().document.blocks.find((b) => b.id === id) as TextBlock;
    expect(block.data.hideMode).toBe('blur');
    expect(block.data.hiddenByDefault).toBe(true);
  });
});
