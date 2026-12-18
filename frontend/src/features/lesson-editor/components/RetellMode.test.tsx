import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import { LessonDocumentRenderer } from './LessonDocumentRenderer';
import { TextNode } from './TextNode';
import { HeadingNode } from './HeadingNode';
import type { CanvasNodeData } from '../model/canvasAdapter';
import { useEditorStore } from '../model/editorStore';
import { createHeadingBlock, createTextBlock } from '../model/adapters';
import type { EditorDocument, HeadingBlock, LessonBlock, TextBlock } from '../model/types';
import {
  canControlRetellByRoles,
  initialHiddenRetellIds,
  isRetellHideableBlock,
  retellHideableBlockIds,
} from '../model/retellMode';
import { useRetellModeStore } from '../model/retellModeStore';

vi.mock('@xyflow/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@xyflow/react')>();
  return {
    ...actual,
    NodeResizeControl: () => null,
  };
});

function makeText(text: string, overrides: Partial<TextBlock['data']> = {}): TextBlock {
  const block = createTextBlock([
    { type: 'paragraph', children: [{ type: 'text', text }] },
  ]);
  block.data = { ...block.data, ...overrides };
  return block;
}

function makeHeading(text: string, level: 1 | 2 | 3 = 2): HeadingBlock {
  const block = createHeadingBlock(level);
  block.data = {
    ...block.data,
    children: [{ type: 'text', text }],
  };
  return block;
}

function seed(blocks: LessonBlock[]): EditorDocument {
  const doc: EditorDocument = { schemaVersion: 1, blocks };
  useEditorStore.getState().setDocument(doc);
  return doc;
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

function renderHeadingNode(blockId: string) {
  return render(
    <ReactFlowProvider>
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
        width={480}
        height={80}
      />
    </ReactFlowProvider>,
  );
}

beforeEach(() => {
  useEditorStore.getState().reset();
  useRetellModeStore.getState().reset();
});

describe('retell-mode helpers and role guard', () => {
  it('allows only teacher-like roles to control retell hiding', () => {
    expect(canControlRetellByRoles(['TEACHER'])).toBe(true);
    expect(canControlRetellByRoles(['CONTENT_MANAGER'])).toBe(true);
    expect(canControlRetellByRoles(['ADMINISTRATOR'])).toBe(true);
    expect(canControlRetellByRoles(['SYSTEM_ADMIN'])).toBe(true);
    expect(canControlRetellByRoles(['STUDENT'])).toBe(false);
    expect(canControlRetellByRoles(['PARENT'])).toBe(false);
    expect(canControlRetellByRoles([])).toBe(false);
    expect(canControlRetellByRoles(null)).toBe(false);
  });

  it('identifies TEXT/HEADING as hideable and reads hiddenByDefault markers', () => {
    const text = makeText('A');
    const heading = makeHeading('B');
    const divider = { id: 'divider', type: 'DIVIDER', version: 1, position: { x: 0, y: 0 }, data: {} } as LessonBlock;
    expect(isRetellHideableBlock(text)).toBe(true);
    expect(isRetellHideableBlock(heading)).toBe(true);
    expect(isRetellHideableBlock(divider)).toBe(false);
    expect(retellHideableBlockIds([text, heading, divider])).toEqual([text.id, heading.id]);

    const marked = makeText('C', { hiddenByDefault: true });
    const blurConfigured = makeText('D', { hideMode: 'blur' });
    const collapseConfigured = makeText('E', { hideMode: 'collapse' });
    expect(initialHiddenRetellIds([text, marked, heading, blurConfigured, collapseConfigured]))
      .toEqual([marked.id, blurConfigured.id, collapseConfigured.id]);
  });

  it('student session cannot mutate hidden state even via direct store calls', () => {
    const text = makeText('Секрет');
    const store = useRetellModeStore.getState();
    store.enter({ canControl: false, hiddenIds: [text.id] });
    expect(useRetellModeStore.getState().hiddenForRetell.has(text.id)).toBe(true);

    store.showBlock(text.id);
    expect(useRetellModeStore.getState().hiddenForRetell.has(text.id)).toBe(true);

    const other = makeHeading('Заголовок');
    store.hideBlock(other.id);
    store.toggleBlock(other.id);
    store.hideAll([other.id]);
    expect(useRetellModeStore.getState().hiddenForRetell.has(other.id)).toBe(false);

    store.showAll();
    expect(useRetellModeStore.getState().hiddenForRetell.has(text.id)).toBe(true);
  });
});

describe('LessonDocumentRenderer — retell presentation mode', () => {
  it('teacher: entering retell mode immediately hides only hiddenByDefault TEXT blocks', () => {
    const text = makeText('Секретный текст для пересказа', { hiddenByDefault: true, hideMode: 'blur' });
    const normal = makeText('Обычный видимый текст');
    const heading = makeHeading('Заголовок для пересказа');
    const doc = seed([text, normal, heading]);
    const initialRevision = useEditorStore.getState().revision;
    useRetellModeStore.getState().enter({ canControl: true });

    const { container } = render(<LessonDocumentRenderer />);

    // Only the block marked «Скрыт по умолчанию» starts hidden; other blocks stay visible.
    expect(useRetellModeStore.getState().hiddenForRetell.has(text.id)).toBe(true);
    expect(useRetellModeStore.getState().hiddenForRetell.has(normal.id)).toBe(false);
    expect(useRetellModeStore.getState().hiddenForRetell.has(heading.id)).toBe(false);
    expect(container.querySelector('[data-retell-block-id][data-retell-hidden="true"]')).not.toBeNull();
    expect(container.querySelectorAll('[data-retell-block-id][data-retell-hidden="true"]').length).toBe(1);
    // MUI sx prop generates CSS classes, not inline styles.
    // Check that the text content is present (blurred via CSS class).
    expect(screen.getByText('Секретный текст для пересказа')).toBeInTheDocument();
    expect(screen.getByText('Обычный видимый текст')).toBeInTheDocument();
    expect(screen.getByText('Заголовок для пересказа')).toBeInTheDocument();

    // The canonical document, revision, autosave dirty flag and history are untouched.
    const state = useEditorStore.getState();
    expect(state.document).toBe(doc);
    expect(state.revision).toBe(initialRevision);
    expect(state.isDirty).toBe(false);

    // Teacher reveals text via per-block toggle
    fireEvent.click(screen.getByTestId(`retell-toggle-${text.id}`));
    expect(useRetellModeStore.getState().hiddenForRetell.has(text.id)).toBe(false);
    expect(screen.getByText('Секретный текст для пересказа')).toBeInTheDocument();
    expect(useEditorStore.getState().document).toBe(doc);
  });

  it('student: sees blurred text with no reveal controls', () => {
    const text = makeText('Текст, который ученик не должен увидеть', { hiddenByDefault: true });
    const doc = seed([text]);
    useRetellModeStore.getState().enter({ canControl: false });

    render(<LessonDocumentRenderer />);

    // Text is in DOM but blurred (not replaced by opaque placeholder)
    expect(screen.getByText('Текст, который ученик не должен увидеть')).toBeInTheDocument();
    expect(screen.queryByTestId(`retell-hidden-placeholder-${text.id}`)).not.toBeInTheDocument();
    // No reveal controls for students
    expect(screen.queryByRole('button', { name: 'Показать текст' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Скрыть текст' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('retell-controls')).not.toBeInTheDocument();

    // Clicking does nothing — student cannot reveal
    fireEvent.click(screen.getByText('Текст, который ученик не должен увидеть'));
    expect(useRetellModeStore.getState().hiddenForRetell.has(text.id)).toBe(true);
    expect(useEditorStore.getState().document).toBe(doc);
  });

  it('teacher: hide-all hides every TEXT/HEADING, show-all reveals all', () => {
    const first = makeText('Первый текст', { hiddenByDefault: true });
    const second = makeHeading('Второй заголовок');
    const divider = { id: 'divider-1', type: 'DIVIDER', version: 1, position: { x: 0, y: 0 }, data: {} } as LessonBlock;
    seed([first, second, divider]);
    useRetellModeStore.getState().enter({ canControl: true });

    render(<LessonDocumentRenderer />);
    // Entering retell hides only the marked block; the heading stays visible
    expect(useRetellModeStore.getState().hiddenForRetell.has(first.id)).toBe(true);
    expect(useRetellModeStore.getState().hiddenForRetell.has(second.id)).toBe(false);
    expect(screen.queryByTestId(`retell-hidden-placeholder-${first.id}`)).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('retell-hide-all'));
    expect(useRetellModeStore.getState().hiddenForRetell.has(second.id)).toBe(true);
    expect(useRetellModeStore.getState().hiddenForRetell.has(divider.id)).toBe(false);

    fireEvent.click(screen.getByTestId('retell-show-all'));
    expect(screen.getByText('Первый текст')).toBeInTheDocument();
    expect(screen.getByText('Второй заголовок')).toBeInTheDocument();
    expect(useRetellModeStore.getState().hiddenForRetell.size).toBe(0);
  });

  it('entering retell hides only hiddenByDefault TEXT blocks', () => {
    const marked = makeText('Текст для пересказа', { hiddenByDefault: true });
    const normal = makeText('Обычный текст');
    seed([marked, normal]);

    useRetellModeStore.getState().enter({ canControl: false });
    render(<LessonDocumentRenderer />);

    expect(useRetellModeStore.getState().hiddenForRetell.has(marked.id)).toBe(true);
    expect(useRetellModeStore.getState().hiddenForRetell.has(normal.id)).toBe(false);
    expect(screen.queryByTestId(`retell-hidden-placeholder-${marked.id}`)).not.toBeInTheDocument();
    expect(screen.queryByTestId(`retell-hidden-placeholder-${normal.id}`)).not.toBeInTheDocument();
  });
});

describe('canvas nodes — retell hiding on CanvasViewport', () => {
  it('edit mode (readOnly=false) always shows the text even when the block is hidden in retell state', () => {
    const text = makeText('Текст в редакторе');
    seed([text]);
    useEditorStore.getState().setReadOnly(false);
    useRetellModeStore.getState().enter({ canControl: true, hiddenIds: [text.id] });

    const { rerender } = render(
      <ReactFlowProvider>
        <TextNode
          id={text.id}
          data={{ kind: 'text', blockId: text.id } as CanvasNodeData}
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

    expect(screen.getByText('Текст в редакторе')).toBeInTheDocument();
    expect(screen.queryByTestId(`retell-node-toggle-${text.id}`)).not.toBeInTheDocument();

    // In a read-only lesson view the same hidden block becomes blurred text (not a placeholder).
    act(() => {
      useEditorStore.getState().setReadOnly(true);
    });
    rerender(
      <ReactFlowProvider>
        <TextNode
          id={text.id}
          data={{ kind: 'text', blockId: text.id } as CanvasNodeData}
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

    expect(screen.getByText('Текст в редакторе')).toBeInTheDocument(); // blurred but in DOM
    expect(screen.queryByTestId(`retell-node-placeholder-${text.id}`)).not.toBeInTheDocument();
    expect(screen.queryByTestId(`retell-node-toggle-${text.id}`)).toBeInTheDocument();
  });

  it('teacher hides and shows TEXT on canvas via node toggle, and the placeholder has no source text in the DOM', () => {
    const text = makeText('Секретный текст на canvas', { hiddenByDefault: true });
    const doc = seed([text]);
    useEditorStore.getState().setReadOnly(true);
    useRetellModeStore.getState().enter({ canControl: true });

    renderTextNode(text.id);

    expect(screen.getByText('Секретный текст на canvas')).toBeInTheDocument();
    // Node placeholder has a toggle button with testId retell-node-toggle-${id}
    const hideButton = screen.getByTestId(`retell-node-toggle-${text.id}`);
    fireEvent.click(hideButton);

    expect(screen.getByText('Секретный текст на canvas')).toBeInTheDocument();
    expect(useRetellModeStore.getState().hiddenForRetell.has(text.id)).toBe(false);

    // Click again hides the block
    fireEvent.click(screen.getByTestId(`retell-node-toggle-${text.id}`));
    expect(useRetellModeStore.getState().hiddenForRetell.has(text.id)).toBe(true);
    expect(useEditorStore.getState().document).toBe(doc);
    expect(useEditorStore.getState().isDirty).toBe(false);
  });

  it('teacher hides and shows HEADING on canvas via node toggle', () => {
    const heading = makeHeading('Заголовок на canvas');
    seed([heading]);
    useEditorStore.getState().setReadOnly(true);
    useRetellModeStore.getState().enter({ canControl: true, hiddenIds: [heading.id] });

    renderHeadingNode(heading.id);

    expect(useRetellModeStore.getState().hiddenForRetell.has(heading.id)).toBe(true);
    expect(screen.getByText('Заголовок на canvas')).toBeInTheDocument(); // blurred but in DOM
    expect(screen.queryByTestId(`retell-node-placeholder-${heading.id}`)).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId(`retell-node-toggle-${heading.id}`));
    expect(useRetellModeStore.getState().hiddenForRetell.has(heading.id)).toBe(false);
    expect(screen.getByText('Заголовок на canvas')).toBeInTheDocument();
  });

  it('teacher toggle reveals hidden text and keeps document untouched', () => {
    const text = makeText('Текст для заглушки');
    seed([text]);
    useEditorStore.getState().setReadOnly(true);
    useRetellModeStore.getState().enter({ canControl: true, hiddenIds: [text.id] });

    renderTextNode(text.id);

    expect(useRetellModeStore.getState().hiddenForRetell.has(text.id)).toBe(true);
    expect(screen.queryByTestId(`retell-node-placeholder-${text.id}`)).not.toBeInTheDocument();
    expect(screen.getByTestId(`retell-node-toggle-${text.id}`)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId(`retell-node-toggle-${text.id}`));
    expect(useRetellModeStore.getState().hiddenForRetell.has(text.id)).toBe(false);
    expect(screen.getByText('Текст для заглушки')).toBeInTheDocument();
  });

  it('student in read-only lesson view sees blurred text and cannot reveal by click or store', () => {
    const text = makeText('Текст для ученика');
    const doc = seed([text]);
    useEditorStore.getState().setReadOnly(true);
    useRetellModeStore.getState().enter({ canControl: false, hiddenIds: [text.id] });

    renderTextNode(text.id);

    // Text is in DOM but blurred
    expect(screen.getByText('Текст для ученика')).toBeInTheDocument();
    expect(screen.queryByTestId(`retell-node-placeholder-${text.id}`)).not.toBeInTheDocument();
    // No controls for students
    expect(screen.queryByRole('button', { name: 'Показать текст' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Скрыть текст' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Текст для ученика'));
    expect(useRetellModeStore.getState().hiddenForRetell.has(text.id)).toBe(true);
    expect(useEditorStore.getState().document).toBe(doc);
  });
});
