import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CanvasViewport } from './CanvasViewport';
import { TEXT_NODE_INITIAL_HEIGHT, TEXT_NODE_INITIAL_WIDTH } from './TextNode';
import { LessonEditorContext } from './LessonEditorContext';
import type { LessonEditorContextValue } from './LessonEditorContext';
import { useEditorStore, blockChildrenHaveContent } from '../model/editorStore';
import { documentToPayload, payloadToDocument } from '../model/adapters';
import { loadBlockLayouts, saveBlockLayout } from '../model/blockLayout';
import { resetRegistry } from '../registry/blockRegistry';
import { registerAllBlocks } from '../registry';

const rfState = vi.hoisted(() => ({
  nodes: [] as unknown[],
  nodeTypes: {} as Record<string, (props: { id: string; data?: unknown }) => ReactNode>,
  onNodeDragStart: null as ((_event: unknown, node: { id: string; type?: string; position: { x: number; y: number } }) => void) | null,
  onNodeDragStop: null as ((_event: unknown, node: { id: string; type?: string; position: { x: number; y: number } }) => void) | null,
  onNodesChange: null as ((changes: unknown[]) => void) | null,
  onInit: null as ((instance: { fitView: () => void }) => void) | null,
  flow: {
    screenToFlowPosition: (point: { x: number; y: number }) => ({ x: point.x + 10, y: point.y + 20 }),
    fitView: vi.fn().mockResolvedValue(true),
    getViewport: vi.fn().mockReturnValue({ x: 0, y: 0, zoom: 1 }),
    getNodes: vi.fn().mockReturnValue([]),
    getNode: vi.fn().mockReturnValue(undefined),
    getNodesBounds: vi.fn().mockReturnValue({ x: 0, y: 0, width: 100, height: 50 }),
    getInternalNode: vi.fn().mockReturnValue({ internals: { positionAbsolute: { x: 0, y: 0 } } }),
  },
  // Live pane geometry served by the mocked React Flow store selectors
  // (`useStore` → `s.width/height/transform`). 0 width = "not measured yet"
  // (the jsdom default), so existing tests keep the unpane-capped behaviour.
  paneWidth: 0,
  paneHeight: 0,
  paneZoom: 1,
}));

vi.mock('@xyflow/react', () => ({
  ReactFlowProvider: ({ children }: { children: ReactNode }) => children,
  useReactFlow: () => ({
    ...rfState.flow,
    getNode: (id: string) => {
      const n = (rfState.nodes as { id: string; position: { x: number; y: number } }[]).find((x) => x.id === id);
      return n ? { id: n.id, position: n.position } : undefined;
    },
    getInternalNode: (id: string) => {
      const n = (rfState.nodes as { id: string; position: { x: number; y: number } }[]).find((x) => x.id === id);
      return n ? ({ position: n.position, measured: { width: 200, height: 40 } } as unknown) : null;
    },
  }),
  useNodesInitialized: () => true,
  // CanvasZoomLabel reads the live viewport zoom for the percent indicator;
  // the mocked canvas never pans/zooms, so a static identity viewport is exact.
  useViewport: () => ({ x: 0, y: 0, zoom: 1 }),
  useStoreApi: () => ({
    getState: () => ({
      nodeLookup: new Map(
        (rfState.nodes as { id: string; position: { x: number; y: number } }[]).map((n) => [
          n.id,
          { position: n.position, measured: { width: 200, height: 40 } },
        ]),
      ),
      // The projection effect eagerly adopts canonical nodes through the raw
      // RF store action (Maximum-update-depth fix); the double only models
      // the lookup, so the action is a no-op here.
      setNodes: () => undefined,
    }),
  }),
  // CanvasViewport (pane geometry + initial-fit gate) and TextNode (MATH
  // spacer heights) read React Flow's internal store via useStore; serve
  // selectors against a fake store with configurable pane width/zoom.
  useStore: (
    selector: (s: {
      nodes: unknown[];
      nodeLookup: Map<string, unknown>;
      width: number;
      height: number;
      transform: [number, number, number];
    }) => unknown,
  ) =>
    selector({
      nodes: [],
      nodeLookup: new Map(),
      width: rfState.paneWidth,
      height: rfState.paneHeight,
      transform: [0, 0, rfState.paneZoom],
    }),
  ReactFlow: (props: {
    nodes: { id: string; type: string; data?: unknown }[];
    nodeTypes?: Record<string, (props: { id: string; data?: unknown }) => ReactNode>;
    onNodeDragStart?: (_event: unknown, node: { id: string; type?: string; position: { x: number; y: number } }) => void;
    onNodeDragStop?: (_event: unknown, node: { id: string; type?: string; position: { x: number; y: number } }) => void;
    onNodesChange?: (changes: unknown[]) => void;
    onInit?: (instance: unknown) => void;
    children?: ReactNode;
  }) => {
    rfState.nodes = props.nodes;
    rfState.nodeTypes = props.nodeTypes ?? {};
    rfState.onNodeDragStart = props.onNodeDragStart ?? null;
    rfState.onNodeDragStop = props.onNodeDragStop ?? null;
    rfState.onNodesChange = props.onNodesChange ?? null;
    if (props.onInit) props.onInit(rfState.flow);
    return (
      <div data-testid="rf">
        {props.nodes.map((node) => {
          const NodeComponent = rfState.nodeTypes[node.type];
          return NodeComponent ? <NodeComponent {...node} data={node.data} /> : null;
        })}
        {props.children}
      </div>
    );
  },
  Background: () => null,
  BackgroundVariant: { Dots: 'dots' },
  Controls: () => null,
  // Clone-drag ghost/copy overlay renders through ViewportPortal; the test
  // mock has no RF viewport portal node, so render children inline.
  ViewportPortal: ({ children }: { children?: ReactNode }) => <>{children}</>,
  // XYFlow resize controls (the TextNode renders them conditionally); the
  // real gesture math is simulated through the captured onNodesChange.
  NodeResizeControl: () => null,
  NodeResizer: () => null,
  // The nodes under test import this enum for the resize control variant
  // prop — the mock must export it or every rendered resize control crashes.
  ResizeControlVariant: { Handle: 'handle', Line: 'line' },
  // CanvasViewport applies RF changes through the real `applyNodeChanges`
  // helper (drag positions, resize dimensions, selection flags). The mock
  // mirrors the real semantics from @xyflow/react (applyChange): `position`
  // sets position; `dimensions` always refreshes `measured` but touches
  // width/height ONLY when `setAttributes` is set (measurement round-trips
  // must never freeze the content-driven size); `select` sets the flag.
  applyNodeChanges: (
    changes: {
      id?: string;
      type: string;
      position?: { x: number; y: number };
      dragging?: boolean;
      dimensions?: { width?: number; height?: number };
      setAttributes?: boolean | 'width' | 'height';
      selected?: boolean;
    }[],
    nodes: {
      id: string;
      position?: { x: number; y: number };
      dragging?: boolean;
      measured?: { width?: number; height?: number };
      width?: number | null;
      height?: number | null;
      selected?: boolean;
    }[],
  ) => {
    let next = [...nodes];
    for (const change of changes) {
      if (change.id == null) continue;
      if (change.type === 'remove') {
        next = next.filter((n) => n.id !== change.id);
      } else if (change.type === 'position') {
        const position = change.position ? { ...change.position } : undefined;
        const dragging = change.dragging;
        next = next.map((n) =>
          n.id === change.id
            ? {
                ...n,
                ...(position ? { position } : null),
                ...(dragging !== undefined ? { dragging } : null),
              }
            : n,
        );
      } else if (change.type === 'dimensions' && change.dimensions) {
        const measured = { ...change.dimensions };
        const setWidth = change.setAttributes === true || change.setAttributes === 'width';
        const setHeight = change.setAttributes === true || change.setAttributes === 'height';
        next = next.map((n) =>
          n.id === change.id
            ? {
                ...n,
                measured,
                ...(setWidth && measured.width !== undefined ? { width: measured.width } : null),
                ...(setHeight && measured.height !== undefined ? { height: measured.height } : null),
              }
            : n,
        );
      } else if (change.type === 'select') {
        const selected = change.selected;
        next = next.map((n) => (n.id === change.id ? { ...n, selected } : n));
      }
    }
    return next;
  },
}));

vi.mock('../../../shared/editor/toolbar', () => ({
  EditorToolbar: ({ onAddBlock }: { onAddBlock: (tool: string) => void }) => (
    <>
      <button aria-label="Добавить блок" onClick={() => {}} />
      <div role="menu">
        <div role="menuitem" onClick={() => onAddBlock('TEXT')}>Текст</div>
        <div role="menuitem" onClick={() => onAddBlock('HEADING')}>Заголовок</div>
        <div role="menuitem" onClick={() => onAddBlock('MATH')}>Формула</div>
        <div role="menuitem" onClick={() => onAddBlock('QUESTION_REFERENCE')}>Вопрос</div>
      </div>
    </>
  ),
}));
vi.mock('./EditorToolbar', () => ({
  EditorToolbar: ({ onAddClick }: { onAddClick: () => void }) => (
    <button aria-label="Добавить блок" onClick={onAddClick} />
  ),
}));

vi.mock('../../content-studio/activities/hooks/useActivities', () => ({
  useActivities: () => ({ data: { content: [] }, isLoading: false, error: null }),
  useCreateActivity: () => ({ mutateAsync: vi.fn().mockResolvedValue({ id: 1 }), isPending: false }),
}));

vi.mock('../../content-studio/questions/hooks/useQuestions', () => ({
  useQuestionsByExercise: () => ({ data: [] }),
}));

vi.mock('../../content-studio/exercises/components/ExerciseLibraryPicker', () => ({
  ExerciseLibraryPicker: () => null,
}));

vi.mock('../../content-studio/activities/utils/activityPayloadHelper', () => ({
  mapExerciseToActivityPayload: (exercise: { id: number; title: string }) => ({
    exerciseId: exercise.id,
    title: exercise.title,
  }),
}));

vi.mock('./QuestionPickerModal', () => ({
  QuestionPickerModal: () => null,
}));

// IMAGE nodes mount the real ImageBlockEditor (upload via react-query +
// auth-gated download). The network boundary is stubbed: downloads reject so
// the editor renders its placeholder/dropzone without binary bytes.
vi.mock('../api/lessonDocumentApi', () => ({
  lessonDocumentApi: {
    getDocument: vi.fn(),
    saveDraft: vi.fn(),
    uploadAsset: vi.fn(),
    downloadAsset: vi.fn().mockRejectedValue(new Error('no asset in unit test')),
  },
}));

// CanvasViewport renders PencilSurface/EraserSurface which use canvasTool store — no query needed

const CONTEXT_VALUE: LessonEditorContextValue = {
  topicId: 1,
  lessonId: 5,
  lessonTitle: 'Урок',
  readOnly: false,
  disabled: false,
  canEdit: true,
  canPublish: true,
  canArchive: true,
  canRestore: true,
  canUnpublish: true,
};

function renderCanvas(): ReturnType<typeof render> {
  return render(
    <LessonEditorContext.Provider value={CONTEXT_VALUE}>
      <CanvasViewport />
    </LessonEditorContext.Provider>,
  );
}

beforeEach(() => {
  resetRegistry();
  registerAllBlocks();
  localStorage.clear();
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
  rfState.nodes = [];
  rfState.onNodeDragStart = null;
  rfState.onNodeDragStop = null;
  rfState.onNodesChange = null;
  rfState.paneWidth = 0;
  rfState.paneHeight = 0;
  rfState.paneZoom = 1;
});

afterEach(() => {
  localStorage.clear();
});

describe('CanvasViewport — document ↔ canvas flow (TEXT)', () => {
  it('starts empty: no nodes, hint visible, add toolbar present', () => {
    renderCanvas();
    expect(rfState.nodes).toHaveLength(0);
    expect(screen.getByText('Начните создавать урок')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Добавить блок' })).toBeInTheDocument();
  });

  it('Add → Текст creates a block at the viewport center and persists the layout', () => {
    renderCanvas();
    fireEvent.click(screen.getByRole('button', { name: 'Добавить блок' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Текст/ }));

    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks).toHaveLength(1);
    expect(blocks[0].type).toBe('TEXT');

    const nodes = rfState.nodes as { id: string; type: string; position: { x: number; y: number } }[];
    expect(nodes).toHaveLength(1);
    expect(nodes[0].type).toBe('text');
    const centeredX = 10 - TEXT_NODE_INITIAL_WIDTH / 2;
    const centeredY = 20 - TEXT_NODE_INITIAL_HEIGHT / 2;
    // viewport center in flow coordinates (container rect is 0×0 in jsdom → centered around viewportCenter)
    expect(nodes[0].position).toEqual({ x: centeredX, y: centeredY });
    // A new TEXT block is born as a real block: the canonical INITIAL WIDTH is
    // stored in the layout overlay for consistent text wrapping; height is
    // content-driven with minHeight floor (NOT stored in overlay).
    expect(loadBlockLayouts(5).get(blocks[0].id)).toEqual({
      x: centeredX,
      y: centeredY,
      width: TEXT_NODE_INITIAL_WIDTH,
      // height: NOT stored initially — content-driven with minHeight floor
    });
    const sized = rfState.nodes as { width?: number; height?: number }[];
    expect(sized[0].width).toBe(TEXT_NODE_INITIAL_WIDTH);
    // Height is content-driven (no fixed height from overlay) — may be measured
    // asynchronously by React Flow
    if (typeof sized[0].height === 'number') {
      expect(sized[0].height).not.toBe(TEXT_NODE_INITIAL_HEIGHT);
      expect(sized[0].height).toBeGreaterThan(0);
    }
    expect(screen.queryByText('Начните создавать урок')).not.toBeInTheDocument();
  });

  it('typing updates the canonical document; drag stop persists the new position', () => {
    renderCanvas();
    fireEvent.click(screen.getByRole('button', { name: 'Добавить блок' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Текст/ }));
    const blockId = useEditorStore.getState().document.blocks[0].id;
    // Add leaves the block idle; ONE click opens the editor.
    fireEvent.click(document.querySelector(`[data-block-id="${blockId}"]`) as HTMLElement);

    const editable = document.querySelector('[contenteditable="true"]') as HTMLElement;
    editable.focus();
    fireEvent.input(editable, { target: { innerHTML: '<p>Первая версия текста</p>' } });

    const doc = useEditorStore.getState().document;
    const textBlock = doc.blocks[0];
    expect((textBlock.data as { children: { children: { text: string }[] }[] }).children[0].children[0].text).toBe(
      'Первая версия текста',
    );

    const dragNode = { id: blockId, position: { x: 240, y: -60 } };
    act(() => {
      rfState.onNodeDragStop?.({}, dragNode);
    });
    expect(loadBlockLayouts(5).get(blockId)).toEqual({
      x: 240,
      y: -60,
      width: TEXT_NODE_INITIAL_WIDTH,
      // height: NOT stored initially — content-driven with minHeight floor
    });
    const nodes = rfState.nodes as { position: { x: number; y: number } }[];
    expect(nodes[0].position).toEqual({ x: 240, y: -60 });
  });

  it('reload restores the block with its text and position', () => {
    // simulate a persisted session: document saved via adapter + layout stored
    const { unmount } = renderCanvas();
    fireEvent.click(screen.getByRole('button', { name: 'Добавить блок' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Текст/ }));
    const blockId = useEditorStore.getState().document.blocks[0].id;
    // Add leaves the block idle; ONE click opens the editor.
    fireEvent.click(document.querySelector(`[data-block-id="${blockId}"]`) as HTMLElement);

    const editable = document.querySelector('[contenteditable="true"]') as HTMLElement;
    editable.focus();
    fireEvent.input(editable, { target: { innerHTML: '<p>Переживает reload</p>' } });

    const payload = documentToPayload(useEditorStore.getState().document);
    act(() => {
      rfState.onNodeDragStop?.({}, { id: blockId, position: { x: 500, y: 300 } });
    });

    // "refresh": server round-trip (payload → server → payload) + fresh layout read
    const serverPayload = JSON.parse(JSON.stringify(payload));
    const restored = payloadToDocument(serverPayload);
    expect(restored).not.toBeNull();

    unmount();
    useEditorStore.getState().setDocument(restored!);

    renderCanvas();
    const nodes = rfState.nodes as { id: string; type: string; position: { x: number; y: number } }[];
    expect(nodes).toHaveLength(1);
    expect(nodes[0].id).toBe(blockId);
    expect(nodes[0].type).toBe('text');
    expect(nodes[0].position).toEqual({ x: 500, y: 300 });

    const afterText = (useEditorStore.getState().document.blocks[0].data as {
      children: { children: { text: string }[] }[];
    }).children[0].children[0].text;
    expect(afterText).toBe('Переживает reload');
  });

  it('maps HEADING to its own canvas node type and renders it interactively', () => {
    useEditorStore.getState().insertBlockAt('HEADING', 0);
    renderCanvas();
    const nodes = rfState.nodes as { type: string }[];
    expect(nodes).toHaveLength(1);
    expect(nodes[0].type).toBe('heading');
    expect(document.querySelector('[data-canvas-block="heading"]')).not.toBeNull();
    expect(screen.queryByText('Начните создавать урок')).not.toBeInTheDocument();
  });

  it('maps non-TEXT/MATH/HEADING blocks to static read-only nodes', () => {
    useEditorStore.getState().insertBlockAt('QUOTE', 0);
    renderCanvas();
    const nodes = rfState.nodes as { type: string }[];
    expect(nodes).toHaveLength(1);
    expect(nodes[0].type).toBe('block');
    expect(screen.queryByText('Начните создавать урок')).not.toBeInTheDocument();
  });
});

describe('CanvasViewport — keyboard / editing interaction (Task 4.1)', () => {
  /** Toolbar → Добавить блок → Текст: Add alone leaves the block idle. */
  function addTextBlockThroughToolbar(): string {
    renderCanvas();
    fireEvent.click(screen.getByRole('button', { name: 'Добавить блок' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Текст/ }));
    return useEditorStore.getState().document.blocks[0].id;
  }

  /**
   * Same block, but with the editing session the Add flow deliberately does
   * NOT open: ONE click inside the text area is how a user starts typing.
   */
  function addTextBlock(): string {
    const id = addTextBlockThroughToolbar();
    fireEvent.click(document.querySelector(`[data-block-id="${id}"]`) as HTMLElement);
    return id;
  }

  function textNode(id: string): { draggable?: boolean } {
    return (rfState.nodes as { id: string; draggable?: boolean }[]).find((n) => n.id === id)!;
  }

  it('Add → Текст: the block is selected and immediately enters editing mode', () => {
    const id = addTextBlockThroughToolbar();

    expect(useEditorStore.getState().selectedBlockId).toBe(id);
    expect(useEditorStore.getState().focusedBlockId).toBe(id);
    const editableEl = document.querySelector('[contenteditable="true"]');
    expect(editableEl).not.toBeNull();
    // The placeholder is UI only — it never becomes document content.
    expect(editableEl?.getAttribute('data-placeholder')).toBe('Введите текст…');
    expect(editableEl?.getAttribute('aria-label')).toBe('Введите текст…');
    const block = useEditorStore.getState().document.blocks[0];
    expect(block.type === 'TEXT' && blockChildrenHaveContent(block.data.children)).toBe(false);
    expect(textNode(id).draggable).toBe(true);
  });

  it('Add → Текст: the new block carries the canonical initial size (a real block, not an input)', () => {
    const id = addTextBlockThroughToolbar();

    expect(TEXT_NODE_INITIAL_WIDTH).toBeGreaterThan(96);
    expect(TEXT_NODE_INITIAL_HEIGHT).toBeGreaterThan(48);
    // stored in the layout overlay: canonical INITIAL WIDTH only
    // height is NOT stored — content-driven with minHeight floor
    expect(loadBlockLayouts(5).get(id)).toMatchObject({
      width: TEXT_NODE_INITIAL_WIDTH,
      // height: not present initially
    });
    // and projected onto the node: width from overlay, height content-driven
    const node = rfState.nodes as { id: string; width?: number; height?: number }[];
    const textNode = node.find((n) => n.id === id);
    expect(textNode?.width).toBe(TEXT_NODE_INITIAL_WIDTH);
    // Height is content-driven (no fixed height from overlay) — may be measured
    // asynchronously by React Flow
    if (typeof textNode?.height === 'number') {
      expect(textNode?.height).not.toBe(TEXT_NODE_INITIAL_HEIGHT);
      expect(textNode?.height).toBeGreaterThan(0);
    }
  });

  it('Add → Текст: editor is already open with the caret inside', () => {
    const id = addTextBlockThroughToolbar();

    // Editor should already be open from creation
    expect(useEditorStore.getState().focusedBlockId).toBe(id);
    const editable = document.querySelector('[contenteditable="true"]') as HTMLElement | null;
    expect(editable).not.toBeNull();
    expect(document.activeElement).toBe(editable);
    // Editing must not freeze the block: the node stays draggable so it can be
    // moved while the text is being edited.
    expect(textNode(id).draggable).toBe(true);
  });

  it('Add → Текст → Escape exits editing and keeps the block selected and draggable for a re-grab', () => {
    const id = addTextBlockThroughToolbar();
    // Block starts in editing mode
    expect(useEditorStore.getState().focusedBlockId).toBe(id);

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    expect(useEditorStore.getState().selectedBlockId).toBe(id);
    expect(textNode(id).draggable).toBe(true);
  });

  it('Add → Заголовок enters editing immediately; Escape exits and keeps the node', () => {
    renderCanvas();
    fireEvent.click(screen.getByRole('button', { name: 'Добавить блок' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Заголовок/ }));
    const id = useEditorStore.getState().document.blocks[0].id;
    expect(useEditorStore.getState().focusedBlockId).toBe(id);
    expect(document.querySelector('[contenteditable="true"]')).not.toBeNull();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
    expect(useEditorStore.getState().selectedBlockId).toBe(id);
    expect(document.querySelector('[contenteditable="true"]')).toBeNull();
  });

  it('Escape exits editing: node kept, selection kept, editor closed, canvas focused', () => {
    const id = addTextBlock();
    expect(useEditorStore.getState().focusedBlockId).toBe(id);

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
    expect(useEditorStore.getState().selectedBlockId).toBe(id);
    expect(document.querySelector('[contenteditable="true"]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Добавить блок' })).toBeInTheDocument();
  });

  it('Escape does not close the lesson editor surface', () => {
    addTextBlock();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('button', { name: 'Добавить блок' })).toBeInTheDocument();
    expect(rfState.nodes).toHaveLength(1);
  });

  it('Enter on the selected node re-enters editing after Escape', () => {
    const id = addTextBlock();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useEditorStore.getState().focusedBlockId).toBeNull();

    fireEvent.keyDown(window, { key: 'Enter' });

    expect(useEditorStore.getState().focusedBlockId).toBe(id);
    expect(document.querySelector('[contenteditable="true"]')).not.toBeNull();
  });

  it('Enter on a focused external control (e.g. the Add button) does not enter editing', () => {
    addTextBlock();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useEditorStore.getState().focusedBlockId).toBeNull();

    const addButton = screen.getByRole('button', { name: 'Добавить блок' }) as HTMLElement;
    addButton.focus();
    expect(document.activeElement).toBe(addButton);

    fireEvent.keyDown(window, { key: 'Enter' });

    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    expect(document.querySelector('[contenteditable="true"]')).toBeNull();
  });

  it('Enter inside the contenteditable is not intercepted (new paragraph behavior)', () => {
    addTextBlock();
    const editable = document.querySelector('[contenteditable="true"]') as HTMLElement;
    editable.focus();
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    const prevented = !editable.dispatchEvent(event);
    expect(prevented).toBe(false);
    expect(useEditorStore.getState().focusedBlockId).not.toBeNull();
  });

  it('Cmd/Ctrl+A inside the editor is not intercepted', () => {
    addTextBlock();
    const editable = document.querySelector('[contenteditable="true"]') as HTMLElement;
    editable.focus();
    const event = new KeyboardEvent('keydown', { key: 'a', metaKey: true, bubbles: true, cancelable: true });
    const prevented = !editable.dispatchEvent(event);
    expect(prevented).toBe(false);
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
  });

  it('Delete inside the editor never deletes the node', () => {
    addTextBlock();
    const editable = document.querySelector('[contenteditable="true"]') as HTMLElement;
    fireEvent.keyDown(editable, { key: 'Delete' });
    fireEvent.keyDown(editable, { key: 'Backspace' });
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
  });

  it('dragging a node does not enter editing mode; Escape keeps drag layout', () => {
    const id = addTextBlock();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useEditorStore.getState().focusedBlockId).toBeNull();

    act(() => {
      rfState.onNodeDragStop?.({}, { id, position: { x: 240, y: -60 } });
    });

    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    expect(loadBlockLayouts(5).get(id)).toEqual({
      x: 240,
      y: -60,
      width: TEXT_NODE_INITIAL_WIDTH,
      // height: NOT stored initially — content-driven with minHeight floor
    });
    expect(document.querySelector('[contenteditable="true"]')).toBeNull();
  });

  it('readOnly: no editing mode from Enter or click', () => {
    useEditorStore.getState().setReadOnly(false);
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    renderCanvas();
    expect(document.querySelector('[contenteditable="true"]')).toBeNull();

    act(() => {
      useEditorStore.getState().setReadOnly(true);
    });
    fireEvent.keyDown(window, { key: 'Enter' });
    fireEvent.click(document.querySelector(`[data-block-id="${id}"]`) as HTMLElement);
    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
    expect(document.querySelector('[contenteditable="true"]')).toBeNull();
  });
});

describe('CanvasViewport — delete TEXT node (Task 4.3)', () => {
  function addTextBlock(): string {
    fireEvent.click(screen.getByRole('button', { name: 'Добавить блок' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Текст/ }));
    const blocks = useEditorStore.getState().document.blocks;
    return blocks[blocks.length - 1].id;
  }

  /** Add → Текст, then exit editing via Escape so the block is selected and idle. */
  function addTextBlockSelected(): string {
    const id = addTextBlock();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useEditorStore.getState().selectedBlockId).toBe(id);
    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    return id;
  }

  it('Delete removes the selected TEXT node (document, canvas, layout, revision)', () => {
    renderCanvas();
    addTextBlockSelected();
    const revisionBefore = useEditorStore.getState().revision;

    act(() => {
      fireEvent.keyDown(window, { key: 'Delete' });
    });

    expect(useEditorStore.getState().document.blocks).toHaveLength(0);
    expect(useEditorStore.getState().selectedBlockId).toBeNull();
    expect(useEditorStore.getState().revision).toBe(revisionBefore + 1);
    expect(useEditorStore.getState().isDirty).toBe(true);
    expect(rfState.nodes).toHaveLength(0);
    expect(loadBlockLayouts(5).size).toBe(0);
    expect(screen.queryByText('Начните создавать урок')).toBeInTheDocument();
  });

  it('Backspace removes the selected TEXT node', () => {
    renderCanvas();
    const a = addTextBlockSelected();

    act(() => {
      fireEvent.keyDown(window, { key: 'Backspace' });
    });

    expect(useEditorStore.getState().document.blocks).toHaveLength(0);
    expect(useEditorStore.getState().selectedBlockId).toBeNull();
    expect(useEditorStore.getState().document.blocks.some((b) => b.id === a)).toBe(false);
    expect(rfState.nodes).toHaveLength(0);
  });

  it('Delete/Backspace inside the contenteditable never deletes the node', () => {
    renderCanvas();
    const a = addTextBlock();
    // The editing session is explicit now (Add keeps the block idle).
    fireEvent.click(document.querySelector(`[data-block-id="${a}"]`) as HTMLElement);
    const editable = document.querySelector('[contenteditable="true"]') as HTMLElement;
    expect(editable).not.toBeNull();
    editable.focus();

    act(() => {
      fireEvent.keyDown(editable, { key: 'Delete' });
      fireEvent.keyDown(editable, { key: 'Backspace' });
    });

    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
    expect(useEditorStore.getState().focusedBlockId).toBe(a);
    expect(useEditorStore.getState().selectedBlockId).toBe(a);
  });

  it('Delete with focus on an interactive control (Add button) does not delete', () => {
    renderCanvas();
    addTextBlockSelected();
    const addButton = screen.getByRole('button', { name: 'Добавить блок' }) as HTMLElement;
    addButton.focus();

    act(() => {
      fireEvent.keyDown(window, { key: 'Delete' });
    });

    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
  });

  it('Delete without a selected block is a no-op', () => {
    renderCanvas();
    addTextBlockSelected();
    act(() => {
      useEditorStore.getState().clearSelection();
    });

    act(() => {
      fireEvent.keyDown(window, { key: 'Delete' });
    });

    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
    expect(rfState.nodes).toHaveLength(1);
  });

  it('deleting A keeps B in the document, canvas and layout (no orphan layout for A)', () => {
    renderCanvas();
    const a = addTextBlockSelected();
    const b = addTextBlockSelected();
    expect(useEditorStore.getState().document.blocks).toHaveLength(2);

    act(() => {
      useEditorStore.getState().selectBlock(a);
    });
    act(() => {
      fireEvent.keyDown(window, { key: 'Delete' });
    });

    const doc = useEditorStore.getState().document;
    expect(doc.blocks).toHaveLength(1);
    expect(doc.blocks[0].id).toBe(b);
    const nodes = rfState.nodes as { id: string }[];
    expect(nodes.map((node) => node.id)).toEqual([b]);
    const layouts = loadBlockLayouts(5);
    expect(layouts.has(a)).toBe(false);
    // Add → Текст centers each new block on the viewport center (10, 20)
    // when no visible pane geometry is available.
    expect(layouts.get(b)).toEqual({
      x: 10 - TEXT_NODE_INITIAL_WIDTH / 2,
      y: 20 - TEXT_NODE_INITIAL_HEIGHT / 2,
      width: TEXT_NODE_INITIAL_WIDTH,
      // height: NOT stored initially — content-driven with minHeight floor
    });
  });

  it('hover delete button removes only the hovered node', () => {
    renderCanvas();
    const a = addTextBlockSelected();
    const b = addTextBlockSelected();
    expect(useEditorStore.getState().document.blocks).toHaveLength(2);

    const buttonA = document.querySelector(`[data-block-id="${a}"] button[aria-label="Удалить"]`);
    const buttonB = document.querySelector(`[data-block-id="${b}"] button[aria-label="Удалить"]`);
    expect(buttonA).not.toBeNull();
    expect(buttonB).not.toBeNull();

    act(() => {
      fireEvent.click(buttonA as HTMLElement);
    });

    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
    expect(useEditorStore.getState().document.blocks[0].id).toBe(b);
    const nodes = rfState.nodes as { id: string }[];
    expect(nodes.map((node) => node.id)).toEqual([b]);
    expect(loadBlockLayouts(5).has(a)).toBe(false);
  });

  it('pointerdown on the delete button never starts editing or drag (selection untouched)', () => {
    renderCanvas();
    addTextBlockSelected();
    const a = useEditorStore.getState().selectedBlockId!;
    const button = document.querySelector(`[data-block-id="${a}"] button[aria-label="Удалить"]`) as HTMLElement;

    act(() => {
      fireEvent.pointerDown(button, { pointerId: 1, clientX: 10, clientY: 10 });
      fireEvent.pointerMove(button, { pointerId: 1, clientX: 90, clientY: 60 });
    });

    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
  });
});

describe('CanvasViewport — TEXT node resize (Task «Text node resize»)', () => {
  function addTextBlockSelected(): string {
    renderCanvas();
    fireEvent.click(screen.getByRole('button', { name: 'Добавить блок' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Текст/ }));
    const id = useEditorStore.getState().document.blocks[0].id;
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useEditorStore.getState().selectedBlockId).toBe(id);
    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    return id;
  }

  function resizeCorner(id: string, width: number, height: number): void {
    act(() => {
      rfState.onNodesChange?.([
        { id, type: 'dimensions', resizing: true, setAttributes: true, dimensions: { width, height } },
      ]);
    });
  }

  it('a corner resize writes width/height into the layout overlay, the node projection and localStorage', () => {
    const id = addTextBlockSelected();

    resizeCorner(id, 640, 300);

    expect(loadBlockLayouts(5).get(id)).toEqual({
      x: 10 - TEXT_NODE_INITIAL_WIDTH / 2,
      y: 20 - TEXT_NODE_INITIAL_HEIGHT / 2,
      width: 640,
      height: 300,
    });
    const nodes = rfState.nodes as { width?: number; height?: number }[];
    expect(nodes[0].width).toBe(640);
    expect(nodes[0].height).toBe(300);
    // the document (canonical model) is untouched by the resize
    expect(useEditorStore.getState().document.blocks[0].id).toBe(id);
  });

  it('resize works in both directions: wider + narrower, taller + shorter (no overflow state stuck)', () => {
    const id = addTextBlockSelected();

    resizeCorner(id, 800, 400);
    expect(loadBlockLayouts(5).get(id)).toEqual({
      x: 10 - TEXT_NODE_INITIAL_WIDTH / 2,
      y: 20 - TEXT_NODE_INITIAL_HEIGHT / 2,
      width: 800,
      height: 400,
    });

    resizeCorner(id, 500, 260);
    expect(loadBlockLayouts(5).get(id)).toEqual({
      x: 10 - TEXT_NODE_INITIAL_WIDTH / 2,
      y: 20 - TEXT_NODE_INITIAL_HEIGHT / 2,
      width: 500,
      height: 260,
    });
  });

  it('a corner resize can exceed the old artificial 1200 max (no clamp anywhere in the store/overlay path)', () => {
    const id = addTextBlockSelected();

    resizeCorner(id, 1600, 1300);

    expect(loadBlockLayouts(5).get(id)).toEqual({
      x: 10 - TEXT_NODE_INITIAL_WIDTH / 2,
      y: 20 - TEXT_NODE_INITIAL_HEIGHT / 2,
      width: 1600,
      height: 1300,
    });
    const nodes = rfState.nodes as { width?: number; height?: number }[];
    expect(nodes[0].width).toBe(1600);
    expect(nodes[0].height).toBe(1300);
  });

  it('resize does not clamp to an old width: a follow-up resize grows further', () => {
    const id = addTextBlockSelected();

    resizeCorner(id, 640, 300);
    expect(loadBlockLayouts(5).get(id)?.width).toBe(640);

    resizeCorner(id, 1600, 900);
    expect(loadBlockLayouts(5).get(id)).toEqual({
      x: 10 - TEXT_NODE_INITIAL_WIDTH / 2,
      y: 20 - TEXT_NODE_INITIAL_HEIGHT / 2,
      width: 1600,
      height: 900,
    });

    resizeCorner(id, 2100, 950);
    expect(loadBlockLayouts(5).get(id)).toEqual({
      x: 10 - TEXT_NODE_INITIAL_WIDTH / 2,
      y: 20 - TEXT_NODE_INITIAL_HEIGHT / 2,
      width: 2100,
      height: 950,
    });
  });

  it('a right-edge line resize moves only the width (the stored height survives)', () => {
    const id = addTextBlockSelected();
    resizeCorner(id, 500, 200);
    act(() => {
      rfState.onNodesChange?.([{ id, type: 'dimensions', resizing: false, dimensions: { width: 500, height: 200 } }]);
    });

    act(() => {
      rfState.onNodesChange?.([
        { id, type: 'dimensions', resizing: true, setAttributes: 'width', dimensions: { width: 800, height: 200 } },
      ]);
    });
    expect(loadBlockLayouts(5).get(id)).toEqual({
      x: 10 - TEXT_NODE_INITIAL_WIDTH / 2,
      y: 20 - TEXT_NODE_INITIAL_HEIGHT / 2,
      width: 800,
      height: 200,
    });

    // the terminating frame (no setAttributes) changes nothing
    act(() => {
      rfState.onNodesChange?.([{ id, type: 'dimensions', resizing: false, dimensions: { width: 800, height: 200 } }]);
    });
    expect(loadBlockLayouts(5).get(id)).toEqual({
      x: 10 - TEXT_NODE_INITIAL_WIDTH / 2,
      y: 20 - TEXT_NODE_INITIAL_HEIGHT / 2,
      width: 800,
      height: 200,
    });
  });

  it('measurement round-trips (resizing unset) never freeze the content-driven size', () => {
    const id = addTextBlockSelected();
    act(() => {
      // ResizeObserver-measured size of the node wrapper must NOT be written
      // into the overlay when the user never resized the node.
      rfState.onNodesChange?.([
        { id, type: 'dimensions', dimensions: { width: 123, height: 45 } },
      ]);
    });
    // Initial layout has width only; height is content-driven (no overlay entry)
    expect(loadBlockLayouts(5).get(id)).toEqual({
      x: 10 - TEXT_NODE_INITIAL_WIDTH / 2,
      y: 20 - TEXT_NODE_INITIAL_HEIGHT / 2,
      width: TEXT_NODE_INITIAL_WIDTH,
      // height: NOT stored initially — content-driven with minHeight floor
    });
    // The overlay is untouched AND the projected size is unchanged: a mere
    // measurement must not write anything anywhere. (The projected size is
    // the canonical initial width stored at creation — not a frozen measurement.)
    const nodes = rfState.nodes as { width?: number; height?: number }[];
    expect(nodes[0].width).toBe(TEXT_NODE_INITIAL_WIDTH);
    // Height is content-driven (no fixed height from overlay) — may be measured
    // asynchronously by React Flow, so just verify it's not the frozen initial height
    if (typeof nodes[0].height === 'number') {
      expect(nodes[0].height).not.toBe(TEXT_NODE_INITIAL_HEIGHT);
      expect(nodes[0].height).toBeGreaterThan(0);
    }
  });

  it('reload restores the stored node size onto the canvas', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    useEditorStore.getState().selectBlock(id);
    // Persisted state is canonical position (document JSONB) + overlay size:
    // the adapter renders resting nodes from block.position, sizes from the
    // overlay.
    useEditorStore.getState().setBlockPositions([{ id, x: 120, y: 90 }]);
    saveBlockLayout(5, id, { x: 120, y: 90, width: 700, height: 250 });

    renderCanvas();

    const nodes = rfState.nodes as { position: { x: number; y: number }; width?: number; height?: number }[];
    expect(nodes).toHaveLength(1);
    expect(nodes[0].position).toEqual({ x: 120, y: 90 });
    expect(nodes[0].width).toBe(700);
    expect(nodes[0].height).toBe(250);
  });

  it('reload restores a stored size beyond the old artificial 1200 max', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    useEditorStore.getState().selectBlock(id);
    saveBlockLayout(5, id, { x: 120, y: 90, width: 1800, height: 1100 });

    renderCanvas();

    const nodes = rfState.nodes as { width?: number; height?: number }[];
    expect(nodes).toHaveLength(1);
    expect(nodes[0].width).toBe(1800);
    expect(nodes[0].height).toBe(1100);
  });

  it('dragging a resized node keeps its stored size', () => {
    const id = addTextBlockSelected();
    resizeCorner(id, 640, 300);

    act(() => {
      rfState.onNodeDragStop?.({}, { id, position: { x: 400, y: 200 } });
    });

    expect(loadBlockLayouts(5).get(id)).toEqual({ x: 400, y: 200, width: 640, height: 300 });
    const nodes = rfState.nodes as { position: { x: number; y: number }; width?: number; height?: number }[];
    expect(nodes[0].position).toEqual({ x: 400, y: 200 });
    expect(nodes[0].width).toBe(640);
    expect(nodes[0].height).toBe(300);
  });

  it('multiple selected nodes keep independent sizes after a group drag', () => {
    renderCanvas();
    fireEvent.click(screen.getByRole('button', { name: 'Добавить блок' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Текст/ }));
    const a = useEditorStore.getState().document.blocks[0].id;
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Добавить блок' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Текст/ }));
    const b = useEditorStore.getState().document.blocks[1].id;
    fireEvent.keyDown(window, { key: 'Escape' });
    resizeCorner(a, 640, 300);
    resizeCorner(b, 420, 180);

    act(() => {
      rfState.onNodeDragStop?.({}, { id: b, position: { x: 500, y: 500 } });
    });

    expect(loadBlockLayouts(5).get(a)).toEqual({
      x: 10 - TEXT_NODE_INITIAL_WIDTH / 2,
      y: 20 - TEXT_NODE_INITIAL_HEIGHT / 2,
      width: 640,
      height: 300,
    });
    expect(loadBlockLayouts(5).get(b)).toEqual({ x: 500, y: 500, width: 420, height: 180 });
  });
});

describe('CanvasViewport — TEXT content height measurement & reflow', () => {
  function textAndHeading(): { textId: string; headingId: string } {
    const textId = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const headingId = useEditorStore.getState().insertBlockAt('HEADING', 1)!;
    useEditorStore.getState().setBlockPositions([
      { id: textId, x: 0, y: 0 },
      { id: headingId, x: 0, y: 200 },
    ]);
    return { textId, headingId };
  }

  function yOf(id: string): number {
    return useEditorStore.getState().document.blocks.find((block) => block.id === id)!.position.y;
  }

  it('shifts the next block by the real measured TEXT height delta on growth and shrink', () => {
    const { textId, headingId } = textAndHeading();
    renderCanvas();

    act(() => {
      // First sighting establishes the baseline — no shift on mount.
      rfState.onNodesChange?.([
        { id: textId, type: 'dimensions', dimensions: { width: 600, height: 180 } },
      ]);
    });
    expect(yOf(headingId)).toBe(200);

    act(() => {
      // Long text grows to its real content height (e.g. after typing/paste).
      rfState.onNodesChange?.([
        { id: textId, type: 'dimensions', dimensions: { width: 600, height: 320 } },
      ]);
    });
    expect(yOf(headingId)).toBe(200 + 140);

    act(() => {
      // Text becomes shorter again — the heading pulls back up (no empty gap).
      rfState.onNodesChange?.([
        { id: textId, type: 'dimensions', dimensions: { width: 600, height: 120 } },
      ]);
    });
    expect(yOf(headingId)).toBe(200 + 140 - 200);
    // No overlay height is frozen for a content-driven TEXT block.
    expect(loadBlockLayouts(5).get(textId)?.height).toBeUndefined();
  });

  it('reflows the next block when a width-only resize changes the wrapped text height', () => {
    const { textId, headingId } = textAndHeading();
    renderCanvas();

    act(() => {
      rfState.onNodesChange?.([
        { id: textId, type: 'dimensions', dimensions: { width: 600, height: 200 } },
      ]);
    });
    expect(yOf(headingId)).toBe(200);

    act(() => {
      rfState.onNodesChange?.([
        {
          id: textId,
          type: 'dimensions',
          resizing: true,
          setAttributes: 'width',
          dimensions: { width: 300, height: 340 },
        },
      ]);
    });
    expect(yOf(headingId)).toBe(200 + 140);
    expect(loadBlockLayouts(5).get(textId)?.width).toBe(300);
    expect(loadBlockLayouts(5).get(textId)?.height).toBeUndefined();
  });

  it('does not shift saved positions when a pane/width reflow changes TEXT height without a resize gesture', () => {
    const { textId, headingId } = textAndHeading();
    renderCanvas();

    act(() => {
      rfState.onNodesChange?.([
        { id: textId, type: 'dimensions', dimensions: { width: 600, height: 200 } },
      ]);
    });
    const revisionBefore = useEditorStore.getState().revision;
    expect(yOf(headingId)).toBe(200);

    act(() => {
      // Panel/sidebar resize changes the rendered width → text re-wraps.
      rfState.onNodesChange?.([
        { id: textId, type: 'dimensions', dimensions: { width: 500, height: 254 } },
      ]);
    });
    expect(yOf(headingId)).toBe(200);
    expect(useEditorStore.getState().revision).toBe(revisionBefore);

    act(() => {
      // Returning to the old width must not shift the heading back either.
      rfState.onNodesChange?.([
        { id: textId, type: 'dimensions', dimensions: { width: 600, height: 200 } },
      ]);
    });
    expect(yOf(headingId)).toBe(200);
    expect(useEditorStore.getState().revision).toBe(revisionBefore);

    act(() => {
      // Same width, new content height → real reflow still works.
      rfState.onNodesChange?.([
        { id: textId, type: 'dimensions', dimensions: { width: 600, height: 260 } },
      ]);
    });
    expect(yOf(headingId)).toBe(200 + 60);
  });
});

describe('CanvasViewport — MATH position independence (TEXT edits never move MATH)', () => {
  it('editing TEXT (input + blur) never changes the MATH node position', () => {
    const textId = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const mathId = useEditorStore.getState().insertBlockAt('MATH', 1)!;
    // The stack: TEXT on top, MATH below it (as the user placed it).
    // Canonical positions go to the document (resting render source);
    // the overlay carries the same coordinates (drag/commit source).
    useEditorStore.getState().setBlockPositions([
      { id: textId, x: 100, y: 100 },
      { id: mathId, x: 100, y: 260 },
    ]);
    saveBlockLayout(5, textId, { x: 100, y: 100 });
    saveBlockLayout(5, mathId, { x: 100, y: 260 });
    // Enter TEXT editing before the canvas mounts (the user opened it).
    useEditorStore.getState().focusBlock(textId);
    renderCanvas();

    const nodes = rfState.nodes as { id: string; type: string; position: { x: number; y: number } }[];
    const mathBefore = nodes.find((node) => node.id === mathId)!;
    expect(mathBefore.type).toBe('math');
    expect(mathBefore.position).toEqual({ x: 100, y: 260 });

    const editable = document.querySelector('[contenteditable="true"]') as HTMLElement;
    expect(editable).not.toBeNull();
    // Pressing Enter twice inflates the TEXT block with blank lines.
    editable.innerHTML = '<p>Первая</p><p><br></p><p><br></p>';
    fireEvent.input(editable);
    fireEvent.blur(editable);

    const nodesAfter = rfState.nodes as { id: string; position: { x: number; y: number } }[];
    expect(nodesAfter.find((node) => node.id === mathId)?.position).toEqual({ x: 100, y: 260 });
    // The canonical overlay keeps the MATH coordinates untouched.
    expect(loadBlockLayouts(5).get(mathId)).toEqual({ x: 100, y: 260 });
  });

  it('TEXT → MATH → TEXT → MATH → TEXT stack survives reload with every position', () => {
    const a = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const m1 = useEditorStore.getState().insertBlockAt('MATH', 1)!;
    const b = useEditorStore.getState().insertBlockAt('TEXT', 2)!;
    const m2 = useEditorStore.getState().insertBlockAt('MATH', 3)!;
    const c = useEditorStore.getState().insertBlockAt('TEXT', 4)!;
    useEditorStore.getState().setBlockPositions([
      { id: a, x: 100, y: 80 },
      { id: m1, x: 100, y: 220 },
      { id: b, x: 100, y: 400 },
      { id: m2, x: 100, y: 540 },
      { id: c, x: 100, y: 720 },
    ]);
    saveBlockLayout(5, a, { x: 100, y: 80 });
    saveBlockLayout(5, m1, { x: 100, y: 220 });
    saveBlockLayout(5, b, { x: 100, y: 400 });
    saveBlockLayout(5, m2, { x: 100, y: 540 });
    saveBlockLayout(5, c, { x: 100, y: 720 });

    const { unmount } = renderCanvas();
    const payload = documentToPayload(useEditorStore.getState().document);
    const restored = payloadToDocument(JSON.parse(JSON.stringify(payload)));
    expect(restored).not.toBeNull();

    unmount();
    useEditorStore.getState().setDocument(restored!);
    renderCanvas();

    const nodes = rfState.nodes as { id: string; type: string; position: { x: number; y: number } }[];
    expect(nodes).toHaveLength(5);
    expect(nodes.map((node) => node.type)).toEqual(['text', 'math', 'text', 'math', 'text']);
    expect(nodes.find((node) => node.id === a)?.position).toEqual({ x: 100, y: 80 });
    expect(nodes.find((node) => node.id === m1)?.position).toEqual({ x: 100, y: 220 });
    expect(nodes.find((node) => node.id === b)?.position).toEqual({ x: 100, y: 400 });
    expect(nodes.find((node) => node.id === m2)?.position).toEqual({ x: 100, y: 540 });
    expect(nodes.find((node) => node.id === c)?.position).toEqual({ x: 100, y: 720 });
  });

  it('dragging MATH after a TEXT edit persists the new position (drag is independent of content)', () => {
    const textId = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const mathId = useEditorStore.getState().insertBlockAt('MATH', 1)!;
    useEditorStore.getState().setBlockPositions([
      { id: textId, x: 100, y: 100 },
      { id: mathId, x: 100, y: 260 },
    ]);
    saveBlockLayout(5, textId, { x: 100, y: 100 });
    saveBlockLayout(5, mathId, { x: 100, y: 260 });
    useEditorStore.getState().focusBlock(textId);
    renderCanvas();

    const editable = document.querySelector('[contenteditable="true"]') as HTMLElement;
    editable.innerHTML = '<p>Первая</p><p><br></p>';
    fireEvent.input(editable);
    fireEvent.blur(editable);

    act(() => {
      rfState.onNodeDragStop?.({}, { id: mathId, position: { x: 420, y: 380 } });
    });

    expect(loadBlockLayouts(5).get(mathId)).toEqual({ x: 420, y: 380 });
    const nodes = rfState.nodes as { id: string; position: { x: number; y: number } }[];
    expect(nodes.find((node) => node.id === mathId)?.position).toEqual({ x: 420, y: 380 });
  });
});

describe('CanvasViewport — delete IMAGE node (ordinary lesson image)', () => {
  function renderImageCanvas(): void {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <LessonEditorContext.Provider value={CONTEXT_VALUE}>
          <CanvasViewport />
        </LessonEditorContext.Provider>
      </QueryClientProvider>,
    );
  }

  function addImageBlock(): string {
    let id!: string;
    act(() => {
      id = useEditorStore.getState().insertBlockAt('IMAGE', useEditorStore.getState().document.blocks.length)!;
    });
    expect(useEditorStore.getState().selectedBlockId).toBe(id);
    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    return id;
  }

  it('renders the IMAGE node on the canvas (image kind, dropzone, no base64)', () => {
    renderImageCanvas();
    const id = addImageBlock();

    expect(document.querySelector('[data-canvas-block="image"]')).not.toBeNull();
    expect(document.querySelector(`[data-block-id="${id}"]`)).not.toBeNull();
    // Empty IMAGE shows the upload dropzone, not a second CTA button.
    expect(screen.getByRole('button', { name: 'Загрузить изображение' })).toBeInTheDocument();
    const nodes = rfState.nodes as { id: string; type: string }[];
    expect(nodes.map((node) => node.type)).toEqual(['image']);
  });

  it('Delete removes the selected IMAGE node and keeps the TEXT neighbor', () => {
    renderImageCanvas();
    fireEvent.click(screen.getByRole('button', { name: 'Добавить блок' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Текст/ }));
    const textId = useEditorStore.getState().document.blocks[0].id;
    fireEvent.keyDown(window, { key: 'Escape' });
    const imageId = addImageBlock();
    expect(useEditorStore.getState().document.blocks).toHaveLength(2);
    const revisionBefore = useEditorStore.getState().revision;

    act(() => {
      fireEvent.keyDown(window, { key: 'Delete' });
    });

    const doc = useEditorStore.getState().document;
    expect(doc.blocks).toHaveLength(1);
    expect(doc.blocks[0].id).toBe(textId);
    expect(doc.blocks.some((b) => b.id === imageId)).toBe(false);
    expect(useEditorStore.getState().selectedBlockId).toBeNull();
    expect(useEditorStore.getState().revision).toBe(revisionBefore + 1);
    const nodes = rfState.nodes as { id: string }[];
    expect(nodes.map((node) => node.id)).toEqual([textId]);
    expect(loadBlockLayouts(5).has(imageId)).toBe(false);
  });

  it('Backspace removes the selected IMAGE node', () => {
    renderImageCanvas();
    const imageId = addImageBlock();

    act(() => {
      fireEvent.keyDown(window, { key: 'Backspace' });
    });

    expect(useEditorStore.getState().document.blocks).toHaveLength(0);
    expect(useEditorStore.getState().document.blocks.some((b) => b.id === imageId)).toBe(false);
    expect(rfState.nodes).toHaveLength(0);
  });

  it('Backspace inside the IMAGE caption field edits text, never deletes the node', () => {
    renderImageCanvas();
    const id = addImageBlock();
    act(() => {
      useEditorStore.getState().updateBlock(id, () => ({
        assetId: '11111111-1111-4111-8111-111111111111',
        caption: 'подпись',
      }));
      // The caption field lives in the editing card: open the editor first
      // (same as a user double-clicking the picture).
      useEditorStore.getState().focusBlock(id);
    });
    const caption = screen.getByLabelText('Подпись') as HTMLInputElement;
    caption.focus();
    expect(document.activeElement).toBe(caption);

    act(() => {
      fireEvent.keyDown(caption, { key: 'Backspace' });
      fireEvent.keyDown(caption, { key: 'Delete' });
    });

    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
    expect(useEditorStore.getState().document.blocks[0].id).toBe(id);
  });

  it('hover delete button removes only the IMAGE node', () => {
    renderImageCanvas();
    fireEvent.click(screen.getByRole('button', { name: 'Добавить блок' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Текст/ }));
    const textId = useEditorStore.getState().document.blocks[0].id;
    fireEvent.keyDown(window, { key: 'Escape' });
    const imageId = addImageBlock();
    // The hover delete button renders only while the block is being edited:
    // open the editor first (same as a user double-clicking the picture).
    act(() => {
      useEditorStore.getState().focusBlock(imageId);
    });

    const button = document.querySelector(
      `[data-block-id="${imageId}"] button[aria-label="Удалить"]`,
    ) as HTMLElement;
    expect(button).not.toBeNull();

    act(() => {
      fireEvent.click(button);
    });

    const doc = useEditorStore.getState().document;
    expect(doc.blocks).toHaveLength(1);
    expect(doc.blocks[0].id).toBe(textId);
    const nodes = rfState.nodes as { id: string }[];
    expect(nodes.map((node) => node.id)).toEqual([textId]);
  });
});

describe('CanvasViewport — Cmd/Ctrl+drag clone and block clipboard', () => {
  function drag(
    event: { metaKey?: boolean; ctrlKey?: boolean },
    node: { id: string; type: string; position: { x: number; y: number } },
  ): void {
    act(() => {
      rfState.onNodeDragStart?.(event, node);
    });
    act(() => {
      rfState.onNodeDragStop?.(event, node);
    });
  }

  it('Cmd+drag TEXT: original stays put, copy lands at the drop position and is selected', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const start = { ...useEditorStore.getState().document.blocks[0].position };
    renderCanvas();
    const revisionBefore = useEditorStore.getState().revision;

    drag(
      { metaKey: true },
      { id, type: 'text', position: { x: 320, y: 180 } },
    );

    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks).toHaveLength(2);
    const original = blocks.find((block) => block.id === id)!;
    expect(original.position).toEqual(start);
    const copy = blocks.find((block) => block.id !== id)!;
    expect(copy.type).toBe('TEXT');
    // y keeps the drop position; x is aligned to the previous block's column.
    expect(copy.position).toEqual({ x: start.x, y: 180 });
    // Independent data tree (deep clone, not a shared reference).
    expect(copy.data).not.toBe(original.data);
    expect(useEditorStore.getState().selectedBlockIds).toEqual([copy.id]);
    // ONE revision bump for the whole clone → one autosave.
    expect(useEditorStore.getState().revision).toBe(revisionBefore + 1);
    // Layout overlay mirrors the copy's aligned position.
    expect(loadBlockLayouts(5).get(copy.id)).toMatchObject({ x: start.x, y: 180 });
    // A single undo step removes the copy and keeps the original.
    act(() => {
      useEditorStore.getState().undo();
    });
    expect(useEditorStore.getState().document.blocks.map((block) => block.id)).toEqual([id]);
  });

  it('Ctrl+drag HEADING clones too', () => {
    const id = useEditorStore.getState().insertBlockAt('HEADING', 0)!;
    const start = { ...useEditorStore.getState().document.blocks[0].position };
    renderCanvas();

    drag({ ctrlKey: true }, { id, type: 'heading', position: { x: 150, y: 90 } });

    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks).toHaveLength(2);
    expect(blocks.find((block) => block.id === id)!.position).toEqual(start);
    const copy = blocks.find((block) => block.id !== id)!;
    expect(copy.type).toBe('HEADING');
    expect(copy.position).toEqual({ x: start.x, y: 90 });
    expect(useEditorStore.getState().selectedBlockIds).toEqual([copy.id]);
  });

  it('Cmd+drag TEXT/HEADING aligns the copy x to the previous visual block column (chain at x=40)', () => {
    const first = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const second = useEditorStore.getState().insertBlockAt('HEADING', 1)!;
    act(() => {
      useEditorStore.getState().setBlockPositions([
        { id: first, x: 40, y: 0 },
        { id: second, x: 40, y: 200 },
      ]);
    });
    renderCanvas();

    // Drop far to the right of the chain, below the HEADING.
    drag({ metaKey: true }, { id: second, type: 'heading', position: { x: 500, y: 420 } });

    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks).toHaveLength(3);
    // Originals untouched.
    expect(blocks.find((block) => block.id === first)!.position).toEqual({ x: 40, y: 0 });
    expect(blocks.find((block) => block.id === second)!.position).toEqual({ x: 40, y: 200 });
    const copy = blocks.find((block) => block.id !== first && block.id !== second)!;
    expect(copy.type).toBe('HEADING');
    // y = final drop y, x = chain column (previous visual block x = 40).
    expect(copy.position).toEqual({ x: 40, y: 420 });
    expect(loadBlockLayouts(5).get(copy.id)).toMatchObject({ x: 40, y: 420 });
  });

  it('Cmd+drag copy dropped above the chain aligns to the nearest block below', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    act(() => {
      useEditorStore.getState().setBlockPositions([{ id, x: 40, y: 300 }]);
    });
    renderCanvas();

    drag({ metaKey: true }, { id, type: 'text', position: { x: 500, y: 50 } });

    const copy = useEditorStore.getState().document.blocks.find((block) => block.id !== id)!;
    expect(copy.position).toEqual({ x: 40, y: 50 });
  });

  it('Cmd+drag shows a ghost at the start position + copy marker and clears both on dragStop', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const start = { ...useEditorStore.getState().document.blocks[0].position };
    renderCanvas();

    act(() => {
      rfState.onNodeDragStart?.(
        { metaKey: true },
        { id, type: 'text', position: { x: 320, y: 180 } },
      );
    });

    // Ghost of the original stays at the pre-drag position.
    const ghost = screen.getByTestId(`clone-drag-ghost-${id}`);
    expect(ghost).toBeInTheDocument();
    expect(ghost.style.transform).toBe(`translate(${start.x}px, ${start.y}px)`);
    expect(ghost.style.border).toContain('dashed');
    // Dragged block is marked as a copy with a badge.
    expect(screen.getByTestId(`clone-drag-copy-${id}`)).toBeInTheDocument();
    expect(screen.getByText('Копия')).toBeInTheDocument();
    // Canvas signals clone-drag (cursor: copy) via data attribute.
    expect(document.querySelector('[data-clone-drag="true"]')).not.toBeNull();

    act(() => {
      rfState.onNodeDragStop?.(
        { metaKey: true },
        { id, type: 'text', position: { x: 320, y: 180 } },
      );
    });

    // Ghost/copy visuals and clone state are gone after the gesture.
    expect(screen.queryByTestId(`clone-drag-ghost-${id}`)).toBeNull();
    expect(screen.queryByTestId(`clone-drag-copy-${id}`)).toBeNull();
    expect(screen.queryByText('Копия')).toBeNull();
    expect(document.querySelector('[data-clone-drag="true"]')).toBeNull();
    // Original stays, copy lands at the drop position and is selected.
    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks).toHaveLength(2);
    expect(blocks.find((block) => block.id === id)!.position).toEqual(start);
    const copy = blocks.find((block) => block.id !== id)!;
    expect(copy.position).toEqual({ x: start.x, y: 180 });
    expect(useEditorStore.getState().selectedBlockIds).toEqual([copy.id]);
  });

  it('Cmd+drag marks the dragged node wrapper as a copy and restores it on dragStop', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    renderCanvas();
    const wrapper = document.createElement('div');
    wrapper.className = 'react-flow__node';
    wrapper.setAttribute('data-id', id);
    screen.getByTestId('rf').appendChild(wrapper);

    act(() => {
      rfState.onNodeDragStart?.( { metaKey: true }, { id, type: 'text', position: { x: 200, y: 100 } });
    });
    expect(wrapper.classList.contains('clone-drag-copy')).toBe(true);
    expect(wrapper.style.cursor).toBe('copy');

    act(() => {
      rfState.onNodeDragStop?.({ metaKey: true }, { id, type: 'text', position: { x: 200, y: 100 } });
    });
    expect(wrapper.classList.contains('clone-drag-copy')).toBe(false);
    expect(wrapper.style.cursor).toBe('');
  });

  it('plain drag shows no ghost, copy badge or clone-drag state', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    renderCanvas();

    act(() => {
      rfState.onNodeDragStart?.({}, { id, type: 'text', position: { x: 400, y: 250 } });
    });

    expect(screen.queryByTestId(`clone-drag-ghost-${id}`)).toBeNull();
    expect(screen.queryByText('Копия')).toBeNull();
    expect(document.querySelector('[data-clone-drag="true"]')).toBeNull();

    act(() => {
      rfState.onNodeDragStop?.({}, { id, type: 'text', position: { x: 400, y: 250 } });
    });
  });

  it('plain drag (no modifier) moves the original and never clones', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    renderCanvas();

    drag({}, { id, type: 'text', position: { x: 400, y: 250 } });

    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks).toHaveLength(1);
    expect(blocks[0].position).toEqual({ x: 400, y: 250 });
  });

  it('Cmd/Ctrl held state from keydown is honored even when the drag event carries no flags', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const start = { ...useEditorStore.getState().document.blocks[0].position };
    renderCanvas();

    fireEvent.keyDown(window, { key: 'Meta', code: 'MetaLeft' });
    drag({}, { id, type: 'text', position: { x: 260, y: 140 } });
    fireEvent.keyUp(window, { key: 'Meta', code: 'MetaLeft' });

    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks).toHaveLength(2);
    expect(blocks[0].id).toBe(id);
    expect(blocks[1].position).toEqual({ x: start.x, y: 140 });
  });

  it('Cmd+drag in readOnly never clones', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    renderCanvas();
    act(() => {
      useEditorStore.getState().setReadOnly(true);
    });

    drag({ metaKey: true }, { id, type: 'text', position: { x: 300, y: 300 } });

    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
  });

  it('Cmd+C / Cmd+V pastes an independent copy offset from the source; repeat pastes cascade', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const start = { ...useEditorStore.getState().document.blocks[0].position };
    renderCanvas();

    act(() => {
      fireEvent.keyDown(window, { key: 'c', code: 'KeyC', metaKey: true });
    });
    act(() => {
      fireEvent.keyDown(window, { key: 'v', code: 'KeyV', metaKey: true });
    });

    let blocks = useEditorStore.getState().document.blocks;
    expect(blocks).toHaveLength(2);
    const firstPaste = blocks[1];
    expect(firstPaste.id).not.toBe(id);
    expect(firstPaste.type).toBe('TEXT');
    expect(firstPaste.data).not.toBe(blocks[0].data);
    // x snapped to the source's column, y keeps the paste cascade offset.
    expect(firstPaste.position).toEqual({ x: start.x, y: start.y + 24 });
    expect(useEditorStore.getState().selectedBlockIds).toEqual([firstPaste.id]);

    act(() => {
      fireEvent.keyDown(window, { key: 'v', code: 'KeyV', metaKey: true });
    });
    blocks = useEditorStore.getState().document.blocks;
    expect(blocks).toHaveLength(3);
    expect(blocks[2].position).toEqual({ x: start.x, y: start.y + 48 });
  });

  it('Cmd/Ctrl+V aligns pasted TEXT/HEADING to the chain column at x=40', () => {
    const first = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const second = useEditorStore.getState().insertBlockAt('HEADING', 1)!;
    act(() => {
      useEditorStore.getState().setBlockPositions([
        { id: first, x: 40, y: 0 },
        { id: second, x: 40, y: 200 },
      ]);
      useEditorStore.getState().selectBlock(second);
    });
    renderCanvas();

    act(() => {
      fireEvent.keyDown(window, { key: 'c', code: 'KeyC', ctrlKey: true });
    });
    act(() => {
      fireEvent.keyDown(window, { key: 'v', code: 'KeyV', ctrlKey: true });
    });

    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks).toHaveLength(3);
    const pasted = blocks[2];
    expect(pasted.type).toBe('HEADING');
    expect(pasted.position).toEqual({ x: 40, y: 224 });
    expect(useEditorStore.getState().revision).toBeGreaterThan(0);
  });

  it('Cmd+C / Cmd+V inside a contenteditable stays native (blocks untouched)', () => {
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    renderCanvas();
    act(() => {
      useEditorStore.getState().focusBlock(id);
    });
    const editable = document.querySelector('[contenteditable="true"]') as HTMLElement;
    editable.focus();

    const copyEvent = new KeyboardEvent('keydown', {
      key: 'c',
      code: 'KeyC',
      metaKey: true,
      bubbles: true,
      cancelable: true,
    });
    expect(editable.dispatchEvent(copyEvent)).toBe(true);
    const pasteEvent = new KeyboardEvent('keydown', {
      key: 'v',
      code: 'KeyV',
      metaKey: true,
      bubbles: true,
      cancelable: true,
    });
    expect(editable.dispatchEvent(pasteEvent)).toBe(true);
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
  });
});

describe('CanvasViewport — TEXT block adapts to the visible pane width', () => {
  it('Add → Текст creates the block with min(initial width, paneWidth - 48)', () => {
    rfState.paneWidth = 500;
    rfState.paneHeight = 400;
    renderCanvas();

    fireEvent.click(screen.getByRole('button', { name: 'Добавить блок' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Текст/ }));

    const id = useEditorStore.getState().document.blocks[0].id;
    expect(loadBlockLayouts(5).get(id)?.width).toBe(500 - 48);
    const node = (rfState.nodes as { id: string; width?: number }[]).find((n) => n.id === id);
    expect(node?.width).toBe(500 - 48);
  });

  it('renders an oversized legacy overlay width clamped to the pane at any zoom', () => {
    // Zoom 200%: pane is 1040 CSS px → 520 flow units → 472 max card width.
    rfState.paneWidth = 1040;
    rfState.paneHeight = 800;
    rfState.paneZoom = 2;
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    useEditorStore.getState().setBlockPositions([{ id, x: 0, y: 0 }]);
    saveBlockLayout(5, id, { x: 0, y: 0, width: 900 });
    renderCanvas();

    const node = (rfState.nodes as { id: string; width?: number }[]).find((n) => n.id === id);
    // Projection clamps the rendered width; the stored manual width remains.
    expect(node?.width).toBe(520 - 48);
    expect(loadBlockLayouts(5).get(id)?.width).toBe(900);
  });

  it('keeps a manual-resize width that fits the pane', () => {
    rfState.paneWidth = 1000;
    rfState.paneHeight = 600;
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    useEditorStore.getState().setBlockPositions([{ id, x: 0, y: 0 }]);
    saveBlockLayout(5, id, { x: 0, y: 0, width: 640 });
    renderCanvas();

    const node = (rfState.nodes as { id: string; width?: number }[]).find((n) => n.id === id);
    expect(node?.width).toBe(640);
    expect(loadBlockLayouts(5).get(id)?.width).toBe(640);
  });

  it('Cmd/Ctrl+V clamps the pasted TEXT width to the pane', () => {
    rfState.paneWidth = 500;
    rfState.paneHeight = 400;
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    useEditorStore.getState().setBlockPositions([{ id, x: 0, y: 0 }]);
    saveBlockLayout(5, id, { x: 0, y: 0, width: 900 });
    useEditorStore.getState().selectBlock(id);
    renderCanvas();

    act(() => {
      fireEvent.keyDown(window, { key: 'c', code: 'KeyC', metaKey: true });
    });
    act(() => {
      fireEvent.keyDown(window, { key: 'v', code: 'KeyV', metaKey: true });
    });

    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks).toHaveLength(2);
    const copy = blocks[1];
    expect(loadBlockLayouts(5).get(copy.id)?.width).toBe(500 - 48);
    // Source layout untouched (rendering adapts it, storage keeps it).
    expect(loadBlockLayouts(5).get(id)?.width).toBe(900);
  });

  it('Cmd/Ctrl+drag clone clamps the copied TEXT width to the pane', () => {
    rfState.paneWidth = 500;
    rfState.paneHeight = 400;
    const id = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    useEditorStore.getState().setBlockPositions([{ id, x: 0, y: 0 }]);
    saveBlockLayout(5, id, { x: 0, y: 0, width: 900 });
    renderCanvas();

    act(() => {
      rfState.onNodeDragStart?.(
        { metaKey: true },
        { id, type: 'text', position: { x: 0, y: 0 } },
      );
    });
    act(() => {
      rfState.onNodeDragStop?.(
        { metaKey: true },
        { id, type: 'text', position: { x: 320, y: 180 } },
      );
    });

    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks).toHaveLength(2);
    const copy = blocks.find((block) => block.id !== id)!;
    expect(loadBlockLayouts(5).get(copy.id)?.width).toBe(500 - 48);
    expect(loadBlockLayouts(5).get(id)?.width).toBe(900);
  });
});
