import { expect, it, beforeEach, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import type { ResizeDragEvent } from '@xyflow/react';
import { StickyNoteNode } from './StickyNoteNode';
import { LessonEditorContext } from '../../components/LessonEditorContext';
import type { LessonEditorContextValue } from '../../components/LessonEditorContext';
import { useEditorStore } from '../../model/editorStore';
import type { StickyNoteBlock } from '../../model/types';
import type { CanvasNodeData } from '../../model/canvasAdapter';

type ResizeParams = { x: number; y: number; width: number; height: number };
const resizeDragEvent = {} as ResizeDragEvent;
type ResizerProps = {
  isVisible: boolean;
  minWidth: number;
  minHeight: number;
  maxWidth: number;
  maxHeight: number;
  lineStyle: Record<string, string | number>;
  handleStyle: Record<string, string | number>;
  handleClassName: string;
  lineClassName: string;
  onResizeStart: () => void;
  onResizeEnd: (event: ResizeDragEvent, params: ResizeParams) => void;
};

const { resizeControlProps } = vi.hoisted(() => ({
  resizeControlProps: { current: null as ResizerProps | null },
}));

const LESSON_CONTEXT: LessonEditorContextValue = {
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

// Mock only NodeResizer from @xyflow/react, preserving all other exports
vi.mock('@xyflow/react', async () => {
  const actual = await vi.importActual<typeof import('@xyflow/react')>('@xyflow/react');
  return {
    ...actual,
    NodeResizer: (props: ResizerProps) => {
      resizeControlProps.current = props;
      return (
        <div
          data-testid="sticky-note-resizer"
          data-visible={props.isVisible}
          data-min-width={props.minWidth}
          data-max-width={props.maxWidth}
          data-min-height={props.minHeight}
          data-max-height={props.maxHeight}
          data-line-style={JSON.stringify(props.lineStyle)}
          data-handle-style={JSON.stringify(props.handleStyle)}
          className="sticky-note-resizer"
        >
          {['top-left', 'top-right', 'bottom-left', 'bottom-right'].map((position) => (
            <div key={position} className={props.handleClassName} data-position={position} />
          ))}
          {['top', 'right', 'bottom', 'left'].map((position) => (
            <div key={position} className={props.lineClassName} data-position={position} />
          ))}
        </div>
      );
    },
  };
});

beforeEach(() => {
  resizeControlProps.current = null;
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
});

function renderStickyNoteNode(blockId: string, selected = false, dragging = false): HTMLElement {
  const { container } = render(
    <LessonEditorContext.Provider value={LESSON_CONTEXT}>
      <ReactFlowProvider>
        <StickyNoteNode
          id={blockId}
          data={{ kind: 'sticky_note', blockId } as CanvasNodeData}
          selected={selected}
          selectable
          deletable
          draggable
          isConnectable={false}
          type="sticky_note"
          positionAbsoluteX={100}
          positionAbsoluteY={100}
          zIndex={1}
          dragging={dragging}
        >
        </StickyNoteNode>
      </ReactFlowProvider>
    </LessonEditorContext.Provider>
  );
  return container;
}

function getBlock(blockId: string): StickyNoteBlock {
  const state = useEditorStore.getState();
  const block = state.document.blocks.find(b => b.id === blockId);
  if (!block || block.type !== 'STICKY_NOTE') {
    throw new Error(`Sticky note block with ID ${blockId} not found`);
  }
  return block as StickyNoteBlock;
}

function getResizeControlProps(position: string): {
  onResizeStart: () => void;
  onResizeEnd: (
    event: ResizeDragEvent,
    params: { x: number; y: number; width: number; height: number }
  ) => void;
} {
  const props = resizeControlProps.current;
  if (!props) {
    throw new Error(`NodeResizer was not rendered for ${position} resize`);
  }
  return props;
}

// ===== RESIZE HANDLER TESTS - Invoke callbacks passed by StickyNoteNode =====

it('resize is hidden when readOnly is true', () => {
  const id = useEditorStore.getState().insertBlockAt('STICKY_NOTE', 0)!;
  useEditorStore.getState().setReadOnly(true);
  const container = renderStickyNoteNode(id, true);
  expect(container.querySelector('.sticky-note-resizer')).toBeNull();
});

it('renders a blue resizer with four corner handles and all four edge lines', () => {
  const id = useEditorStore.getState().insertBlockAt('STICKY_NOTE', 0)!;
  const container = renderStickyNoteNode(id, true);

  const control = container.querySelector('[data-testid="sticky-note-resizer"]');
  expect(control).not.toBeNull();
  expect(control).toHaveAttribute('data-visible', 'true');
  expect(control).toHaveAttribute('data-min-width', '120');
  expect(control).toHaveAttribute('data-min-height', '120');
  expect(control).toHaveAttribute('data-max-width', '1000');
  expect(control).toHaveAttribute('data-max-height', '1000');
  expect(control).toHaveAttribute('data-line-style', JSON.stringify({
    borderColor: '#3B82F6',
    borderWidth: 2,
  }));
  expect(control).toHaveAttribute('data-handle-style', expect.stringContaining('#3B82F6'));
  expect(container.querySelectorAll('.sticky-note-resize-handle')).toHaveLength(4);
  expect(container.querySelectorAll('.sticky-note-resize-line')).toHaveLength(4);
});

it('hides the toolbar and clears text focus while the node is being dragged', () => {
  const id = useEditorStore.getState().insertBlockAt('STICKY_NOTE', 0)!;
  useEditorStore.getState().focusBlock(id);

  const container = renderStickyNoteNode(id, true, true);

  expect(container.querySelector('[data-testid="sticky-note-toolbar"]')).toBeNull();
  expect(useEditorStore.getState().focusedBlockId).toBeNull();
});

it('keeps the toolbar hidden after dragging until the next click', () => {
  const id = useEditorStore.getState().insertBlockAt('STICKY_NOTE', 0)!;
  useEditorStore.getState().focusBlock(id);
  const nodeProps = (dragging: boolean) => (
    <LessonEditorContext.Provider value={LESSON_CONTEXT}>
      <ReactFlowProvider>
        <StickyNoteNode
          id={id}
          data={{ kind: 'sticky_note', blockId: id } as CanvasNodeData}
          selected
          selectable
          deletable
          draggable
          isConnectable={false}
          type="sticky_note"
          positionAbsoluteX={100}
          positionAbsoluteY={100}
          zIndex={1}
          dragging={dragging}
        />
      </ReactFlowProvider>
    </LessonEditorContext.Provider>
  );
  const view = render(nodeProps(true));

  expect(view.container.querySelector('[data-testid="sticky-note-toolbar"]')).toBeNull();
  expect(useEditorStore.getState().focusedBlockId).toBeNull();

  act(() => view.rerender(nodeProps(false)));
  expect(view.container.querySelector('[data-testid="sticky-note-toolbar"]')).toBeNull();

  act(() => {
    view.container.querySelector('[data-block-id]')?.dispatchEvent(
      new MouseEvent('click', { bubbles: true }),
    );
  });
  expect(view.container.querySelector('[data-testid="sticky-note-toolbar"]')).not.toBeNull();
});

it('keeps the toolbar hidden after resizing until the next click', () => {
  const id = useEditorStore.getState().insertBlockAt('STICKY_NOTE', 0)!;
  const container = renderStickyNoteNode(id, true);
  const resizer = getResizeControlProps('bottom-right');

  expect(container.querySelector('[data-testid="sticky-note-toolbar"]')).not.toBeNull();
  act(() => resizer.onResizeStart());
  expect(container.querySelector('[data-testid="sticky-note-toolbar"]')).toBeNull();

  act(() => {
    resizer.onResizeEnd(resizeDragEvent, { x: 0, y: 0, width: 300, height: 300 });
  });
  expect(container.querySelector('[data-testid="sticky-note-toolbar"]')).toBeNull();

  act(() => {
    container.querySelector('[data-block-id]')?.dispatchEvent(
      new MouseEvent('click', { bubbles: true }),
    );
  });
  expect(container.querySelector('[data-testid="sticky-note-toolbar"]')).not.toBeNull();
});

it('resizes only width through the right control and undo reverts in one step', () => {
  const id = useEditorStore.getState().insertBlockAt('STICKY_NOTE', 0)!;
  const block = getBlock(id);
  expect(block.data.width).toBe(220);
  expect(block.data.height).toBe(220);

  renderStickyNoteNode(id, true);
  const { onResizeStart, onResizeEnd } = getResizeControlProps('right');
  onResizeStart();
  onResizeEnd(resizeDragEvent, { width: 400, height: 180, x: 0, y: 0 });

  const currentBlock = getBlock(id);
  expect(currentBlock.data.width).toBe(400);
  expect(currentBlock.data.height).toBe(180);

  useEditorStore.getState().undo();
  const blockAfterUndo = getBlock(id);
  expect(blockAfterUndo.data.width).toBe(220);
  expect(blockAfterUndo.data.height).toBe(220);
});

it('resizes only height through the bottom control and undo reverts in one step', () => {
  const id = useEditorStore.getState().insertBlockAt('STICKY_NOTE', 0)!;
  const block = getBlock(id);
  expect(block.data.width).toBe(220);
  expect(block.data.height).toBe(220);

  renderStickyNoteNode(id, true);
  const { onResizeStart, onResizeEnd } = getResizeControlProps('bottom');
  onResizeStart();
  onResizeEnd(resizeDragEvent, { width: 220, height: 350, x: 0, y: 0 });

  const currentBlock = getBlock(id);
  expect(currentBlock.data.width).toBe(220);
  expect(currentBlock.data.height).toBe(350);

  useEditorStore.getState().undo();
  const blockAfterUndo = getBlock(id);
  expect(blockAfterUndo.data.width).toBe(220);
  expect(blockAfterUndo.data.height).toBe(220);
});

it('rounds and clamps resize values inside the component handler', () => {
  const id = useEditorStore.getState().insertBlockAt('STICKY_NOTE', 0)!;
  renderStickyNoteNode(id, true);

  const { onResizeStart, onResizeEnd } = getResizeControlProps('bottom-right');
  onResizeStart();
  onResizeEnd(resizeDragEvent, { width: 50.4, height: 1500.9, x: 0, y: 0 });

  const block = getBlock(id);
  expect(block.data.width).toBe(120);
  expect(block.data.height).toBe(1000);

  onResizeStart();
  onResizeEnd(resizeDragEvent, { width: 220.6, height: 350.4, x: 0, y: 0 });
  expect(getBlock(id).data.width).toBe(221);
  expect(getBlock(id).data.height).toBe(350);
});

it.each([
  { position: 'bottom-right', targetWidth: 450, targetHeight: 350 },
  { position: 'right', targetWidth: 400, targetHeight: 180 },
  { position: 'bottom', targetWidth: 220, targetHeight: 350 },
])(
  'creates exactly one undo step and supports redo for $position resize control',
  ({ position, targetWidth, targetHeight }) => {
    const id = useEditorStore.getState().insertBlockAt('STICKY_NOTE', 0)!;
    const document = useEditorStore.getState().document;
    useEditorStore.getState().setDocument(document, { force: true });

    const initialBlock = getBlock(id);
    expect(initialBlock.data.width).toBe(220);
    expect(initialBlock.data.height).toBe(220);

    renderStickyNoteNode(id, true);
    const { onResizeStart, onResizeEnd } = getResizeControlProps(position);

    act(() => {
      onResizeStart();
      onResizeEnd(resizeDragEvent, { width: targetWidth, height: targetHeight, x: 0, y: 0 });
    });

    const resizedBlock = getBlock(id);
    expect(resizedBlock.data.width).toBe(targetWidth);
    expect(resizedBlock.data.height).toBe(targetHeight);

    act(() => useEditorStore.getState().undo());
    const blockAfterUndo = getBlock(id);
    expect(blockAfterUndo.data.width).toBe(220);
    expect(blockAfterUndo.data.height).toBe(220);

    act(() => useEditorStore.getState().undo());
    const blockAfterSecondUndo = getBlock(id);
    expect(blockAfterSecondUndo.data.width).toBe(220);
    expect(blockAfterSecondUndo.data.height).toBe(220);

    act(() => useEditorStore.getState().redo());
    const blockAfterRedo = getBlock(id);
    expect(blockAfterRedo.data.width).toBe(targetWidth);
    expect(blockAfterRedo.data.height).toBe(targetHeight);
  }
);

// ===== STRUCTURE TESTS =====

it('renders the resizer controls when selected', () => {
  const id = useEditorStore.getState().insertBlockAt('STICKY_NOTE', 0)!;
  const container = renderStickyNoteNode(id, true);
  const cornerHandles = container.querySelectorAll('.sticky-note-resize-handle');
  const resizeLines = container.querySelectorAll('.sticky-note-resize-line');
  expect(cornerHandles).toHaveLength(4);
  expect(resizeLines.length).toBe(4);
});
