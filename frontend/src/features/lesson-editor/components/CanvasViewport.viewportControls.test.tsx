/**
 * Viewport interaction contract for the lesson canvas:
 *  - LMB on empty pane never pans in SELECT (middle button only);
 *  - explicit HAND tool or Space+LMB allows left-button pan;
 *  - wheel does not zoom; Ctrl+wheel / pinch zoom is available while editing;
 *  - read-only mode disables pan/zoom and node dragging completely;
 *  - initial viewport is always identity (0, 0, zoom 1), never restored from
 *    localStorage, and «Сбросить вид» returns to identity;
 *  - pan offsets are clamped to ±300.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { CanvasViewport } from './CanvasViewport';
import { LessonEditorContext } from './LessonEditorContext';
import type { LessonEditorContextValue } from './LessonEditorContext';
import { useEditorStore } from '../model/editorStore';
import { loadBlockLayouts, saveBlockLayout } from '../model/blockLayout';
import {
  CONTENT_VIEW_PADDING,
  contentBottomPanReserve,
} from '../model/viewportPersistence';
import {
  requestCanvasViewportReset,
  setCanvasTemporaryPan,
  setCanvasTool,
  useCanvasToolStore,
} from '../model/canvasTool';
import { resetRegistry } from '../registry/blockRegistry';
import { registerAllBlocks } from '../registry';

const rfState = vi.hoisted(() => ({
  setViewport: vi.fn(),
  props: null as Record<string, unknown> | null,
  pane: { width: 1200, height: 700 },
  currentViewport: { x: 0, y: 0, zoom: 1 },
}));

vi.mock('@xyflow/react', () => ({
  ReactFlowProvider: ({ children }: { children: ReactNode }) => children,
  useReactFlow: () => ({
    setViewport: rfState.setViewport,
    fitView: vi.fn().mockResolvedValue(true),
    zoomTo: vi.fn().mockResolvedValue(true),
    getViewport: () => rfState.currentViewport,
    getNodes: () => [],
    getNode: () => undefined,
    getNodesBounds: () => ({ x: 0, y: 0, width: 100, height: 50 }),
    getInternalNode: () => null,
    screenToFlowPosition: (p: { x: number; y: number }) => p,
  }),
  useViewport: () => rfState.currentViewport,
  useStore: (selector: (state: unknown) => unknown) =>
    selector({
      nodes: [],
      nodeLookup: new Map(),
      width: rfState.pane.width,
      height: rfState.pane.height,
      transform: [rfState.currentViewport.x, rfState.currentViewport.y, rfState.currentViewport.zoom],
    }),
  useStoreApi: () => ({
    getState: () => ({ nodeLookup: new Map(), setNodes: () => undefined }),
  }),
  ReactFlow: (props: Record<string, unknown> & { children?: ReactNode }) => {
    rfState.props = props;
    return <div data-testid="rf">{props.children}</div>;
  },
  Background: () => null,
  BackgroundVariant: { Dots: 'dots' },
  applyNodeChanges: (_changes: unknown[], nodes: unknown[]) => nodes,
  NodeResizeControl: () => null,
  NodeResizer: () => null,
  ResizeControlVariant: { Handle: 'handle', Line: 'line' },
}));

vi.mock('../../../shared/editor/toolbar', () => ({
  EditorToolbar: () => <div data-testid="editor-toolbar" />,
}));

vi.mock('../../content-studio/activities/hooks/useActivities', () => ({
  useActivities: () => ({ data: { content: [] }, isLoading: false, error: null }),
  useCreateActivity: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock('../../content-studio/questions/hooks/useQuestions', () => ({
  useQuestionsByExercise: () => ({ data: [] }),
}));

vi.mock('./QuestionPickerModal', () => ({
  QuestionPickerModal: () => null,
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

function renderCanvas(readOnly = false): ReturnType<typeof render> {
  return render(
    <LessonEditorContext.Provider value={{ ...CONTEXT_VALUE, readOnly }}>
      <CanvasViewport />
    </LessonEditorContext.Provider>,
  );
}

beforeEach(() => {
  resetRegistry();
  registerAllBlocks();
  localStorage.clear();
  rfState.setViewport.mockClear();
  rfState.props = null;
  rfState.pane = { width: 1200, height: 700 };
  rfState.currentViewport = { x: 0, y: 0, zoom: 1 };
  useCanvasToolStore.setState({
    tool: 'select',
    temporaryPan: false,
    viewportResetToken: 0,
  });
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
});

afterEach(() => {
  localStorage.clear();
  useCanvasToolStore.setState({
    tool: 'select',
    temporaryPan: false,
    viewportResetToken: 0,
  });
});

describe('CanvasViewport — pan/zoom pointer contract', () => {
  it('initialises the viewport to identity and ignores legacy saved viewport data', () => {
    localStorage.setItem(
      'schoolpoint:editor:viewport:lesson:5',
      JSON.stringify({ x: 200, y: -150, zoom: 2 }),
    );
    renderCanvas();

    expect(rfState.setViewport).toHaveBeenCalledWith(
      { x: 0, y: 0, zoom: 1 },
      { duration: 0 },
    );
    // Legacy viewport key is never overwritten.
    expect(localStorage.getItem('schoolpoint:editor:viewport:lesson:5')).toContain('"zoom":2');
  });

  it('SELECT: left click does not pan; middle button can pan', () => {
    renderCanvas();
    expect(rfState.props?.panOnDrag).toEqual([1]);
    expect(rfState.props?.panActivationKeyCode).toBeNull();
  });

  it('HAND and Space+LMB enable left-button panning', () => {
    renderCanvas();
    act(() => {
      setCanvasTool('hand');
    });
    expect(rfState.props?.panOnDrag).toEqual([0, 1]);

    act(() => {
      setCanvasTool('select');
      setCanvasTemporaryPan(true);
    });
    expect(rfState.props?.panOnDrag).toEqual([0, 1]);
  });

  it('wheel scroll is native; zoom is available only via Ctrl+wheel/pinch while editing', () => {
    renderCanvas();
    expect(rfState.props?.zoomOnScroll).toBe(false);
    expect(rfState.props?.panOnScroll).toBe(false);
    expect(rfState.props?.zoomOnPinch).toBe(true);
    expect(rfState.props?.zoomActivationKeyCode).toBeNull();
    expect(rfState.props?.zoomOnDoubleClick).toBe(false);
  });

  it('clamps pan offsets to ±300 on viewport moves', () => {
    renderCanvas();
    const onMove = rfState.props?.onMove as
      | ((event: null, viewport: { x: number; y: number; zoom: number }) => void)
      | undefined;
    expect(onMove).toBeTypeOf('function');

    act(() => {
      onMove?.(null, { x: 750, y: -900, zoom: 1 });
    });
    expect(rfState.setViewport).toHaveBeenLastCalledWith(
      { x: 300, y: -300, zoom: 1 },
      { duration: 0 },
    );

    rfState.setViewport.mockClear();
    act(() => {
      onMove?.(null, { x: 120, y: -80, zoom: 1 });
    });
    expect(rfState.setViewport).not.toHaveBeenCalled();
  });

  it('«Сбросить вид» resets pan to (0, 0) and zoom to 1', () => {
    renderCanvas();
    rfState.setViewport.mockClear();
    act(() => {
      requestCanvasViewportReset();
    });
    expect(rfState.setViewport).toHaveBeenCalledWith(
      { x: 0, y: 0, zoom: 1 },
      { duration: 0 },
    );
  });

  it('allows panning below content bounds while keeping the top/left clamp', () => {
    const store = useEditorStore.getState();
    const id = store.insertBlockAt('TEXT', 0);
    expect(id).not.toBeNull();
    store.setBlockPositions([{ id: id!, x: 0, y: 0 }]);
    saveBlockLayout(5, id!, { x: 0, y: 0, width: 600, height: 1200 });
    expect(loadBlockLayouts(5).get(id!)?.height).toBe(1200);
    renderCanvas();

    const onMove = rfState.props?.onMove as
      | ((event: null, viewport: { x: number; y: number; zoom: number }) => void)
      | undefined;
    expect(onMove).toBeTypeOf('function');
    rfState.setViewport.mockClear();

    // Previously the lower clamp stopped at the content bottom (y = -524 at
    // identity x). A pan further below content is now accepted and stays put.
    act(() => {
      onMove?.(null, { x: CONTENT_VIEW_PADDING, y: -600, zoom: 1 });
    });
    expect(rfState.setViewport).not.toHaveBeenCalled();

    // The bottom clamp still stops after the reserve — not at the content edge.
    act(() => {
      onMove?.(null, { x: CONTENT_VIEW_PADDING, y: -9999, zoom: 1 });
    });
    const reserve = contentBottomPanReserve(rfState.pane.height);
    expect(rfState.setViewport).toHaveBeenLastCalledWith(
      {
        x: CONTENT_VIEW_PADDING,
        y:
          rfState.pane.height -
          CONTENT_VIEW_PADDING -
          1200 -
          reserve,
        zoom: 1,
      },
      { duration: 0 },
    );

    // Top clamp remains intact: content cannot be dragged past the top padding.
    act(() => {
      onMove?.(null, { x: CONTENT_VIEW_PADDING, y: 500, zoom: 1 });
    });
    expect(rfState.setViewport).toHaveBeenLastCalledWith(
      { x: CONTENT_VIEW_PADDING, y: CONTENT_VIEW_PADDING, zoom: 1 },
      { duration: 0 },
    );
  });

  it('keeps the bottom reserve when content shrinks instead of snapping to its edge', () => {
    const store = useEditorStore.getState();
    const id = store.insertBlockAt('TEXT', 0);
    expect(id).not.toBeNull();
    store.setBlockPositions([{ id: id!, x: 0, y: 400 }]);
    saveBlockLayout(5, id!, { x: 0, y: 400, width: 600, height: 800 });
    renderCanvas();

    // The viewport was panned to the bottom of the 1200px-tall content.
    rfState.currentViewport = { x: CONTENT_VIEW_PADDING, y: -874, zoom: 1 };
    rfState.setViewport.mockClear();

    // Block moves up: content bottom shrinks 1200 → 800.
    act(() => {
      useEditorStore.getState().setBlockPositions([{ id: id!, x: 0, y: 0 }]);
    });

    const reserve = contentBottomPanReserve(rfState.pane.height);
    const expectedY = rfState.pane.height - CONTENT_VIEW_PADDING - 800 - reserve;
    expect(rfState.setViewport).toHaveBeenLastCalledWith(
      { x: CONTENT_VIEW_PADDING, y: expectedY, zoom: 1 },
      { duration: 0 },
    );
    // Not the old content-edge snap (700 - 24 - 800 = -124): the reserve is
    // visible below the content after the shrink.
    expect(expectedY).toBeLessThan(700 - CONTENT_VIEW_PADDING - 800);
    expect(800 + expectedY).toBe(rfState.pane.height - CONTENT_VIEW_PADDING - reserve);
  });

  it('read-only mode disables pan, zoom and canvas controls', () => {
    renderCanvas(true);
    expect(rfState.props?.panOnDrag).toBe(false);
    expect(rfState.props?.zoomOnScroll).toBe(false);
    expect(rfState.props?.zoomOnPinch).toBe(false);
    expect(rfState.props?.zoomOnDoubleClick).toBe(false);
    expect(rfState.props?.nodesDraggable).toBe(false);
    expect(screen.queryByTestId('canvas-controls')).toBeNull();
  });
});
