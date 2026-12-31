/**
 * Initial placement of a NEWLY ADDED block inside the VISIBLE working area.
 *
 * Regression for the reported defect: adding a
 * QUESTION_REFERENCE/SENTENCE_BUILDER (the card paints
 * `width: min(640px, 92vw)`) placed the block with the pane CENTRE as its
 * top-left corner, so the card appeared in the right part of the canvas instead
 * of below the existing content (and a 320 × 120 footprint could also run past
 * the working area's right/bottom edge).
 *
 * This harness drives the REAL Add flow (toolbar → picker → insert) against a
 * pane of a known size, so the WIRING is asserted (pane px → flow units at the
 * live zoom → appended below-existing slot → canonical document position →
 * React Flow node), not just the pure placement math.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import type { ReactNode } from 'react';
import { CanvasViewport } from './CanvasViewport';
import { TEXT_NODE_INITIAL_WIDTH } from './TextNode';
import { LessonEditorContext } from './LessonEditorContext';
import type { LessonEditorContextValue } from './LessonEditorContext';
import { useEditorStore } from '../model/editorStore';
import {
  INSERTION_PADDING,
  STACK_GAP,
  defaultBlockSizeForType,
  loadBlockLayouts,
  placementFootprintForType,
} from '../model/blockLayout';
import { createQuestionReferenceBlock } from '../model/adapters';
import { STICKY_NOTE_INITIAL_HEIGHT, STICKY_NOTE_INITIAL_WIDTH } from '../model/constants';
import { resetRegistry } from '../registry/blockRegistry';
import { registerAllBlocks } from '../registry';

const rfState = vi.hoisted(() => ({
  nodes: [] as { id: string; type: string; position: { x: number; y: number } }[],
  nodeTypes: {} as Record<string, (props: unknown) => ReactNode>,
  pane: { width: 1200, height: 700 },
  viewport: { x: 0, y: 0, zoom: 1 },
  /**
   * Live React Flow measurements per node id (flow units) — what the canvas
   * reads through `getInternalNode(id).measured` to reserve the REAL painted
   * footprint of a card.
   */
  measured: new Map<string, { width: number; height: number }>(),
}));

vi.mock('@xyflow/react', () => ({
  ReactFlowProvider: ({ children }: { children: ReactNode }) => children,
  useUpdateNodeInternals: () => vi.fn(),
  useReactFlow: () => ({
    screenToFlowPosition: (point: { x: number; y: number }) => ({ x: point.x + 10, y: point.y + 20 }),
    fitView: vi.fn().mockResolvedValue(true),
    getViewport: () => rfState.viewport,
    getNodes: () => [],
    getNode: (id: string) => rfState.nodes.find((n) => n.id === id),
    getNodesBounds: () => ({ x: 0, y: 0, width: 100, height: 50 }),
    getInternalNode: (id: string) => {
      const measured = rfState.measured.get(id);
      return measured == null ? null : { id, measured };
    },
    setNodes: () => undefined,
  }),
  useNodesInitialized: () => false,
  useViewport: () => rfState.viewport,
  useStoreApi: () => ({ getState: () => ({ nodeLookup: new Map(), setNodes: () => undefined }) }),
  // CanvasViewport reads the LIVE pane geometry through this single selector
  // contract: width/height are the pane's CSS pixels, transform is the
  // viewport transform. Everything else keeps the empty-store shape the other
  // canvas tests rely on.
  useStore: (selector: (state: unknown) => unknown) =>
    selector({
      nodes: [],
      nodeLookup: new Map(),
      width: rfState.pane.width,
      height: rfState.pane.height,
      transform: [rfState.viewport.x, rfState.viewport.y, rfState.viewport.zoom],
    }),
  ReactFlow: (props: {
    nodes: { id: string; type: string; data?: unknown; position?: { x: number; y: number } }[];
    nodeTypes?: Record<string, (props: { id: string; type: string; data?: unknown; position?: { x: number; y: number } }) => ReactNode>;
    children?: ReactNode;
    onPaneClick?: (event: React.MouseEvent) => void;
  }) => {
    rfState.nodes = props.nodes as typeof rfState.nodes;
    rfState.nodeTypes = (props.nodeTypes ?? {}) as typeof rfState.nodeTypes;
    return (
      <div data-testid="rf" onClick={(e) => {
        props.onPaneClick?.(e);
      }}>
        {props.nodes.map((node) => {
          const NodeComponent = rfState.nodeTypes[node.type];
          return NodeComponent ? <NodeComponent key={node.id} {...node} /> : null;
        })}
        {props.children}
      </div>
    );
  },
  Background: () => null,
  BackgroundVariant: { Dots: 'dots' },
  Controls: () => null,
  NodeResizeControl: () => null,
  NodeResizer: () => null,
  ResizeControlVariant: { Handle: 'handle', Line: 'line' },
  applyNodeChanges: (_changes: unknown[], nodes: unknown[]) => nodes,
}));

vi.mock('../../../shared/editor/toolbar', () => {
  return {
    EditorToolbar: ({
      onAddBlock,
      onToolChange,
      onStickyNoteColorSelect,
      openStickyPalette,
      onStickyPaletteOpened,
      stickyNotePlacementActive,
      pendingStickyColor,
    }: {
      onAddBlock: (tool: string) => void;
      onToolChange?: (tool: string) => void;
      onStickyNoteColorSelect?: (color: string, event?: { clientX: number; clientY: number }) => void;
      openStickyPalette?: boolean;
      onStickyPaletteOpened?: () => void;
      stickyNotePlacementActive?: boolean;
      pendingStickyColor?: string | null;
    }) => {
      const [paletteOpen, setPaletteOpen] = React.useState(false);
      React.useEffect(() => {
        if (!openStickyPalette) return;
        setPaletteOpen(true);
        onStickyPaletteOpened?.();
      }, [openStickyPalette, onStickyPaletteOpened]);

      return React.createElement('div', null,
        React.createElement('button', {
          'aria-label': 'Добавить блок',
          onClick: () => onAddBlock('TEXT')
        }),
        React.createElement('div', { role: 'menu' },
          React.createElement('div', {
            role: 'menuitem',
            onClick: () => onAddBlock('TEXT')
          }, 'Текст'),
          React.createElement('div', {
            role: 'menuitem',
            onClick: () => onAddBlock('IMAGE')
          }, 'Изображение'),
          React.createElement('div', {
            role: 'menuitem',
            onClick: () => onAddBlock('QUESTION_REFERENCE')
          }, 'Вопрос'),
          React.createElement('div', {
            role: 'menuitem',
            onClick: () => onAddBlock('STICKY_NOTE')
          }, 'Стикер')
        ),
        React.createElement('button', {
          'aria-label': 'Стикер',
          role: 'button',
          'aria-pressed': stickyNotePlacementActive,
          onClick: () => {
            onToolChange?.('sticky');
            setPaletteOpen((prev) => !prev);
          }
        }, 'Стикер'),
        React.createElement('button', {
          'aria-label': 'Рука',
          onClick: () => onToolChange?.('hand')
        }, 'Рука'),
        paletteOpen && React.createElement('button', {
          'aria-label': 'Выбрать цвет SUNSHINE',
          onClick: (event: React.MouseEvent<HTMLButtonElement>) => {
            onStickyNoteColorSelect?.('SUNSHINE', { clientX: event.clientX, clientY: event.clientY });
            setPaletteOpen(false);
          }
        }, 'SUNSHINE'),
        paletteOpen && React.createElement('button', {
          'aria-label': 'Выбрать цвет без координат',
          onClick: () => {
            onStickyNoteColorSelect?.('SUNSHINE', { clientX: 0, clientY: 0 });
            setPaletteOpen(false);
          }
        }, 'Keyboard color selection'),
        stickyNotePlacementActive && React.createElement('span', {
          'data-testid': 'pending-sticky-color',
          'data-color': pendingStickyColor || ''
        })
      );
    },
  };
});

// The two-step picker is reduced to its contract: it hands the flow the picked
// (activityId, questionId) pair — exactly what `handleQuestionSelected` gets.
vi.mock('./QuestionPickerModal', () => ({
  QuestionPickerModal: ({
    open,
    onSelect,
  }: {
    open: boolean;
    onSelect: (activityId: number, questionId: string) => void;
  }) =>
    open ? (
      <button data-testid="pick-question" onClick={() => onSelect(7, 'q-sentence')}>
        Выбрать
      </button>
    ) : null,
}));

vi.mock('../../content-studio/questions/hooks/useQuestions', () => ({
  useQuestion: () => ({
    data: {
      id: 'q-sentence',
      exerciseId: null,
      currentVersion: {
        questionType: 'SENTENCE_BUILDER',
        questionText: 'Соберите предложение',
        title: 'Соберите предложение',
        points: 2,
        sentenceBuilderContent: {
          tokens: [
            { id: 't1', text: 'мама' },
            { id: 't2', text: 'мыла' },
            { id: 't3', text: 'раму' },
          ],
        },
      },
      publishedVersion: null,
    },
    isLoading: false,
    error: null,
  }),
  useQuestionsByExercise: () => ({ data: [] }),
}));

vi.mock('../../content-studio/activities/hooks/useActivities', () => ({
  useActivities: () => ({ data: { content: [] }, isLoading: false, error: null }),
  useCreateActivity: () => ({ mutateAsync: vi.fn().mockResolvedValue({ id: 1 }), isPending: false }),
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

vi.mock('../api/lessonDocumentApi', () => ({
  lessonDocumentApi: {
    getDocument: vi.fn(),
    saveDraft: vi.fn().mockResolvedValue(undefined),
    uploadAsset: vi.fn(),
    downloadAsset: vi.fn().mockRejectedValue(new Error('no asset in unit test')),
  },
}));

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

/**
 * The canvas renders the question card, which reads the student view through
 * react-query (`useStudentQuestion`) — the harness needs a QueryClient (it is
 * part of the rendered tree, so a re-render keeps it).
 */
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

function canvas() {
  return (
    <QueryClientProvider client={queryClient}>
      <LessonEditorContext.Provider value={CONTEXT_VALUE}>
        <CanvasViewport />
      </LessonEditorContext.Provider>
    </QueryClientProvider>
  );
}

function renderCanvas(): ReturnType<typeof render> {
  return render(canvas());
}

/** The real Add flow: toolbar item → picker → `handleQuestionSelected`. */
function addQuestionCard(): void {
  fireEvent.click(screen.getByRole('menuitem', { name: /Вопрос/ }));
  fireEvent.click(screen.getByTestId('pick-question'));
}

function addTextCard(): void {
  fireEvent.click(screen.getByRole('menuitem', { name: /Текст/ }));
}

function addImageCard(): void {
  fireEvent.click(screen.getByRole('menuitem', { name: /Изображение/ }));
}

function lastBlockPosition(): { x: number; y: number } {
  const blocks = useEditorStore.getState().document.blocks;
  return { ...blocks[blocks.length - 1].position };
}

function renderedNodePosition(blockId: string): { x: number; y: number } | undefined {
  return rfState.nodes.find((node) => node.id === blockId)?.position;
}

function blockIdOfLastBlock(): string {
  const blocks = useEditorStore.getState().document.blocks;
  return blocks[blocks.length - 1].id;
}

describe('initial placement — a new block must fit the visible working area', () => {
  beforeEach(() => {
    resetRegistry();
    registerAllBlocks();
    localStorage.clear();
    useEditorStore.getState().reset();
    useEditorStore.getState().setReadOnly(false);
    rfState.nodes = [];
    rfState.pane = { width: 1200, height: 700 };
    rfState.viewport = { x: 0, y: 0, zoom: 1 };
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('lands a new SENTENCE_BUILDER below the content, wholly inside the pane', () => {
    renderCanvas();
    addQuestionCard();

    const size = defaultBlockSizeForType('QUESTION_REFERENCE');
    const blockId = blockIdOfLastBlock();
    const position = lastBlockPosition();

    // The first card starts at the visible pane's chain column + top inset —
    // NOT at the horizontal centre (the reported right-hand placement).
    expect(position).toEqual({ x: 0, y: INSERTION_PADDING });
    // The whole card is inside the working area — no clipping, no bottom-right
    // corner placement.
    expect(position.x).toBeGreaterThanOrEqual(0);
    expect(position.x + size.width).toBeLessThanOrEqual(1200);
    expect(position.y + size.height).toBeLessThanOrEqual(700);
    // The canonical position is what the canvas renders and what survives a
    // reload (document + layout overlay agree).
    expect(renderedNodePosition(blockId)).toEqual(position);
    expect(loadBlockLayouts(5).get(blockId)).toEqual(position);
  });

  it('appends a second question card below the first card in the same column', () => {
    // 1000-tall pane: both 400-tall cards plus the inset and STACK_GAP fit, so
    // the test can assert the strict below-existing contract (the 700-tall
    // production pane correctly falls back to the bounded in-pane slot).
    rfState.pane = { width: 1200, height: 1000 };
    renderCanvas();
    addQuestionCard();
    const first = lastBlockPosition();
    addQuestionCard();
    const second = lastBlockPosition();

    const size = defaultBlockSizeForType('QUESTION_REFERENCE');
    expect(second.x).toBe(first.x);
    expect(second.y).toBe(first.y + size.height + STACK_GAP);
    expect(second.x + size.width).toBeLessThanOrEqual(1200);
    expect(second.y + size.height).toBeLessThanOrEqual(1000);
    expect(renderedNodePosition(blockIdOfLastBlock())).toEqual(second);
  });

  it('keeps a second card in the same column and inside a short pane', () => {
    renderCanvas();
    addQuestionCard();
    const first = lastBlockPosition();
    addQuestionCard();
    const second = lastBlockPosition();

    const size = defaultBlockSizeForType('QUESTION_REFERENCE');
    expect(second.x).toBe(first.x);
    expect(second.y).toBeGreaterThan(first.y);
    expect(second.x + size.width).toBeLessThanOrEqual(1200);
  });

  it('fits the card at a zoom and pan other than the identity viewport', () => {
    rfState.viewport = { x: -300, y: -150, zoom: 1.5 };
    renderCanvas();
    addQuestionCard();

    // Visible pane in flow units: origin (200, 100), size 800 × 466.67.
    const size = defaultBlockSizeForType('QUESTION_REFERENCE');
    const position = lastBlockPosition();
    // Flow x = 0 is off-screen left at this camera, so the card starts at the
    // VISIBLE pane's left edge — not at the pane centre and not under the
    // global sidebar.
    expect(position).toEqual({ x: 200, y: 100 + INSERTION_PADDING });
    expect(position.x + size.width).toBeLessThanOrEqual(200 + 800);
  });

  it('centres a new IMAGE inside the visible pane with its REAL 760x580 footprint', () => {
    renderCanvas();
    addImageCard();

    const visible = { x: 0, y: 0, width: 1200, height: 700 };
    const size = placementFootprintForType('IMAGE', visible);
    expect(size).toEqual({ width: 760, height: 580 });
    const blockId = blockIdOfLastBlock();
    const position = lastBlockPosition();

    expect(position).toEqual({
      x: (1200 - size.width) / 2,
      y: (700 - size.height) / 2,
    });
    expect(position.x).toBeGreaterThanOrEqual(0);
    expect(position.y).toBeGreaterThanOrEqual(0);
    expect(position.x + size.width).toBeLessThanOrEqual(1200);
    expect(position.y + size.height).toBeLessThanOrEqual(700);
    expect(renderedNodePosition(blockId)).toEqual(position);
    expect(loadBlockLayouts(5).get(blockId)).toEqual(position);
  });

  it('centres a new IMAGE even before the pane reports its size (pane 0)', () => {
    const originalWidth = window.innerWidth;
    const originalHeight = window.innerHeight;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1400 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 900 });
    try {
      rfState.pane = { width: 0, height: 0 };
      renderCanvas();
      addImageCard();

      const visible = { x: 0, y: 0, width: 1400, height: 900 };
      const size = placementFootprintForType('IMAGE', visible);
      expect(size).toEqual({ width: 760, height: 580 });
      const blockId = blockIdOfLastBlock();
      const position = lastBlockPosition();
      expect(position).toEqual({
        x: (1400 - size.width) / 2,
        y: (900 - size.height) / 2,
      });
      expect(renderedNodePosition(blockId)).toEqual(position);
      expect(loadBlockLayouts(5).get(blockId)).toEqual(position);
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: originalHeight });
    }
  });

  it('centres a new IMAGE in a panned/zoomed visible pane', () => {
    rfState.viewport = { x: -300, y: -150, zoom: 1.5 };
    renderCanvas();
    addImageCard();

    // Visible pane in flow units: origin (200, 100), size 800 × 466.67.
    const visible = { x: 200, y: 100, width: 800, height: 700 / 1.5 };
    const size = placementFootprintForType('IMAGE', visible);
    expect(size).toEqual({ width: 760, height: 700 / 1.5 - 32 });
    const position = lastBlockPosition();
    expect(position.x).toBeCloseTo(visible.x + (visible.width - size.width) / 2, 5);
    expect(position.y).toBeCloseTo(visible.y + (visible.height - size.height) / 2, 5);
    expect(position.x).toBeGreaterThanOrEqual(visible.x);
    expect(position.y).toBeGreaterThanOrEqual(visible.y);
    expect(position.x + size.width).toBeLessThanOrEqual(visible.x + visible.width);
    expect(position.y + size.height).toBeLessThanOrEqual(visible.y + visible.height);
  });

  it('fits other block types through the same shared mechanism (TEXT regression)', () => {
    renderCanvas();
    addTextCard();

    const position = lastBlockPosition();
    expect(position).toEqual({ x: (1200 - TEXT_NODE_INITIAL_WIDTH) / 2, y: INSERTION_PADDING });
    expect(position.x + TEXT_NODE_INITIAL_WIDTH).toBeLessThanOrEqual(1200);
  });

  it('creates a sticky note through separate palette, color, and placement steps', async () => {
    renderCanvas();
    const initialBlockCount = useEditorStore.getState().document.blocks.length;

    // Step 1: open the palette through the + menu; do not spawn a cursor icon.
    fireEvent.click(screen.getByRole('menuitem', { name: 'Стикер' }));
    expect(useEditorStore.getState().document.blocks).toHaveLength(initialBlockCount);
    expect(screen.queryByTestId('pending-sticky-color')).toBeNull();
    expect(screen.queryByTestId('sticky-placement-preview')).toBeNull();
    expect(screen.getByRole('button', { name: 'Выбрать цвет SUNSHINE' })).toBeInTheDocument();

    // Step 2: choosing a color activates the cursor preview, but creates no block.
    fireEvent.click(screen.getByRole('button', { name: 'Выбрать цвет SUNSHINE' }), {
      clientX: 610,
      clientY: 370,
    });
    expect(useEditorStore.getState().document.blocks).toHaveLength(initialBlockCount);
    expect(screen.getByTestId('pending-sticky-color')).toHaveAttribute('data-color', 'SUNSHINE');
    expect(screen.getByTestId('sticky-placement-preview')).toHaveStyle({
      left: '582px',
      top: '342px',
      width: '56px',
      height: '56px',
    });

    // Step 3: a canvas click creates and focuses the full-sized note at that point.
    const canvas = screen.getByTestId('rf');
    fireEvent.click(canvas, { clientX: 610, clientY: 370, bubbles: true });

    const blockId = blockIdOfLastBlock();
    const expected = {
      x: 510,
      y: 280,
      width: STICKY_NOTE_INITIAL_WIDTH,
      height: STICKY_NOTE_INITIAL_HEIGHT,
    };
    expect(expected).toMatchObject({ width: 220, height: 220 });
    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks[blocks.length - 1]?.type).toBe('STICKY_NOTE');
    expect(lastBlockPosition()).toEqual({ x: expected.x, y: expected.y });
    expect(renderedNodePosition(blockId)).toEqual({ x: expected.x, y: expected.y });
    expect(loadBlockLayouts(5).get(blockId)).toEqual({
      x: expected.x,
      y: expected.y,
      width: expected.width,
      height: expected.height,
    });
    expect(useEditorStore.getState().focusedBlockId).toBe(blockId);
    expect(screen.queryByTestId('pending-sticky-color')).toBeNull();
    expect(screen.queryByTestId('sticky-placement-preview')).toBeNull();
    const textarea = await screen.findByRole('textbox', { name: 'Заметка' });
    await waitFor(() => expect(document.activeElement).toBe(textarea));
  });

  it('cancels sticky placement when another canvas tool is selected', () => {
    renderCanvas();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Стикер' }));
    fireEvent.click(screen.getByRole('button', { name: 'Выбрать цвет SUNSHINE' }), {
      clientX: 610,
      clientY: 370,
    });

    expect(screen.getByTestId('sticky-placement-preview')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Рука' }));

    expect(screen.queryByTestId('pending-sticky-color')).toBeNull();
    expect(screen.queryByTestId('sticky-placement-preview')).toBeNull();
    expect(useEditorStore.getState().document.blocks).toHaveLength(0);
  });

  it('places on left pointer-down and ignores non-left pointer-down', () => {
    renderCanvas();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Стикер' }));
    fireEvent.click(screen.getByRole('button', { name: 'Выбрать цвет SUNSHINE' }), {
      clientX: 610,
      clientY: 370,
    });

    const canvas = screen.getByTestId('rf');
    fireEvent.pointerDown(canvas, { button: 2, clientX: 500, clientY: 500 });
    expect(useEditorStore.getState().document.blocks).toHaveLength(0);

    fireEvent.pointerDown(canvas, { button: 0, clientX: 610, clientY: 370 });
    const blockId = blockIdOfLastBlock();
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
    expect(lastBlockPosition()).toEqual({ x: 510, y: 280 });
    expect(useEditorStore.getState().focusedBlockId).toBe(blockId);
    expect(screen.queryByTestId('sticky-placement-preview')).toBeNull();
  });

  it('centers the sticky preview when the color is selected without pointer coordinates', () => {
    renderCanvas();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Стикер' }));
    fireEvent.click(screen.getByRole('button', { name: 'Выбрать цвет без координат' }));

    expect(screen.getByTestId('sticky-placement-preview')).toHaveStyle({
      left: `${Math.round(window.innerWidth / 2) - 28}px`,
      top: `${Math.round(window.innerHeight / 2) - 28}px`,
    });
  });

  it('does not re-place the card after the geometry settles (one-shot placement)', () => {
    const view = renderCanvas();
    addQuestionCard();
    const blockId = blockIdOfLastBlock();
    const position = lastBlockPosition();

    view.rerender(canvas());

    expect(lastBlockPosition()).toEqual(position);
    expect(loadBlockLayouts(5).get(blockId)).toEqual(position);
    expect(loadBlockLayouts(5).size).toBe(1);
  });
});

/**
 * THE REPORTED DEFECT (wiring level): a newly added text QUESTION_REFERENCE
 * (INPUT / FILL_GAPS) covered the lower part of the block above it — a tall
 * SENTENCE_BUILDER "Соберите предложение".
 *
 * The Add flow (`handleQuestionSelected` → `computeAppendedBlockPlacement`)
 * reserved the existing blocks from their LIVE measurements and placed the new
 * card below them. The old placement clamped the row into the visible pane
 * and returned the least-overlap slot when the pane could not hold the card —
 * i.e. it deliberately placed the new card ON TOP of the SENTENCE_BUILDER.
 *
 * The assertions compare the REAL rectangles (width AND height) of the painted
 * cards, never a single coordinate.
 */
describe('initial placement — a new question card never covers the block above it', () => {
  beforeEach(() => {
    resetRegistry();
    registerAllBlocks();
    localStorage.clear();
    useEditorStore.getState().reset();
    useEditorStore.getState().setReadOnly(false);
    rfState.nodes = [];
    rfState.measured = new Map();
    rfState.pane = { width: 1200, height: 700 };
    rfState.viewport = { x: 0, y: 0, zoom: 1 };
  });

  afterEach(() => {
    localStorage.clear();
  });

  /** Strict area overlap: edge-touching rectangles are FREE. */
  function rectsOverlap(a: { x: number; y: number; width: number; height: number }, b: {
    x: number;
    y: number;
    width: number;
    height: number;
  }): boolean {
    return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  }

  /** A SENTENCE_BUILDER card painted on the canvas, 580 tall. */
  const PAINTED_SENTENCE_BUILDER = { width: 640, height: 580 };

  function insertSentenceBuilder(): string {
    const block = createQuestionReferenceBlock(7, 'q-sentence');
    block.position = { x: 0, y: 16 };
    useEditorStore.getState().insertExistingBlock(block);
    // The canvas measured the card: 580 tall (the SentenceBuilderPlayer is
    // content-driven), not the 400 px per-type floor.
    rfState.measured.set(block.id, { ...PAINTED_SENTENCE_BUILDER });
    return block.id;
  }

  it('places the new card BELOW the painted SENTENCE_BUILDER', () => {
    renderCanvas();
    const sentenceBuilderId = insertSentenceBuilder();
    addQuestionCard();

    const position = lastBlockPosition();
    const size = defaultBlockSizeForType('QUESTION_REFERENCE');

    // The real rectangles of the two painted cards.
    const paintedAbove = { x: 0, y: 16, ...PAINTED_SENTENCE_BUILDER };
    const paintedNew = { ...position, ...size };
    expect(rectsOverlap(paintedNew, paintedAbove)).toBe(false);
    // Below the painted body of the block above (the standard stack gap).
    expect(position.y).toBeGreaterThanOrEqual(paintedAbove.y + paintedAbove.height);
    // The chain column is preserved.
    expect(position.x).toBe(0);
    // The block above did not move.
    const above = useEditorStore.getState().document.blocks.find((b) => b.id === sentenceBuilderId);
    expect(above?.position).toEqual({ x: 0, y: 16 });
  });

  it('keeps the canonical position, the React Flow node and the overlay in sync', () => {
    renderCanvas();
    insertSentenceBuilder();
    addQuestionCard();

    const newBlockId = blockIdOfLastBlock();
    const position = lastBlockPosition();
    // The canonical document position is the single source of coordinates …
    expect(position.y).toBeGreaterThanOrEqual(16 + PAINTED_SENTENCE_BUILDER.height);
    // … and it is what the canvas renders …
    expect(renderedNodePosition(newBlockId)).toEqual(position);
    // … and what survives a reload (the layout overlay mirrors it).
    expect(loadBlockLayouts(5).get(newBlockId)).toEqual(position);
  });
});

describe('CanvasControls — bottom-right anchor', () => {
  beforeEach(() => {
    resetRegistry();
    registerAllBlocks();
    localStorage.clear();
    useEditorStore.getState().reset();
    useEditorStore.getState().setReadOnly(false);
    rfState.pane = { width: 1200, height: 700 };
    rfState.viewport = { x: 0, y: 0, zoom: 1 };
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('anchors to the bottom-right of the canvas, outside the ReactFlow transform', () => {
    renderCanvas();

    const controls = screen.getByTestId('canvas-controls');
    // Absolute inside the canvas's `position: relative` box. `left: auto`
    // cancels the shared bottom-left default so the strip sits at the right
    // edge instead of against the MainLayout sidebar.
    expect(controls).toHaveStyle({
      position: 'absolute',
      left: 'auto',
      right: '24px',
      bottom: '24px',
    });
    // Sibling of the ReactFlow surface, never its descendant: the viewport
    // pan/zoom transform must not move or scale the controls.
    expect(screen.getByTestId('rf').contains(controls)).toBe(false);
  });
});
