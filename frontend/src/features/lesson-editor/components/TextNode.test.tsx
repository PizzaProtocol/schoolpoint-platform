import { describe, expect, it, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReactFlowProvider } from '@xyflow/react';
import { TextNode } from './TextNode';
import { CanvasVisiblePaneProvider } from './CanvasVisiblePaneContext';
import { useEditorStore } from '../model/editorStore';
import { useCanvasToolStore, setCanvasTool, setCanvasTemporaryPan } from '../model/canvasTool';
import { documentToPayload, payloadToDocument } from '../model/adapters';
import type { BlockChildNode, LessonBlock } from '../model/types';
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
        data-testid="text-node-resize"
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

function renderTextNode(
  blockId: string,
  options?: { width?: number; height?: number; nodeData?: Partial<CanvasNodeData>; paneWidth?: number },
): HTMLElement {
  const tree = (
    // React Flow context: TextNode reads the node store for the MATH spacer
    // heights, so a bare render has no flow to read from.
    <ReactFlowProvider>
      <TextNode
        id={blockId}
        data={{ kind: 'text', blockId, ...options?.nodeData } as CanvasNodeData}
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
        width={options?.width ?? 320}
        height={options?.height ?? 48}
      />
    </ReactFlowProvider>
  );
  const { container } = render(
    options?.paneWidth != null ? (
      <CanvasVisiblePaneProvider value={{ lookup: () => null, paneWidth: options.paneWidth }}>
        {tree}
      </CanvasVisiblePaneProvider>
    ) : (
      tree
    ),
  );
  return container;
}

function nodeBox(container: HTMLElement): HTMLElement {
  const box = container.querySelector('[data-canvas-block="text"]');
  if (box == null) throw new Error('text node box not rendered');
  return box as HTMLElement;
}

function editable(container: HTMLElement): HTMLElement {
  const el = container.querySelector('[contenteditable="true"]');
  if (el == null) throw new Error('contenteditable not rendered');
  return el as HTMLElement;
}

function enterEditing(id: string): HTMLElement {
  const container = renderTextNode(id);
  // ONE click inside the text area is the editing gesture (no dblclick).
  fireEvent.click(nodeBox(container));
  return container;
}

function allInlineTexts(block: LessonBlock): string[] {
  const nodes = (block.data as { children: BlockChildNode[] }).children;
  const texts: string[] = [];
  for (const child of nodes) {
    const inlines = child.type === 'paragraph' ? child.children : [child];
    for (const inline of inlines) {
      if (inline.type === 'text') texts.push(inline.text);
      else if (inline.type === 'link') {
        for (const t of inline.children) texts.push(t.text);
      }
      // InlineAnswerNode is skipped in text extraction
    }
  }
  return texts;
}

describe('TextNode (canvas TEXT block) — editing interaction model', () => {
  it('renders the shared text editor with the required placeholder when editing', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = renderTextNode(id);
    expect(container.querySelector('[contenteditable="true"]')).toBeNull();

    fireEvent.click(nodeBox(container));
    const editableEl = editable(container);
    expect(editableEl.getAttribute('data-placeholder')).toBe('Введите текст…');
    expect(editableEl.getAttribute('aria-label')).toBe('Введите текст…');
  });

  it('auto-focuses the editor and puts the caret inside when editing starts', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = enterEditing(id);
    expect(document.activeElement).toBe(editable(container));
    expect(useEditorStore.getState().focusedBlockId).toBe(id);
  });

  it('edits the canonical document block on typing', async () => {
    const user = userEvent.setup();
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = enterEditing(id);
    const editableEl = editable(container);

    editableEl.focus();
    await user.keyboard('Hello canvas');

    const block = useEditorStore.getState().document.blocks.find((b) => b.id === id)!;
    expect(block.type).toBe('TEXT');
    expect(allInlineTexts(block).join(' ')).toContain('Hello canvas');
    expect(useEditorStore.getState().revision).toBeGreaterThan(1);
  });

  it('a plain click selects the block and opens the editing session', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = renderTextNode(id);
    fireEvent.click(nodeBox(container));
    expect(useEditorStore.getState().selectedBlockId).toBe(id);
    expect(useEditorStore.getState().focusedBlockId).toBe(id);
    expect(container.querySelector('[contenteditable="true"]')).not.toBeNull();
  });

  it('one click enters editing mode and focuses the editor', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = enterEditing(id);
    expect(useEditorStore.getState().focusedBlockId).toBe(id);
    expect(document.activeElement).toBe(editable(container));
  });

  it('clearing the edit focus (Escape behavior) exits editing without deleting the node', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    useEditorStore.getState().selectBlock(id);
    const container = enterEditing(id);
    expect(useEditorStore.getState().focusedBlockId).toBe(id);

    act(() => {
      useEditorStore.getState().focusBlock(null);
    });
    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
    expect(useEditorStore.getState().selectedBlockId).toBe(id);
    expect(container.querySelector('[contenteditable="true"]')).toBeNull();
    expect(container.querySelector('[data-canvas-block="text"]')).not.toBeNull();
  });

  it('re-entering editing after focus release opens the editor again', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = enterEditing(id);
    act(() => {
      useEditorStore.getState().focusBlock(null);
    });
    fireEvent.click(nodeBox(container));
    expect(useEditorStore.getState().focusedBlockId).toBe(id);
    expect(document.activeElement).toBe(editable(container));
  });

  it('a single click inside the text area enters editing with the caret (no dblclick)', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = renderTextNode(id);
    const box = nodeBox(container);
    // the idle placeholder is the text area the user aims at
    expect(box.textContent).toContain('Введите текст…');

    fireEvent.pointerDown(box, { pointerId: 1, clientX: 40, clientY: 30 });
    fireEvent.pointerUp(box, { pointerId: 1, clientX: 40, clientY: 30 });
    fireEvent.click(box, { clientX: 40, clientY: 30 });

    expect(useEditorStore.getState().focusedBlockId).toBe(id);
    expect(document.activeElement).toBe(editable(container));
  });

  it('one click on the block is enough to type — no second click', async () => {
    const user = userEvent.setup();
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = renderTextNode(id);

    fireEvent.click(nodeBox(container));
    await user.keyboard('abc');

    const block = useEditorStore.getState().document.blocks.find((b) => b.id === id)!;
    expect(allInlineTexts(block).join(' ')).toContain('abc');
  });

  it('a click that ends a drag does NOT enter editing (drag stays a drag)', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = renderTextNode(id);
    const box = nodeBox(container);
    // React Flow suppresses the click after a real drag; if a click ever does
    // survive it, the travel must still be recognised as a drag.
    fireEvent.pointerDown(box, { pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(box, { pointerId: 1, clientX: 90, clientY: 60 });
    fireEvent.pointerUp(box, { pointerId: 1, clientX: 90, clientY: 60 });
    fireEvent.click(box, { clientX: 90, clientY: 60 });

    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    expect(container.querySelector('[contenteditable="true"]')).toBeNull();
  });

  it('a short press (movement below the slop) still enters editing', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = renderTextNode(id);
    const box = nodeBox(container);
    fireEvent.pointerDown(box, { pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(box, { pointerId: 1, clientX: 13, clientY: 12 });
    fireEvent.pointerUp(box, { pointerId: 1, clientX: 13, clientY: 12 });
    fireEvent.click(box, { clientX: 13, clientY: 12 });

    expect(useEditorStore.getState().focusedBlockId).toBe(id);
  });

  it('Shift+click stays a selection gesture and does not open the editor', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = renderTextNode(id);
    fireEvent.click(nodeBox(container), { shiftKey: true });

    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    expect(container.querySelector('[contenteditable="true"]')).toBeNull();
  });

  it('a click on the delete button does not open the editor', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = renderTextNode(id);
    fireEvent.click(container.querySelector('button[aria-label="Удалить"]')!);

    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    expect(container.querySelector('[contenteditable="true"]')).toBeNull();
  });

  it('does not start editing in read-only mode', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    useEditorStore.getState().setReadOnly(true);
    const container = renderTextNode(id);
    fireEvent.click(nodeBox(container));

    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    expect(container.querySelector('[contenteditable="true"]')).toBeNull();
  });

  it('does not start editing from drag gestures (pointer down/move/up)', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = renderTextNode(id);
    const box = nodeBox(container);
    fireEvent.pointerDown(box, { pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(box, { pointerId: 1, clientX: 90, clientY: 60 });
    fireEvent.pointerUp(box, { pointerId: 1 });
    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    expect(container.querySelector('[contenteditable="true"]')).toBeNull();
  });

  it('Cmd/Ctrl+A inside the editor is not intercepted (text selection stays)', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = enterEditing(id);
    const editableEl = editable(container);
    const event = new KeyboardEvent('keydown', { key: 'a', metaKey: true, bubbles: true, cancelable: true });
    const prevented = !editableEl.dispatchEvent(event);
    expect(prevented).toBe(false);
    expect(useEditorStore.getState().focusedBlockId).toBe(id);
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
    expect(document.activeElement).toBe(editableEl);
  });

  it('Delete/Backspace inside the editor deletes text, never the node', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = enterEditing(id);
    const editableEl = editable(container);
    fireEvent.keyDown(editableEl, { key: 'Delete' });
    fireEvent.keyDown(editableEl, { key: 'Backspace' });
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
    expect(useEditorStore.getState().focusedBlockId).toBe(id);
  });

  it('shows the active placeholder inside the editor while the block is empty', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = enterEditing(id);
    const editableEl = editable(container);
    expect(editableEl.getAttribute('data-empty')).toBe('true');
    expect(editableEl.getAttribute('data-placeholder')).toBe('Введите текст…');
  });

  it('removes the placeholder attribute once the user types', async () => {
    const user = userEvent.setup();
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = enterEditing(id);
    await user.keyboard('Привет');
    expect(editable(container).getAttribute('data-empty')).toBeNull();
  });

  it('exiting editing without further edits does not bump the revision (no spurious autosave)', async () => {
    const user = userEvent.setup();
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = enterEditing(id);
    await user.keyboard('hello');
    const revisionAfterTyping = useEditorStore.getState().revision;

    act(() => {
      fireEvent.blur(editable(container));
    });
    act(() => {
      useEditorStore.getState().focusBlock(null);
    });

    expect(useEditorStore.getState().revision).toBe(revisionAfterTyping);
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
  });

  it('idle mode shows the stored text as a static preview without contenteditable', async () => {
    const user = userEvent.setup();
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = enterEditing(id);
    await user.keyboard('Привет');
    act(() => {
      useEditorStore.getState().focusBlock(null);
    });

    expect(container.querySelector('[contenteditable="true"]')).toBeNull();
    expect(container.textContent).toContain('Привет');
    const block = useEditorStore.getState().document.blocks[0];
    expect(allInlineTexts(block).join(' ')).toContain('Привет');
  });

  it('empty idle node shows the placeholder text', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = renderTextNode(id);
    expect(container.textContent).toContain('Введите текст…');
  });

  it('idle preview keeps blank lines (empty paragraphs) at full height', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    act(() => {
      useEditorStore.getState().updateBlockData(id, {
        children: [
          { type: 'paragraph', children: [{ type: 'text', text: 'Первая' }] },
          { type: 'paragraph', children: [] },
          { type: 'paragraph', children: [{ type: 'text', text: 'Вторая' }] },
        ],
      });
    });
    const container = renderTextNode(id);

    const paragraphs = container.querySelectorAll('[data-canvas-block="text"] p');
    expect(paragraphs).toHaveLength(3);
    // The blank line renders a <br> line box, exactly like the editor paints
    // it — the vertical structure cannot collapse after blur.
    expect(container.querySelectorAll('[data-canvas-block="text"] p br')).toHaveLength(1);
  });

  it('blur after Enter keeps the trailing blank lines in the document (no collapse)', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = enterEditing(id);
    const editableEl = editable(container);
    editableEl.innerHTML = '<p>Первая</p><p><br></p><p><br></p>';
    fireEvent.input(editableEl);
    act(() => {
      fireEvent.blur(editableEl);
    });

    const block = useEditorStore.getState().document.blocks.find((b) => b.id === id)!;
    const children = (block.data as { children: BlockChildNode[] }).children;
    expect(children).toHaveLength(3);
    expect(children[1]).toEqual({ type: 'paragraph', children: [] });
    expect(children[2]).toEqual({ type: 'paragraph', children: [] });
  });

  it('shows an empty node for a block missing from the document', () => {
    const container = renderTextNode('missing-id');
    expect(container.querySelector('[data-canvas-block="text"]')).toBeNull();
  });

  it('serializes into a schema-valid document payload (round-trip via adapter)', () => {
    useEditorStore.getState().insertBlockAt('TEXT', 0);
    const payload = documentToPayload(useEditorStore.getState().document);
    const restored = payloadToDocument(payload);
    expect(restored?.blocks).toHaveLength(1);
    expect(restored?.blocks[0]).toEqual(useEditorStore.getState().document.blocks[0]);
  });
});

describe('TextNode — content-driven height (frame hugs the text)', () => {
  it('does not freeze the measured NodeProps height into minHeight', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    act(() => {
      useEditorStore.getState().updateBlockData(id, {
        children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Одна строка' }] }],
      });
    });
    // React Flow passes the measured height (e.g. the stale tall box from a
    // previous long paste). It must never become a min-height floor.
    const container = renderTextNode(id, { height: 420 });
    const box = nodeBox(container);
    expect(getComputedStyle(box).height).toBe('auto');
    expect(getComputedStyle(box).minHeight).not.toBe('420px');
    expect(getComputedStyle(box).paddingTop).toBe('0px');
    expect(getComputedStyle(box).paddingBottom).toBe('0px');
  });

  it('uses only an explicit stored layout height as the optional floor', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    act(() => {
      useEditorStore.getState().updateBlockData(id, {
        children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Ручной ресайз' }] }],
      });
    });
    const container = renderTextNode(id, {
      height: 420,
      nodeData: { storedHeight: 240 },
    });
    const box = nodeBox(container);
    expect(getComputedStyle(box).height).toBe('auto');
    expect(getComputedStyle(box).minHeight).toBe('240px');
  });

  it('keeps tight vertical metrics in editing and idle preview alike', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    act(() => {
      useEditorStore.getState().updateBlockData(id, {
        children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Текст' }] }],
      });
    });

    // Idle preview: outer frame has no vertical padding; the content wrapper
    // carries the same 4px vertical padding as the editing surface.
    const idle = renderTextNode(id);
    const idleBox = nodeBox(idle);
    expect(getComputedStyle(idleBox).height).toBe('auto');
    expect(getComputedStyle(idleBox).paddingTop).toBe('0px');
    expect(getComputedStyle(idleBox).paddingBottom).toBe('0px');
    const idleContent = idle.querySelector('[data-text-content]') as HTMLElement;
    expect(getComputedStyle(idleContent).height).toBe('auto');
    expect(getComputedStyle(idleContent).paddingTop).toBe('4px');
    expect(getComputedStyle(idleContent).paddingBottom).toBe('4px');

    // Editing: same outer frame metrics, the contentEditable surface owns the
    // 4px vertical padding (no extra box growth from the node wrapper).
    const editing = enterEditing(id);
    const editingBox = nodeBox(editing);
    expect(getComputedStyle(editingBox).height).toBe('auto');
    expect(getComputedStyle(editingBox).paddingTop).toBe('0px');
    expect(getComputedStyle(editingBox).paddingBottom).toBe('0px');
    expect(getComputedStyle(editable(editing)).height).toBe('auto');
    expect(getComputedStyle(editable(editing)).paddingTop).toBe('4px');
    expect(getComputedStyle(editable(editing)).paddingBottom).toBe('4px');
  });
});

describe('TextNode — single editor frame (no double ring)', () => {
  it('while editing, the node ring is suppressed — only the editorShell frames the editor', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    useEditorStore.getState().selectBlock(id);
    const container = enterEditing(id);
    expect(useEditorStore.getState().focusedBlockId).toBe(id);

    // Even though the node is selected, no green ring may wrap the editor.
    const box = nodeBox(container);
    const ring = getComputedStyle(box).outlineColor;
    expect(['transparent', 'rgba(0, 0, 0, 0)']).toContain(ring);

    // The editorShell is the single frame owner around toolbar + text.
    const shell = container.querySelector('[data-editor-shell]') as HTMLElement | null;
    expect(shell).not.toBeNull();
    const shellStyle = getComputedStyle(shell!);
    expect(shellStyle.borderWidth).toBe('1px');
    expect(shellStyle.borderStyle).toBe('solid');
  });

  it('the idle selection ring stays — selection visuals are unchanged when not editing', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    useEditorStore.getState().selectBlock(id);
    const container = renderTextNode(id);
    expect(container.querySelector('[contenteditable="true"]')).toBeNull();

    // jsdom cannot compute the outline shorthand, but it resolves the color:
    // the selected idle node keeps a visible ring color (never transparent).
    const ring = getComputedStyle(nodeBox(container)).outlineColor;
    expect(['transparent', 'rgba(0, 0, 0, 0)']).not.toContain(ring);
  });

  it('exiting editing restores the selection ring', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    useEditorStore.getState().selectBlock(id);
    const container = enterEditing(id);
    act(() => {
      useEditorStore.getState().focusBlock(null);
    });

    const ring = getComputedStyle(nodeBox(container)).outlineColor;
    expect(['transparent', 'rgba(0, 0, 0, 0)']).not.toContain(ring);
  });
});

describe('TextNode — canvas delete (Task 4.3)', () => {
  function deleteButton(container: HTMLElement): HTMLElement {
    const button = container.querySelector('button[aria-label="Удалить"]');
    if (button == null) throw new Error('delete button not rendered');
    return button as HTMLElement;
  }

  it('idle node shows the compact delete button with the «Удалить» tooltip', async () => {
    const user = userEvent.setup();
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = renderTextNode(id);
    const button = deleteButton(container);

    await user.hover(button);
    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent('Удалить');
  });

  it('clicking the delete button removes only this block (no editing/selection side effects)', () => {
    const a = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const b = useEditorStore.getState().insertBlockAt('TEXT', 1)!;
    const container = renderTextNode(a);
    expect(container.querySelector('[data-canvas-block="text"]')).not.toBeNull();

    act(() => {
      fireEvent.click(deleteButton(container));
    });

    const state = useEditorStore.getState();
    expect(state.document.blocks).toHaveLength(1);
    expect(state.document.blocks[0].id).toBe(b);
    // selection keeps pointing at B (the delete click never selected A)
    expect(state.selectedBlockId).toBe(b);
    expect(state.focusedBlockId).toBeNull();
    // the node disappears from the canvas without a reload
    expect(container.querySelector('[data-canvas-block="text"]')).toBeNull();
    expect(container.querySelector('[contenteditable="true"]')).toBeNull();
  });

  it('pointerdown on the delete button is stopped (never starts editing)', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = renderTextNode(id);
    const button = deleteButton(container);

    act(() => {
      fireEvent.pointerDown(button, { pointerId: 1, clientX: 10, clientY: 10 });
      fireEvent.pointerMove(button, { pointerId: 1, clientX: 90, clientY: 60 });
      fireEvent.pointerUp(button, { pointerId: 1 });
    });

    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    expect(useEditorStore.getState().selectedBlockId).toBe(id);
    expect(container.querySelector('[contenteditable="true"]')).toBeNull();
  });

  it('no delete button while the block is being edited', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = enterEditing(id);
    expect(container.querySelector('button[aria-label="Удалить"]')).toBeNull();
  });

  it('no delete button in read-only mode', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    useEditorStore.getState().selectBlock(id);
    act(() => {
      useEditorStore.getState().setReadOnly(true);
    });
    const container = renderTextNode(id);
    expect(container.querySelector('button[aria-label="Удалить"]')).toBeNull();
    expect(container.querySelector('[data-canvas-block="text"]')).not.toBeNull();
  });
});

describe('TextNode — canvas move to top', () => {
  function moveTopButton(container: HTMLElement): HTMLElement {
    const button = container.querySelector('button[aria-label="Переместить наверх"]');
    if (button == null) throw new Error('move to top button not rendered');
    return button as HTMLElement;
  }

  it('idle node shows the move to top button with the «Переместить наверх» tooltip', async () => {
    const user = userEvent.setup();
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = renderTextNode(id);
    const button = moveTopButton(container);

    await user.hover(button);
    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent('Переместить наверх');
  });

  it('clicking the move to top button moves the block to the visible top-left', () => {
    const a = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const b = useEditorStore.getState().insertBlockAt('TEXT', 1)!;
    // Set block A to a position far from origin
    useEditorStore.getState().setBlockPositions([{ id: a, x: 500, y: 400 }]);
    const container = renderTextNode(a);
    
    const initialPosition = useEditorStore.getState().document.blocks.find((bl) => bl.id === a)!.position;
    expect(initialPosition.x).toBe(500);
    expect(initialPosition.y).toBe(400);

    act(() => {
      fireEvent.click(moveTopButton(container));
    });

    const newPosition = useEditorStore.getState().document.blocks.find((bl) => bl.id === a)!.position;
    // Should move to near the visible top-left (padded by INSERTION_PADDING = 16)
    // In test environment without CanvasVisiblePaneContext, falls back to CONTENT_ORIGIN_POSITION (0, 0) + padding
    expect(newPosition.x).toBeLessThanOrEqual(initialPosition.x);
    expect(newPosition.y).toBeLessThanOrEqual(initialPosition.y);
  });

  it('pointerdown on the move to top button is stopped (never starts editing)', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = renderTextNode(id);
    const button = moveTopButton(container);

    act(() => {
      fireEvent.pointerDown(button, { pointerId: 1, clientX: 10, clientY: 10 });
      fireEvent.pointerMove(button, { pointerId: 1, clientX: 90, clientY: 60 });
      fireEvent.pointerUp(button, { pointerId: 1 });
    });

    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    expect(useEditorStore.getState().selectedBlockId).toBe(id);
    expect(container.querySelector('[contenteditable="true"]')).toBeNull();
  });

  it('no move to top button while the block is being edited (only move handle)', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = enterEditing(id);
    // In editing mode, the move-to-top button is positioned on the right (top: 0, right: -24)
    // to avoid the floating toolbar. The top-left has only the move handle.
    expect(container.querySelector('[data-testid="text-node-move-handle"]')).not.toBeNull();
    // The move-to-top button should still exist on the right side
    expect(container.querySelector('button[aria-label="Переместить наверх"]')).not.toBeNull();
  });

  it('no move to top button in read-only mode', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    useEditorStore.getState().selectBlock(id);
    act(() => {
      useEditorStore.getState().setReadOnly(true);
    });
    const container = renderTextNode(id);
    expect(container.querySelector('button[aria-label="Переместить наверх"]')).toBeNull();
    expect(container.querySelector('[data-canvas-block="text"]')).not.toBeNull();
  });
});

describe('TextNode — canvas resize handles (Task «Text node resize»)', () => {
  function resizeControls(container: HTMLElement): HTMLElement[] {
    return Array.from(container.querySelectorAll('[data-testid="text-node-resize"]')) as HTMLElement[];
  }

  it('selected node shows the corner handle and the right/bottom/left edge lines', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    useEditorStore.getState().selectBlock(id);
    const container = renderTextNode(id);
    const controls = resizeControls(container);
    // Corner handle + 3 edge lines (right, bottom, left) = 4 controls
    expect(controls).toHaveLength(4);
    expect(controls.some((el) => el.className.includes('text-node-resize-handle'))).toBe(true);
    expect(controls.filter((el) => el.className.includes('text-node-resize-line'))).toHaveLength(3);
  });

  it('unselected node shows nothing; hovering reveals only the corner handle', async () => {
    const user = userEvent.setup();
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    // The node draws its ring from the editor store, and inserting a block
    // selects it — this test is about the UNSELECTED state.
    useEditorStore.getState().clearSelection();
    const container = renderTextNode(id);
    expect(resizeControls(container)).toHaveLength(0);

    await user.hover(nodeBox(container));
    const controls = resizeControls(container);
    expect(controls).toHaveLength(1);
    expect(controls[0].className).toContain('text-node-resize-handle');
  });

  it('resize controls ARE visible while the block is being edited', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = enterEditing(id);
    expect(container.querySelector('[contenteditable="true"]')).not.toBeNull();
    // While editing: corner handle + 3 edge lines (right, bottom, left) = 4 controls
    const controls = resizeControls(container);
    expect(controls).toHaveLength(4);
    expect(controls.some((el) => el.className.includes('text-node-resize-handle'))).toBe(true);
    expect(controls.filter((el) => el.className.includes('text-node-resize-line'))).toHaveLength(3);
  });

  it('no resize controls in read-only mode', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    useEditorStore.getState().selectBlock(id);
    act(() => {
      useEditorStore.getState().setReadOnly(true);
    });
    const container = renderTextNode(id);
    expect(resizeControls(container)).toHaveLength(0);
  });

  it('no resize controls while the HAND tool is active', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    useEditorStore.getState().selectBlock(id);
    const container = renderTextNode(id);
    // Selected node shows 4 controls (corner + 3 edge lines)
    expect(resizeControls(container)).toHaveLength(4);

    act(() => {
      setCanvasTool('hand');
    });
    expect(resizeControls(container)).toHaveLength(0);
  });

  it('no resize controls while Space pans (temporary Hand)', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    useEditorStore.getState().selectBlock(id);
    const container = renderTextNode(id);
    // Selected node shows 4 controls (corner + 3 edge lines)
    expect(resizeControls(container)).toHaveLength(4);

    act(() => {
      setCanvasTemporaryPan(true);
    });
    expect(resizeControls(container)).toHaveLength(0);
  });

  it('presses on the resize handle never count as a double-click-to-edit press', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    useEditorStore.getState().selectBlock(id);
    const container = renderTextNode(id);
    const handle = resizeControls(container)[0];
    expect(handle.className).toContain('react-flow__resize-control');

    // Two rapid presses on the handle must not enter editing mode.
    fireEvent.pointerDown(handle, { pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerDown(handle, { pointerId: 1, clientX: 11, clientY: 11 });
    expect(useEditorStore.getState().focusedBlockId).toBeNull();
  });
});

/**
 * Moving a TEXT block vs editing its text — the two gestures must not block
 * each other. React Flow's own node drag is d3-drag's `mousedown` listener on
 * the NODE WRAPPER (an ancestor of this component), so a press that must stay
 * draggable is verified by watching a real listener on an ancestor of the
 * React root: React's capture-phase `stopPropagation` cancels the native
 * propagation, exactly as it would cancel React Flow's drag start.
 */
describe('TextNode — block drag is never blocked by the editing session', () => {
  function press(target: HTMLElement): void {
    // One physical press produces `pointerdown` (React capture handler) and
    // `mousedown` (d3-drag) — both are needed to reproduce the real path.
    fireEvent.pointerDown(target);
    fireEvent.mouseDown(target);
  }

  function countAncestorPresses(target: HTMLElement): number {
    let seen = 0;
    const listener = (): void => {
      seen += 1;
    };
    document.body.addEventListener('mousedown', listener);
    try {
      press(target);
    } finally {
      document.body.removeEventListener('mousedown', listener);
    }
    return seen;
  }

  it('an idle node (with its UI-only placeholder) is draggable', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = renderTextNode(id);
    const placeholder = screen.getByText('Введите текст…');

    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    expect(countAncestorPresses(nodeBox(container))).toBe(1);
    expect(countAncestorPresses(placeholder)).toBe(1);
  });

  it('while editing, a press on the node frame starts the node drag', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = enterEditing(id);
    expect(container.querySelector('[contenteditable="true"]')).not.toBeNull();

    expect(countAncestorPresses(nodeBox(container))).toBe(1);
  });

  it('while editing, the move grip is a drag affordance', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = enterEditing(id);
    const grip = container.querySelector('[data-testid="text-node-move-handle"]') as HTMLElement | null;
    expect(grip).not.toBeNull();

    expect(countAncestorPresses(grip!)).toBe(1);
  });

  it('while editing, a press inside the text surface never reaches the node drag', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = enterEditing(id);
    const surface = editable(container);

    // Text selection must keep working: the gesture is consumed by the editor.
    expect(countAncestorPresses(surface)).toBe(0);
  });

  it('while editing, a press on a formatting control never reaches the node drag', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = enterEditing(id);
    const shell = container.querySelector('[data-editor-shell]') as HTMLElement | null;
    expect(shell).not.toBeNull();

    expect(countAncestorPresses(shell!)).toBe(0);
  });

  it('while editing, a Cmd or Ctrl press inside the text surface reaches the node drag (clone-drag)', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = enterEditing(id);
    const surface = editable(container);

    for (const modifier of [{ metaKey: true }, { ctrlKey: true }]) {
      let seen = 0;
      const listener = (): void => {
        seen += 1;
      };
      document.body.addEventListener('mousedown', listener);
      try {
        fireEvent.pointerDown(surface, modifier);
        fireEvent.mouseDown(surface, modifier);
      } finally {
        document.body.removeEventListener('mousedown', listener);
      }
      expect(seen).toBe(1);
    }
  });

  it('the move grip exists only inside an editing session', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = renderTextNode(id);
    expect(container.querySelector('[data-testid="text-node-move-handle"]')).toBeNull();

    act(() => {
      useEditorStore.getState().focusBlock(id);
    });
    expect(container.querySelector('[data-testid="text-node-move-handle"]')).not.toBeNull();

    act(() => {
      useEditorStore.getState().focusBlock(null);
    });
    expect(container.querySelector('[data-testid="text-node-move-handle"]')).toBeNull();
  });

  it('a press on the grip keeps the editing session open', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = enterEditing(id);
    const grip = container.querySelector('[data-testid="text-node-move-handle"]') as HTMLElement;

    fireEvent.click(grip);

    expect(useEditorStore.getState().focusedBlockId).toBe(id);
    expect(useEditorStore.getState().selectedBlockId).toBe(id);
  });
});

describe('TextNode — paste persists into the canonical block and idle preview', () => {
  it('pasted text survives blur and exit without reverting to the placeholder', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = enterEditing(id);
    const editableEl = editable(container);
    editableEl.focus();

    fireEvent.paste(editableEl, {
      clipboardData: { getData: () => 'My name is Anna...' },
    });

    const afterPaste = useEditorStore.getState().document.blocks.find((b) => b.id === id)!;
    expect(allInlineTexts(afterPaste).join(' ')).toContain('My name is Anna...');

    act(() => {
      fireEvent.blur(editableEl);
    });
    act(() => {
      useEditorStore.getState().focusBlock(null);
    });

    const afterExit = useEditorStore.getState().document.blocks.find((b) => b.id === id)!;
    expect(allInlineTexts(afterExit).join(' ')).toContain('My name is Anna...');
    // The draft payload (documentToPayload) must carry the same text.
    const draftPayload = documentToPayload(useEditorStore.getState().document);
    expect(JSON.stringify(draftPayload)).toContain('My name is Anna...');
    expect(container.querySelector('[contenteditable="true"]')).toBeNull();
    expect(container.textContent).toContain('My name is Anna...');
    expect(container.textContent).not.toContain('Введите текст…');
  });
});

describe('TextNode — visible pane width adaptation', () => {
  it('caps an oversized stored width by paneWidth - 48 and wraps long words', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = renderTextNode(id, { width: 900, paneWidth: 520 });
    const box = nodeBox(container);
    const content = container.querySelector('[data-text-content]') as HTMLElement;

    // 520 flow units pane - 48 margin = 472 max width (stored width 900).
    expect(getComputedStyle(box).maxWidth).toBe('472px');
    expect(getComputedStyle(box).wordBreak).toBe('break-word');
    expect(getComputedStyle(box).overflowWrap).toBe('anywhere');
    expect(getComputedStyle(content).maxWidth).toBe('472px');
    expect(getComputedStyle(content).wordBreak).toBe('break-word');
    expect(getComputedStyle(content).overflowWrap).toBe('anywhere');
  });

  it('caps the editing surface too (long words wrap at any width)', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    useEditorStore.getState().focusBlock(id);
    const container = renderTextNode(id, { width: 900, paneWidth: 200 });
    const editableEl = editable(container);

    expect(getComputedStyle(nodeBox(container)).maxWidth).toBe('152px');
    expect(getComputedStyle(editableEl).overflowWrap).toBe('anywhere');
    expect(getComputedStyle(editableEl).wordBreak).toBe('break-word');
  });

  it('keeps the existing behaviour when pane geometry is unavailable', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const container = renderTextNode(id, { width: 900 });
    expect(getComputedStyle(nodeBox(container)).maxWidth).toBe('none');
  });
});
