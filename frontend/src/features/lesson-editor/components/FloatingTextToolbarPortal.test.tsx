import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TextNode } from './TextNode';
import { useEditorStore } from '../model/editorStore';
import { useCanvasToolStore } from '../model/canvasTool';
import type { CanvasNodeData } from '../model/canvasAdapter';
import type { TextBlockData } from '../model/types';
import { TEXT_TOOLBAR_MENU_Z_INDEX, TEXT_TOOLBAR_Z_INDEX } from './toolbarLayers';

const rf = vi.hoisted(() => ({
  listeners: new Set<(state: unknown, prev: unknown) => void>(),
  subscribeCalls: 0,
}));

vi.mock('@xyflow/react', () => ({
  ReactFlowProvider: ({ children }: { children: ReactNode }) => children,
  useStore: (selector: (state: unknown) => unknown) =>
    selector({ nodeLookup: new Map(), transform: [0, 0, 1] }),
  useStoreApi: () => ({
    getState: () => ({ transform: [0, 0, 1] }),
    subscribe: (listener: (state: unknown, prev: unknown) => void) => {
      rf.subscribeCalls += 1;
      rf.listeners.add(listener);
      return () => {
        rf.listeners.delete(listener);
      };
    },
  }),
  NodeResizeControl: (props: { className?: string }) => (
    <div
      data-testid="text-node-resize"
      className={`react-flow__resize-control ${props.className ?? ''}`}
    />
  ),
  ResizeControlVariant: { Handle: 'handle', Line: 'line' },
}));

const observedElements: Element[] = [];
const OriginalResizeObserver = globalThis.ResizeObserver;

beforeEach(() => {
  observedElements.length = 0;
  rf.listeners.clear();
  rf.subscribeCalls = 0;
  globalThis.ResizeObserver = class ResizeObserver {
    constructor() {}
    observe(target: Element) {
      observedElements.push(target);
    }
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
  useCanvasToolStore.getState().setTool('select');
  useCanvasToolStore.getState().setTemporaryPan(false);
});

afterEach(() => {
  globalThis.ResizeObserver = OriginalResizeObserver;
});

function renderEditableTextNode() {
  const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
  useEditorStore.getState().updateBlockData(id, {
    children: [
      {
        type: 'paragraph',
        children: [{ type: 'text', text: 'Hello world' }],
      },
    ],
  } as TextBlockData);

  const view = render(
    <TextNode
      id={id}
      data={{ kind: 'text', blockId: id } as CanvasNodeData}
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
    />,
  );
  const node = view.container.querySelector('[data-canvas-block="text"]') as HTMLElement;
  fireEvent.click(node);
  return { id, view, node };
}

describe('TextNode floating toolbar — Portaled Popper above the lesson header', () => {
  it('renders the toolbar in document.body (outside the canvas node) with a header-beating z-index', () => {
    const { id, view } = renderEditableTextNode();

    const popper = screen.getByTestId('floating-formatting-toolbar-popper');
    const toolbar = document.querySelector('[data-formatting-toolbar]') as HTMLElement;
    expect(toolbar).not.toBeNull();
    expect(document.body.contains(toolbar)).toBe(true);
    expect(view.container.contains(toolbar)).toBe(false);
    expect(toolbar.closest('[data-canvas-block="text"]')).toBeNull();
    expect(toolbar.getAttribute('data-formatting-toolbar')).not.toBeNull();

    // Above the global fixed AppBar (MUI appBar zIndex = 1100) and the
    // Content Studio / lesson header stack.
    const z = Number(getComputedStyle(popper).zIndex || getComputedStyle(toolbar).zIndex);
    expect(z).toBeGreaterThan(1100);
    expect(z).toBeGreaterThanOrEqual(TEXT_TOOLBAR_Z_INDEX);
    // Editing focus stays on the block.
    expect(useEditorStore.getState().focusedBlockId).toBe(id);
  });

  it('subscribes to React Flow viewport transforms and observes block size changes', () => {
    const { id, view } = renderEditableTextNode();

    const shell = view.container.querySelector('[data-editor-shell]') as HTMLElement;
    expect(shell).not.toBeNull();
    expect(observedElements).toContain(shell);

    // Viewport subscription from TextNode's store adapter is active.
    expect(rf.subscribeCalls).toBeGreaterThan(0);
    expect(rf.listeners.size).toBeGreaterThan(0);

    // Pan/zoom transform listener can run without breaking the toolbar.
    act(() => {
      for (const listener of rf.listeners) {
        listener({ transform: [40, -20, 1.5] }, { transform: [0, 0, 1] });
      }
    });
    expect(screen.getByTestId('floating-formatting-toolbar-popper')).toBeInTheDocument();

    // A same-transform notification is ignored, changed transform triggers sync.
    act(() => {
      for (const listener of rf.listeners) {
        listener({ transform: [40, -20, 1.5] }, { transform: [40, -20, 1.5] });
      }
    });
    expect(useEditorStore.getState().focusedBlockId).toBe(id);

    view.unmount();
    expect(rf.listeners.size).toBe(0);
  });

  it('keeps editor focus and selection when clicking portaled toolbar buttons and popovers', async () => {
    const user = userEvent.setup();
    const { id, view } = renderEditableTextNode();
    const editable = view.container.querySelector('[contenteditable="true"]') as HTMLElement;
    expect(document.activeElement).toBe(editable);

    // Select "world" in the editor so a formatting action has a target.
    const textNode = editable.querySelector('p')?.firstChild as Text | null;
    expect(textNode).not.toBeNull();
    if (textNode != null) {
      const range = document.createRange();
      range.setStart(textNode, 6);
      range.setEnd(textNode, 11);
      const selection = document.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      act(() => {
        document.dispatchEvent(new Event('selectionchange'));
      });
    }

    await user.click(screen.getByRole('button', { name: 'Жирный' }));

    // Bold applied AND the portaled click did not blur/close the editor.
    expect(useEditorStore.getState().focusedBlockId).toBe(id);
    expect(view.container.querySelector('[contenteditable="true"]')).not.toBeNull();
    expect(editable.innerHTML).toContain('<strong>world</strong>');
    expect(document.activeElement).toBe(editable);

    // Open a toolbar popover (color) — its z-index is above the toolbar and
    // closing/applying it keeps the editing session alive.
    await user.click(screen.getByRole('button', { name: 'Цвет текста' }));
    const popover = screen.getByRole('button', { name: 'Цвет #FF0000' }).closest('.MuiPopover-root') as HTMLElement | null;
    expect(popover).not.toBeNull();
    expect(Number(getComputedStyle(popover!).zIndex)).toBeGreaterThanOrEqual(TEXT_TOOLBAR_MENU_Z_INDEX);
    expect(Number(getComputedStyle(popover!).zIndex)).toBeGreaterThan(TEXT_TOOLBAR_Z_INDEX);

    await user.click(screen.getByRole('button', { name: 'Цвет #FF0000' }));
    expect(useEditorStore.getState().focusedBlockId).toBe(id);
    expect(view.container.querySelector('[contenteditable="true"]')).not.toBeNull();
  });

  it('opens the hide-settings menu above the toolbar z-index', async () => {
    const user = userEvent.setup();
    renderEditableTextNode();
    await user.click(screen.getByRole('button', { name: 'Скрытие текста' }));
    const menu = document.querySelector('.MuiPopover-root') as HTMLElement | null;
    expect(menu).not.toBeNull();
    expect(Number(getComputedStyle(menu!).zIndex)).toBeGreaterThanOrEqual(TEXT_TOOLBAR_MENU_Z_INDEX);
    expect(Number(getComputedStyle(menu!).zIndex)).toBeGreaterThan(TEXT_TOOLBAR_Z_INDEX);
  });

  it('keeps the toolbar mounted while a portaled picker/menu is open', async () => {
    const user = userEvent.setup();
    renderEditableTextNode();
    await user.click(screen.getByRole('button', { name: 'Размер шрифта' }));
    expect(screen.getByRole('button', { name: 'Размер 24' })).toBeInTheDocument();
    expect(screen.getByTestId('floating-formatting-toolbar-popper')).toBeInTheDocument();
  });
});
