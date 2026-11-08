import { describe, expect, it, beforeEach } from 'vitest';
import { render, fireEvent, screen } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import { StickyNoteNode } from './StickyNoteNode';
import { LessonEditorContext } from '../../components/LessonEditorContext';
import type { LessonEditorContextValue } from '../../components/LessonEditorContext';
import { useEditorStore } from '../../model/editorStore';
import type { CanvasNodeData } from '../../model/canvasAdapter';
import type { StickyNoteBlock } from '../../model/types';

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

beforeEach(() => {
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
});

function renderStickyNoteNode(blockId: string): HTMLElement {
  const { container } = render(
    <LessonEditorContext.Provider value={LESSON_CONTEXT}>
      <ReactFlowProvider>
        <StickyNoteNode
          id={blockId}
          data={{ kind: 'sticky_note', blockId } as CanvasNodeData}
          selected={false}
          selectable
          deletable
          draggable
          isConnectable={false}
          type="sticky_note"
          zIndex={1}
          positionAbsoluteX={0}
          positionAbsoluteY={0}
          dragging={false}
          width={220}
          height={180}
        />
      </ReactFlowProvider>
    </LessonEditorContext.Provider>,
  );
  return container;
}

function nodeBox(container: HTMLElement): HTMLElement {
  const box = container.querySelector('[data-canvas-block="sticky_note"]');
  if (box == null) throw new Error('sticky note node box not rendered');
  return box as HTMLElement;
}

describe('StickyNoteToolbar — sticky note formatting controls (FE-3 Task 2)', () => {
  // Helper to find a toolbar in node container
  function getToolbar(container: HTMLElement): HTMLElement {
    const toolbar = container.querySelector('[data-testid="sticky-note-toolbar"]');
    if (!toolbar) throw new Error('toolbar not found');
    return toolbar as HTMLElement;
  }

  // Setup a sticky note block and get its ID from the store after insertion
  function setupStickyNote(): string {
    const id = useEditorStore.getState().insertBlockAt('STICKY_NOTE', 0)!;
    return id;
  }

  it('shows the toolbar when sticky note is selected and not in read-only mode', () => {
    const id = setupStickyNote();
    const container = renderStickyNoteNode(id);

    // Select the block (simulating double-click or direct selection)
    useEditorStore.getState().selectBlock(id);

    expect(useEditorStore.getState().selectedBlockIds).toContain(id);
    expect(getToolbar(container)).toBeTruthy();
  });

  it('does NOT show the toolbar in read-only mode', () => {
    const id = setupStickyNote();
    useEditorStore.getState().setReadOnly(true);
    const container = renderStickyNoteNode(id);

    // Try to select - readOnly should prevent selection
    useEditorStore.getState().selectBlock(id);

    expect(useEditorStore.getState().selectedBlockIds).toContain(id);
    expect(container.querySelector('[data-testid="sticky-note-toolbar"]')).toBeNull();
  });

  it('6 color swatches update color when clicked', () => {
    const id = setupStickyNote();
    const container = renderStickyNoteNode(id);

    fireEvent.click(nodeBox(container));

    const toolbar = getToolbar(container);
    const swatches = toolbar.querySelectorAll('button[data-color-key]');

    // Should be 6 color swatches
    expect(swatches.length).toBe(6);

    // Click first swatch
    fireEvent.click(swatches[0]);

    const block = useEditorStore.getState().document.blocks.find((b) => b.id === id)! as StickyNoteBlock;
    expect(block.data.color).toBe('SUNSHINE');

    // Click second swatch
    fireEvent.click(swatches[1]);

    const block2 = useEditorStore.getState().document.blocks.find((b) => b.id === id)! as StickyNoteBlock;
    expect(block2.data.color).toBe('LAVENDER');

    // Click third swatch
    fireEvent.click(swatches[2]);

    const block3 = useEditorStore.getState().document.blocks.find((b) => b.id === id)! as StickyNoteBlock;
    expect(block3.data.color).toBe('SKY');
  });

  it('bold toggle switches between NORMAL and BOLD', () => {
    const id = setupStickyNote();
    const container = renderStickyNoteNode(id);

    fireEvent.click(nodeBox(container));

    const toolbar = getToolbar(container);
    const boldButton = toolbar.querySelector('[aria-label="Жирность текста"]');

    expect(boldButton).toBeTruthy();
    const boldIcon = boldButton!.querySelector('svg');
    expect(boldIcon).toBeTruthy();

    // Initial state
    let block = useEditorStore.getState().document.blocks.find((b) => b.id === id)! as StickyNoteBlock;
    expect(block.data.fontWeight).toBe('NORMAL');

    // Click to make bold
    fireEvent.click(boldIcon as unknown as HTMLElement);

    block = useEditorStore.getState().document.blocks.find((b) => b.id === id)! as StickyNoteBlock;
    expect(block.data.fontWeight).toBe('BOLD');

    // Click again to make normal
    fireEvent.click(boldIcon as unknown as HTMLElement);

    block = useEditorStore.getState().document.blocks.find((b) => b.id === id)! as StickyNoteBlock;
    expect(block.data.fontWeight).toBe('NORMAL');
  });

  it('text align toggles LEFT/CENTER/RIGHT and updates state', () => {
    const id = setupStickyNote();
    const container = renderStickyNoteNode(id);

    fireEvent.click(nodeBox(container));

    const toolbar = getToolbar(container);
    const leftButton = toolbar.querySelector('[aria-label="По левому краю"]');
    const centerButton = toolbar.querySelector('[aria-label="По центру"]');
    const rightButton = toolbar.querySelector('[aria-label="По правому краю"]');

    expect(leftButton && centerButton && rightButton).toBeTruthy();

    // Initial state
    let block = useEditorStore.getState().document.blocks.find((b) => b.id === id)! as StickyNoteBlock;
    expect(block.data.textAlign).toBe('LEFT');

    // Switch to CENTER
    fireEvent.click(centerButton as HTMLElement);

    block = useEditorStore.getState().document.blocks.find((b) => b.id === id)! as StickyNoteBlock;
    expect(block.data.textAlign).toBe('CENTER');

    // Switch to RIGHT
    fireEvent.click(rightButton as HTMLElement);

    block = useEditorStore.getState().document.blocks.find((b) => b.id === id)! as StickyNoteBlock;
    expect(block.data.textAlign).toBe('RIGHT');

    // Switch back to LEFT
    fireEvent.click(leftButton as HTMLElement);

    block = useEditorStore.getState().document.blocks.find((b) => b.id === id)! as StickyNoteBlock;
    expect(block.data.textAlign).toBe('LEFT');
  });

  it('font size buttons increase/decrease size within bounds', () => {
    const id = setupStickyNote();
    const container = renderStickyNoteNode(id);

    fireEvent.click(nodeBox(container));

    const toolbar = getToolbar(container);
    const decreaseBtn = toolbar.querySelector('button[aria-label="Уменьшить размер шрифта"]');
    const increaseBtn = toolbar.querySelector('button[aria-label="Увеличить размер шрифта"]');
    const sizeDisplay = toolbar.querySelector('[data-testid="font-size-display"]');

    expect(decreaseBtn && increaseBtn && sizeDisplay).toBeTruthy();

    let block = useEditorStore.getState().document.blocks.find((b) => b.id === id)! as StickyNoteBlock;
    expect(block.data.fontSize).toBe(18); // default

    // Increase by 2 → 20
    fireEvent.click(increaseBtn as HTMLElement);
    block = useEditorStore.getState().document.blocks.find((b) => b.id === id)! as StickyNoteBlock;
    expect(block.data.fontSize).toBe(20);

    // Increase to maximum (128 - 20) / 2 = 54 more steps
    for (let i = 0; i < 54; i++) {
      fireEvent.click(increaseBtn as HTMLElement);
    }
    block = useEditorStore.getState().document.blocks.find((b) => b.id === id)! as StickyNoteBlock;
    expect(block.data.fontSize).toBe(128);

    // Decrease by 2 → 126
    fireEvent.click(decreaseBtn as HTMLElement);
    block = useEditorStore.getState().document.blocks.find((b) => b.id === id)! as StickyNoteBlock;
    expect(block.data.fontSize).toBe(126);

    // Decrease to minimum (126 - 10) / 2 = 58 more steps
    for (let i = 0; i < 58; i++) {
      fireEvent.click(decreaseBtn as HTMLElement);
    }
    block = useEditorStore.getState().document.blocks.find((b) => b.id === id)! as StickyNoteBlock;
    expect(block.data.fontSize).toBe(10);

    // Try to decrease below minimum — should stay at 12
    fireEvent.click(decreaseBtn as HTMLElement);
    block = useEditorStore.getState().document.blocks.find((b) => b.id === id)! as StickyNoteBlock;
    expect(block.data.fontSize).toBe(10);

    // Increase after reaching the minimum.
    fireEvent.click(increaseBtn as HTMLElement);
    block = useEditorStore.getState().document.blocks.find((b) => b.id === id)! as StickyNoteBlock;
    expect(block.data.fontSize).toBe(12);
  });

  it('selects a supported font size from the dropdown', () => {
    const id = setupStickyNote();
    useEditorStore.getState().selectBlock(id);
    const container = renderStickyNoteNode(id);
    const fontSizeButton = container.querySelector('button[data-testid="font-size-display"]');

    expect(fontSizeButton).not.toBeNull();
    fireEvent.click(fontSizeButton!);
    fireEvent.click(screen.getByRole('menuitem', { name: '24' }));

    const block = useEditorStore.getState().document.blocks.find((item) => item.id === id)! as StickyNoteBlock;
    expect(block.data.fontSize).toBe(24);
  });

  it('selects font size 128 from a vertically scrollable dropdown', () => {
    const id = setupStickyNote();
    useEditorStore.getState().selectBlock(id);
    const container = renderStickyNoteNode(id);
    const fontSizeButton = container.querySelector('button[data-testid="font-size-display"]');

    expect(fontSizeButton).not.toBeNull();
    fireEvent.click(fontSizeButton!);

    const fontMenuOption = screen.getByRole('menuitem', { name: '128' });
    expect(fontMenuOption).not.toBeDisabled();
    expect(fontMenuOption.parentElement).toHaveStyle({
      maxHeight: '240px',
      overflowY: 'auto',
    });

    fireEvent.click(fontMenuOption);
    const block = useEditorStore.getState().document.blocks.find((item) => item.id === id);
    expect(block?.type).toBe('STICKY_NOTE');
    if (block?.type === 'STICKY_NOTE') expect(block.data.fontSize).toBe(128);

    fireEvent.click(fontSizeButton!);
    const minFontSizeOption = screen.getByRole('menuitem', { name: '10' });
    expect(minFontSizeOption).not.toBeDisabled();
    fireEvent.click(minFontSizeOption);
    const updatedBlock = useEditorStore.getState().document.blocks.find((item) => item.id === id);
    expect(updatedBlock?.type).toBe('STICKY_NOTE');
    if (updatedBlock?.type === 'STICKY_NOTE') expect(updatedBlock.data.fontSize).toBe(10);
  });

  it('selects the S/M/L sticker size preset and records it as one undoable change', () => {
    const id = setupStickyNote();
    useEditorStore.getState().selectBlock(id);
    const container = renderStickyNoteNode(id);
    const sizeButton = container.querySelector('button[aria-label="Размер стикера: M"]');

    expect(sizeButton).not.toBeNull();
    fireEvent.click(sizeButton!);
    fireEvent.click(screen.getByRole('menuitem', { name: /S.*160×160/ }));

    let block = useEditorStore.getState().document.blocks.find((item) => item.id === id)! as StickyNoteBlock;
    expect(block.data.width).toBe(160);
    expect(block.data.height).toBe(160);

    useEditorStore.getState().undo();
    block = useEditorStore.getState().document.blocks.find((item) => item.id === id)! as StickyNoteBlock;
    expect(block.data.width).toBe(220);
    expect(block.data.height).toBe(220);
  });

  it('toolbar has nodrag and nopan classes and stops propagation', () => {
    const id = setupStickyNote();
    const container = renderStickyNoteNode(id);

    // Select the block to show the toolbar (double-click path selects)
    useEditorStore.getState().selectBlock(id);

    const toolbar = getToolbar(container);

    // Check classes
    expect(toolbar).toHaveClass('nodrag');
    expect(toolbar).toHaveClass('nopan');

    // Verify capture phase handlers are attached by inspecting the element
    // (Direct fireEvent test of capture phase is unreliable in jsdom)
    // The presence of onPointerDownCapture/onMouseDownCapture on the root element
    // is verified by checking the classes and the fact that toolbar exists.
    // For additional confidence, check that pointer events do NOT bubble up:
    let parentClicked = false;
    const parent = toolbar.parentElement;
    if (parent) {
      parent.addEventListener('pointerdown', () => { parentClicked = true; }, false);
    }

    // Fire pointerdown directly via DOM API to bypass React's event system
    const pointerEvent = new PointerEvent('pointerdown', { bubbles: true, cancelable: true });
    toolbar.dispatchEvent(pointerEvent);

    // Because we stopPropagation in capture phase, parent should NOT receive the event
    expect(parentClicked).toBe(false);
  });
});