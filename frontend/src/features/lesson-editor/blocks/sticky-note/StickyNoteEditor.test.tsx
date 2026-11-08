import { describe, expect, it, beforeEach } from 'vitest';
import { render, fireEvent, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { ReactFlowProvider } from '@xyflow/react';
import { StickyNoteNode } from './StickyNoteNode';
import { useEditorStore } from '../../model/editorStore';
import type { CanvasNodeData } from '../../model/canvasAdapter';
import type { StickyNoteBlock } from '../../model/types';
import { STICKY_NOTE_COLORS, STICKY_NOTE_MAX_TEXT_LENGTH } from '../../model/constants';

beforeEach(() => {
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
});

function renderStickyNoteNode(blockId: string): HTMLElement {
  const { container } = render(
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
    </ReactFlowProvider>,
  );
  return container;
}

function nodeBox(container: HTMLElement): HTMLElement {
  const box = container.querySelector('[data-canvas-block="sticky_note"]');
  if (box == null) throw new Error('sticky note node box not rendered');
  return box as HTMLElement;
}

describe('StickyNoteNode — inline text editing (FE-3 Task 1)', () => {
  it('renders the read-only StickyNoteRenderer by default', () => {
    const id = useEditorStore.getState().insertBlockAt('STICKY_NOTE', 0)!;
    const container = renderStickyNoteNode(id);

    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    expect(container.querySelector('textarea')).toBeNull();
    const renderer = container.querySelector<HTMLElement>('[data-testid="sticky-note-renderer"]');
    expect(renderer).not.toBeNull();
    expect(renderer).toHaveStyle({ backgroundColor: STICKY_NOTE_COLORS.SUNSHINE.hex });
    expect(renderer?.style.backgroundImage).toBe('');
    expect(renderer?.style.boxShadow).toBe('');
    expect(renderer?.children).toHaveLength(1);
  });

  it('a click on the sticky note focuses it and opens the editor', () => {
    const id = useEditorStore.getState().insertBlockAt('STICKY_NOTE', 0)!;
    const container = renderStickyNoteNode(id);

    fireEvent.click(nodeBox(container));

    expect(useEditorStore.getState().focusedBlockId).toBe(id);
    expect(container.querySelector('textarea')).not.toBeNull();
  });

  it('automatically focuses the text field when the sticky note enters editing mode', async () => {
    const id = useEditorStore.getState().insertBlockAt('STICKY_NOTE', 0)!;
    const container = renderStickyNoteNode(id);

    fireEvent.click(nodeBox(container));
    const textarea = container.querySelector('textarea');
    expect(textarea).not.toBeNull();

    await waitFor(() => expect(document.activeElement).toBe(textarea));
  });

  it('keeps double-click selection out of text-editing mode', () => {
    const id = useEditorStore.getState().insertBlockAt('STICKY_NOTE', 0)!;
    const container = renderStickyNoteNode(id);

    fireEvent.doubleClick(nodeBox(container));

    expect(useEditorStore.getState().selectedBlockIds).toContain(id);
    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    expect(container.querySelector('textarea')).toBeNull();
  });

  it('typing in the editor updates block.data.text in the store', async () => {
    const id = useEditorStore.getState().insertBlockAt('STICKY_NOTE', 0)!;
    const container = renderStickyNoteNode(id);

    fireEvent.click(nodeBox(container));
    const textarea = container.querySelector('textarea')!;
    textarea.focus();
    await userEvent.keyboard('Hello canvas');

    const block = useEditorStore.getState().document.blocks.find((b) => b.id === id)! as StickyNoteBlock;
    expect(block.type).toBe('STICKY_NOTE');
    expect(block.data.text).toBe('Hello canvas');
  });

  it('preserves line breaks and spaces in block.data.text', async () => {
    const id = useEditorStore.getState().insertBlockAt('STICKY_NOTE', 0)!;
    const container = renderStickyNoteNode(id);

    fireEvent.click(nodeBox(container));
    const textarea = container.querySelector('textarea')!;
    textarea.focus();
    await userEvent.keyboard('Первая строка\n\n   Вторая строка с пробелами');

    const block = useEditorStore.getState().document.blocks.find((b) => b.id === id)! as StickyNoteBlock;
    expect(block.data.text).toBe('Первая строка\n\n   Вторая строка с пробелами');
  });

  it('escapes to reset focus and exit editing mode', () => {
    const id = useEditorStore.getState().insertBlockAt('STICKY_NOTE', 0)!;
    const container = renderStickyNoteNode(id);

    fireEvent.click(nodeBox(container));
    expect(useEditorStore.getState().focusedBlockId).toBe(id);

    fireEvent.keyDown(container.querySelector('textarea')!, { key: 'Escape' });

    expect(useEditorStore.getState().focusedBlockId).toBeNull();
  });

  it('limits text to STICKY_NOTE_MAX_TEXT_LENGTH characters', () => {
    const id = useEditorStore.getState().insertBlockAt('STICKY_NOTE', 0)!;
    const container = renderStickyNoteNode(id);

    // Click to focus and open editor
    fireEvent.click(nodeBox(container));

    const textarea = container.querySelector('textarea')!;
    textarea.focus();

    fireEvent.change(textarea, { target: { value: 'a'.repeat(STICKY_NOTE_MAX_TEXT_LENGTH + 1000) } });

    const block = useEditorStore.getState().document.blocks.find((b) => b.id === id)! as StickyNoteBlock;
    expect(block.data.text.length).toBe(STICKY_NOTE_MAX_TEXT_LENGTH);
  });

  it('does not start editing in read-only mode', () => {
    const id = useEditorStore.getState().insertBlockAt('STICKY_NOTE', 0)!;
    useEditorStore.getState().setReadOnly(true);
    const container = renderStickyNoteNode(id);

    fireEvent.click(nodeBox(container));

    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    expect(container.querySelector('textarea')).toBeNull();
  });

  it('continuous typing in sticky note collapses into a single undo step (debounced history)', () => {
    vi.useFakeTimers();

    try {
      const id = useEditorStore.getState().insertBlockAt('STICKY_NOTE', 0)!;
      const container = renderStickyNoteNode(id);

      // Click to focus and open editor
      fireEvent.click(nodeBox(container));

      const textarea = container.querySelector('textarea')!;
      textarea.focus();

      const textToType = 'Hello SchoolPoint';
      for (const char of textToType) {
        fireEvent.change(textarea, { target: { value: textarea.value + char } });
      }

      // Wait for debounce (600ms) to complete
      vi.advanceTimersByTime(700);

      const getText = () =>
        (useEditorStore.getState().document.blocks.find((b) => b.id === id) as StickyNoteBlock).data.text;

      expect(getText()).toBe('Hello SchoolPoint');

      // Undo отменяет всю сессию ввода текста
      useEditorStore.getState().undo();

      expect(getText()).toBe('');

      // Redo восстанавливает полный текст
      useEditorStore.getState().redo();

      expect(getText()).toBe('Hello SchoolPoint');
    } finally {
      vi.useRealTimers();
    }
  });
});
