import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { StickyNoteNode } from './StickyNoteNode';
import { useEditorStore } from '../../model/editorStore';
import {
  createStickyNoteBlock,
  documentToPayload,
  payloadToDocument,
} from '../../model/adapters';
import { documentBlocksToCanvasNodes } from '../../model/canvasAdapter';
import { loadBlockLayouts, saveBlockLayout } from '../../model/blockLayout';
import {
  BLOCK_VERSION,
  DOCUMENT_SCHEMA_VERSION,
} from '../../model/types';
import type { EditorDocument, LessonDocumentPayload } from '../../model/types';
import type { CanvasNodeData } from '../../model/canvasAdapter';

vi.mock('@xyflow/react', async () => {
  const actual = await vi.importActual<typeof import('@xyflow/react')>('@xyflow/react');
  return {
    ...actual,
    NodeResizer: () => (
      <div>
        {['top-left', 'top-right', 'bottom-left', 'bottom-right'].map((position) => (
          <div key={position} className="sticky-note-resize-handle" data-position={position} />
        ))}
        {['top', 'right', 'bottom', 'left'].map((position) => (
          <div key={position} className="sticky-note-resize-line" data-position={position} />
        ))}
      </div>
    ),
  };
});

beforeEach(() => {
  localStorage.clear();
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
});

it('accepts an explicit initial position when creating a sticky note', () => {
  const position = { x: 420, y: 280 };
  expect(createStickyNoteBlock(undefined, position).position).toEqual(position);
});

function renderStickyNoteNode(blockId: string, selected = true): HTMLElement {
  const { container } = render(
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
        dragging={false}
      />
    </ReactFlowProvider>
  );
  return container;
}

function getStickyNoteId(): string {
  const id = useEditorStore.getState().insertBlockAt('STICKY_NOTE', 0);
  if (id == null) throw new Error('Unable to create sticky note for test');
  return id;
}

it('keeps the sticky note informational and non-destructive in read-only mode', () => {
  const id = getStickyNoteId();
  act(() => useEditorStore.getState().setReadOnly(true));
  const container = renderStickyNoteNode(id);
  const node = container.querySelector(`[data-block-id="${id}"]`);
  expect(node).not.toBeNull();
  expect((node as HTMLElement).style.outlineColor).toBe('transparent');

  fireEvent.click(node!);

  expect(useEditorStore.getState().focusedBlockId).toBeNull();
  expect(container.querySelector('textarea')).toBeNull();
  expect(container.querySelector('[data-testid="sticky-note-toolbar"]')).toBeNull();
  expect(container.querySelector('.sticky-note-resize-handle')).toBeNull();
  expect(container.querySelector('.sticky-note-resize-line')).toBeNull();

  act(() => useEditorStore.getState().deleteSelected());
  expect(useEditorStore.getState().document.blocks.some((block) => block.id === id)).toBe(true);
});

it('restores editing, formatting, resize controls, and deletion in DESIGN mode', async () => {
  const id = getStickyNoteId();
  act(() => useEditorStore.getState().setReadOnly(true));
  const container = renderStickyNoteNode(id);

  act(() => useEditorStore.getState().setReadOnly(false));
  const node = container.querySelector(`[data-block-id="${id}"]`);
  expect((node as HTMLElement).style.outlineColor).not.toBe('transparent');
  expect(container.querySelector('.sticky-note-resize-handle')).not.toBeNull();
  expect(container.querySelectorAll('.sticky-note-resize-line')).toHaveLength(4);

  fireEvent.click(node!);

  await waitFor(() => expect(useEditorStore.getState().focusedBlockId).toBe(id));
  expect(container.querySelector('textarea')).not.toBeNull();
  expect(container.querySelector('[data-testid="sticky-note-toolbar"]')).not.toBeNull();

  fireEvent.click(container.querySelector('button[data-color-key="LAVENDER"]')!);
  const note = useEditorStore.getState().document.blocks.find((block) => block.id === id);
  expect(note?.type).toBe('STICKY_NOTE');
  if (note?.type === 'STICKY_NOTE') expect(note.data.color).toBe('LAVENDER');

  act(() => useEditorStore.getState().deleteSelected());
  expect(useEditorStore.getState().document.blocks.some((block) => block.id === id)).toBe(false);
});

it('round-trips sticky note AST fields and ignores stale local layout dimensions', () => {
  const note = createStickyNoteBlock({
    text: 'Заметка для урока\nВторая строка',
    color: 'LAVENDER',
    fontSize: 24,
    fontWeight: 'BOLD',
    textAlign: 'CENTER',
    width: 450,
    height: 320,
  });
  const document: EditorDocument = {
    schemaVersion: DOCUMENT_SCHEMA_VERSION,
    blocks: [{
      id: note.id,
      type: 'STICKY_NOTE',
      version: BLOCK_VERSION,
      position: { x: 340, y: 220 },
      data: note.data,
    }],
  };

  const payload = JSON.parse(JSON.stringify(documentToPayload(document))) as LessonDocumentPayload;
  const serializedNote = payload.blocks[0];
  expect(serializedNote.id).toBe(note.id);
  expect(serializedNote.type).toBe('STICKY_NOTE');
  expect(serializedNote.version).toBe(1);
  expect(serializedNote.position).toEqual({ x: 340, y: 220 });
  expect(Object.keys(serializedNote.data).sort()).toEqual([
    'color',
    'fontSize',
    'fontWeight',
    'height',
    'text',
    'textAlign',
    'width',
  ]);
  expect(serializedNote.data).toEqual({
    text: 'Заметка для урока\nВторая строка',
    color: 'LAVENDER',
    fontSize: 24,
    fontWeight: 'BOLD',
    textAlign: 'CENTER',
    width: 450,
    height: 320,
  });

  const restoredDocument = payloadToDocument(payload);
  if (restoredDocument == null) throw new Error('Serialized sticky note payload was rejected');
  expect(restoredDocument).toEqual(document);
  expect(restoredDocument.blocks[0].position).toEqual({ x: 340, y: 220 });
  if (restoredDocument.blocks[0].type !== 'STICKY_NOTE') {
    throw new Error('Restored block is not a sticky note');
  }
  expect(restoredDocument.blocks[0].data.width).toBe(450);
  expect(restoredDocument.blocks[0].data.height).toBe(320);
  expect(restoredDocument.blocks[0].data.text).toBe('Заметка для урока\nВторая строка');

  saveBlockLayout(321, note.id, { x: 900, y: 800, width: 700, height: 600 });
  const [canvasNode] = documentBlocksToCanvasNodes(
    restoredDocument.blocks,
    loadBlockLayouts(321)
  );
  expect(canvasNode.position).toEqual({ x: 340, y: 220 });
  expect(canvasNode.width).toBe(450);
  expect(canvasNode.height).toBe(320);
});

it('fills canonical defaults when a backend sticky note omits optional data fields', () => {
  const id = createStickyNoteBlock().id;
  const document = payloadToDocument({
    schemaVersion: DOCUMENT_SCHEMA_VERSION,
    blocks: [{
      id,
      type: 'STICKY_NOTE',
      version: BLOCK_VERSION,
      data: { text: 'Короткий текст' },
    }],
  });

  expect(document).not.toBeNull();
  const block = document?.blocks[0];
  expect(block?.type).toBe('STICKY_NOTE');
  if (block?.type !== 'STICKY_NOTE') return;
  expect(block.position).toEqual({ x: 250, y: 140 });
  expect(block.data).toEqual({
    text: 'Короткий текст',
    color: 'SUNSHINE',
    fontSize: 18,
    fontWeight: 'NORMAL',
    textAlign: 'LEFT',
    width: 220,
    height: 220,
  });
});
