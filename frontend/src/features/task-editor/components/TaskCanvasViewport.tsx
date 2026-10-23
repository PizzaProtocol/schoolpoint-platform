import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Box, Button, Typography, useTheme } from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import {
  Background,
  BackgroundVariant,
  ReactFlow,
  ReactFlowProvider,
  applyNodeChanges,
  useReactFlow,
  useUpdateNodeInternals,
} from '@xyflow/react';
import type {
  Node,
  NodeChange,
  NodeTypes,
  OnMove,
  OnNodeDrag,
  OnNodesChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { TaskTextNode } from './TaskTextNode';
import { TaskMathNode } from './TaskMathNode';
import { TaskQuestionGroupNode } from './TaskQuestionGroupNode';
import { EditorToolbar, type EditorTool } from '../../../shared/editor/toolbar';
import {
  CanvasControls,
  CanvasZoomInput,
  DEFAULT_MAX_ZOOM,
  DEFAULT_MIN_ZOOM,
  stepZoom,
} from '../../../shared/editor/canvas';
import { AnswerPropertiesPanel } from './AnswerPropertiesPanel';
import { AlignmentGuides } from './AlignmentGuides';
import { SelectionActionToolbar } from './SelectionActionToolbar';
import { useCanvasHotkeys } from '../hooks/useCanvasHotkeys';
import { useAddBlockCommand } from '../hooks/useAddBlockCommand';
import {
  useTaskEditorBlocks,
  useTaskEditorSelectedIds,
  useTaskEditorFocusedBlockId,
  useTaskEditorStore,
  useTaskEditorDocument,
} from '../model/editorStore';
import { useQuestion } from '../../content-studio/questions/hooks/useQuestions';
import { SentenceBuilderPlayer } from '../../question-player/ui/SentenceBuilderPlayer';
import { taskNodesToCanvasNodes, type TaskCanvasNodeData } from '../model/canvasAdapter';
import {
  calculateBounds,
  calculateAlignment,
  type Bounds,
  type AlignmentGuide,
} from '../model/alignmentEngine';
import { reportAsyncFailure } from '../../../shared/lib/browser/thirdPartyExtensionErrors';

const nodeTypes: NodeTypes = {
  text: TaskTextNode,
  math: TaskMathNode,
  question: TaskQuestionGroupNode,
};

function TaskCanvasContent(): ReactNode {
  const theme = useTheme();
  const dark = theme.palette.mode === 'dark';
  const { fitView, getViewport, zoomTo } = useReactFlow();

  // ── Canvas nav controls collapse state (persisted) ──────
  const [isNavCollapsed, setIsNavCollapsed] = useState(() => {
    try {
      return localStorage.getItem('schoolpoint:editor:canvas_controls_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const handleToggleNavCollapse = useCallback(() => {
    setIsNavCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('schoolpoint:editor:canvas_controls_collapsed', String(next));
      } catch { /* noop */ }
      return next;
    });
  }, []);

  const blocks = useTaskEditorBlocks();
  const focusedBlockId = useTaskEditorFocusedBlockId();
  const selectedBlockIds = useTaskEditorSelectedIds();
  const focusNode = useTaskEditorStore((s) => s.focusNode);
  const clearSelection = useTaskEditorStore((s) => s.clearSelection);

  const liveDragIdsRef = useRef(new Set<string>());
  const prevNodesRef = useRef<Node<TaskCanvasNodeData>[]>([]);
  const updateNodeInternals = useUpdateNodeInternals();

  const [alignmentGuides, setAlignmentGuides] = useState<AlignmentGuide[]>([]);
  const [viewport, setViewport] = useState({ x: 0, y: 0, zoom: 1 });
  const [activeTool, setActiveTool] = useState<EditorTool>('select');

  const { activeEditorTool, handleToolSwitch } = useCanvasHotkeys({ toolMode: activeTool, setEditorTool: setActiveTool });
  const addBlock = useAddBlockCommand();

  // Tracks initial positions of ALL selected nodes when a multi-drag begins.
  // Used to compute cumulative delta from the drag start, not frame-to-frame.
  const multiDragRef = useRef<{
    initialPositions: Map<string, { x: number; y: number }>;
  } | null>(null);

  const resizeAxesRef = useRef(new Map<string, { width: boolean; height: boolean }>());

  const nodesFromStore: Node<TaskCanvasNodeData>[] = useMemo(() => {
    return taskNodesToCanvasNodes(
      blocks,
      selectedBlockIds,
      focusedBlockId,
      // eslint-disable-next-line react-hooks/refs -- intentional: read ref for node position cache stability
      prevNodesRef.current,
    );
  }, [blocks, selectedBlockIds, focusedBlockId]);

  const [nodes, setNodes] = useState<Node<TaskCanvasNodeData>[]>(nodesFromStore);

  // Sync nodes state when the store-derived computation changes.
  // This ensures React Flow receives fresh nodes when blocks/selection/layouts change,
  // while also allowing handleNodesChange to apply internal changes (dimensions, drag).
  //
  // During an active drag, we skip this sync. handleNodesChange already updates
  // both the local ReactFlow state and the Zustand store atomically. Allowing
  // useEffect to overwrite local state mid-drag creates NEW node objects via
  // taskNodesToCanvasNodes, which forces ReactFlow to reconcile during an active
  // drag and can lose internal drag tracking — causing children to "snap back"
  // or groups to split visually.
  useEffect(() => {
    if (liveDragIdsRef.current.size > 0) {
      return;
    }
    setNodes(nodesFromStore);
  }, [nodesFromStore]);

  useLayoutEffect(() => {
    prevNodesRef.current = nodes;
  });

  const handleViewportMove: OnMove = useCallback((_, vp) => {
    setViewport({ x: vp.x, y: vp.y, zoom: vp.zoom });
  }, []);

  const getNodeBounds = useCallback((node: Node<TaskCanvasNodeData>, allNodes: Node<TaskCanvasNodeData>[]): Bounds | null => {
    const measured = node.measured;
    if (!measured?.width || !measured?.height) return null;

    if (node.type === 'question' && node.data.kind === 'question') {
      const childNodes = node.data.contentNodes ?? [];

      if (childNodes.length === 0) {
        return calculateBounds(node.position.x, node.position.y, measured.width, measured.height);
      }

      let minX = node.position.x;
      let minY = node.position.y;
      let maxX = node.position.x + measured.width;
      let maxY = node.position.y + measured.height;

      for (const child of childNodes) {
        const childNode = allNodes.find((n) => n.id === child.id);
        if (childNode?.measured?.width && childNode?.measured?.height) {
          const childRight = childNode.position.x + childNode.measured.width;
          const childBottom = childNode.position.y + childNode.measured.height;
          if (childNode.position.x < minX) minX = childNode.position.x;
          if (childNode.position.y < minY) minY = childNode.position.y;
          if (childRight > maxX) maxX = childRight;
          if (childBottom > maxY) maxY = childBottom;
        }
      }

      return calculateBounds(minX, minY, maxX - minX, maxY - minY);
    }

    return calculateBounds(node.position.x, node.position.y, measured.width, measured.height);
  }, []);

  const handleNodesChange: OnNodesChange = useCallback(
    (changes) => {
      // Apply ALL changes to React Flow nodes (dimensions, position, drag, etc.).
      const nextNodes = applyNodeChanges(changes as NodeChange<Node<TaskCanvasNodeData>>[], nodes);
      setNodes(nextNodes);

      const positionUpdates: { id: string; position: { x: number; y: number } }[] = [];
      const dimensionUpdates: { id: string; width: number; height: number }[] = [];
      let currentAlignmentGuides: AlignmentGuide[] = [];
      let snapDeltaX = 0;
      let snapDeltaY = 0;

      for (const change of changes) {
        if (change.type === 'position' && change.position && change.id) {
          if (!liveDragIdsRef.current.has(change.id)) {
            liveDragIdsRef.current.add(change.id);
          }

          const canvasNode = nextNodes.find((n) => n.id === change.id);
          const storeState = useTaskEditorStore.getState();
          const storeNodes = storeState.document.nodes;

          // --- Multi-drag: propagate delta to ALL other selected nodes ---
          // ReactFlow only generates position changes for the dragged node.
          // We must explicitly move other selected nodes (and their children)
          // so the whole selection moves together.
          //
          // Delta is computed from the INITIAL position (captured once when
          // drag starts) to avoid cumulative drift from frame-to-frame math.
          if (canvasNode?.selected) {
            // Lazily capture initial positions for the entire selection on
            // the first position change of a drag sequence.
            if (multiDragRef.current == null) {
              const initialPositions = new Map<string, { x: number; y: number }>();
              for (const n of nextNodes) {
                if (n.selected) {
                  const sn = storeNodes.find((s) => s.id === n.id);
                  initialPositions.set(n.id, { ...(sn?.position ?? n.position) });
                }
              }
              // Capture initial positions for question-group children so they
              // move by the same total delta as their parent, not by
              // currentStorePos + totalDelta (which double-counts previous deltas).
              for (const n of nextNodes) {
                if (n.selected && n.type === 'question' && n.data.kind === 'question') {
                  const children = [
                    ...(n.data.contentNodes ?? []),
                  ];
                  for (const child of children) {
                    if (!initialPositions.has(child.id)) {
                      const sc = storeNodes.find((s) => s.id === child.id);
                      initialPositions.set(child.id, { ...(sc?.position ?? child.position) });
                    }
                  }
                }
              }
              multiDragRef.current = { initialPositions };
            }

            const initialPos = multiDragRef.current.initialPositions.get(change.id);
            if (initialPos) {
              const deltaX = change.position.x - initialPos.x;
              const deltaY = change.position.y - initialPos.y;

              if (deltaX !== 0 || deltaY !== 0) {
                // Calculate alignment for multi-selection
                const selectedNodes = nextNodes.filter((n) => n.selected && n.id !== change.id);
                const movingBoundsList: Bounds[] = [];

                for (const n of selectedNodes) {
                  const bounds = getNodeBounds(n, nextNodes);
                  if (bounds) movingBoundsList.push(bounds);
                }

                const mainBounds = getNodeBounds(canvasNode, nextNodes);
                if (mainBounds) movingBoundsList.push(mainBounds);

                if (movingBoundsList.length > 0) {
                  const groupBounds: Bounds = {
                    left: Math.min(...movingBoundsList.map((b) => b.left)),
                    top: Math.min(...movingBoundsList.map((b) => b.top)),
                    right: Math.max(...movingBoundsList.map((b) => b.right)),
                    bottom: Math.max(...movingBoundsList.map((b) => b.bottom)),
                    centerX: (Math.min(...movingBoundsList.map((b) => b.left)) + Math.max(...movingBoundsList.map((b) => b.right))) / 2,
                    centerY: (Math.min(...movingBoundsList.map((b) => b.top)) + Math.max(...movingBoundsList.map((b) => b.bottom))) / 2,
                  };

                  const adjustedGroupBounds: Bounds = {
                    left: groupBounds.left + deltaX,
                    top: groupBounds.top + deltaY,
                    right: groupBounds.right + deltaX,
                    bottom: groupBounds.bottom + deltaY,
                    centerX: groupBounds.centerX + deltaX,
                    centerY: groupBounds.centerY + deltaY,
                  };

                  const otherBounds: Bounds[] = [];
                  for (const n of nextNodes) {
                    if (n.selected || (n.type === 'question' && n.data.kind === 'question' &&
                        (n.data.contentNodes ?? []).some((cn) => selectedNodes.some((sn) => sn.id === cn.id)))) {
                      continue;
                    }
                    const bounds = getNodeBounds(n, nextNodes);
                    if (bounds) otherBounds.push(bounds);
                  }

                  if (otherBounds.length > 0) {
                    const alignment = calculateAlignment(adjustedGroupBounds, otherBounds);
                    snapDeltaX = alignment.deltaX;
                    snapDeltaY = alignment.deltaY;
                    currentAlignmentGuides = alignment.guides;
                  }
                }

                for (const n of nextNodes) {
                  if (n.id !== change.id && n.selected) {
                    const nInit = multiDragRef.current.initialPositions.get(n.id);
                    const storeNode = storeNodes.find((s) => s.id === n.id);
                    const currentPos = storeNode?.position ?? n.position;
                    const refPos = nInit ?? currentPos;

                    positionUpdates.push({
                      id: n.id,
                      position: {
                        x: refPos.x + deltaX + snapDeltaX,
                        y: refPos.y + deltaY + snapDeltaY,
                      },
                    });

                    // Propagate delta to question-group children so the
                    // composite block stays intact.
                    if (n.type === 'question' && n.data.kind === 'question') {
                      const childNodes = n.data.contentNodes ?? [];
                      for (const child of childNodes) {
                        const childInit = multiDragRef.current?.initialPositions.get(child.id);
                        const storeChild = storeNodes.find((s) => s.id === child.id);
                        const childBasePos = childInit ?? storeChild?.position ?? child.position;
                        positionUpdates.push({
                          id: child.id,
                          position: {
                            x: childBasePos.x + deltaX + snapDeltaX,
                            y: childBasePos.y + deltaY + snapDeltaY,
                          },
                        });
                      }
                    }
                  }
                }
              }
            }
          }

          // --- Dragged node's own question-group children ---
          // When a question-group is dragged, its internal children must
          // follow so the composite block stays monolithic.
          if (
            canvasNode != null &&
            canvasNode.type === 'question' &&
            canvasNode.data.kind === 'question'
          ) {
            const data = canvasNode.data;
            const childNodes = data.contentNodes ?? [];
            if (childNodes.length > 0) {
              const oldGroupPos =
                multiDragRef.current?.initialPositions.get(change.id) ??
                (nodes.find((n) => n.id === change.id)?.position ?? canvasNode.position);

              const deltaX = change.position.x - oldGroupPos.x;
              const deltaY = change.position.y - oldGroupPos.y;

              // Calculate alignment for single question group
              const groupBounds = getNodeBounds(canvasNode, nextNodes);
              if (groupBounds) {
                const adjustedBounds: Bounds = {
                  left: groupBounds.left + deltaX,
                  top: groupBounds.top + deltaY,
                  right: groupBounds.right + deltaX,
                  bottom: groupBounds.bottom + deltaY,
                  centerX: groupBounds.centerX + deltaX,
                  centerY: groupBounds.centerY + deltaY,
                };

                const otherBounds: Bounds[] = [];
                for (const n of nextNodes) {
                  if (n.id === change.id || (n.type === 'question' && n.data.kind === 'question' &&
                      (n.data.contentNodes ?? []).some((cn) => cn.id === change.id))) {
                    continue;
                  }
                  const bounds = getNodeBounds(n, nextNodes);
                  if (bounds) otherBounds.push(bounds);
                }

                if (otherBounds.length > 0) {
                  const alignment = calculateAlignment(adjustedBounds, otherBounds);
                  snapDeltaX = alignment.deltaX;
                  snapDeltaY = alignment.deltaY;
                  currentAlignmentGuides = alignment.guides;
                }
              }

              for (const child of childNodes) {
                const childInit = multiDragRef.current?.initialPositions.get(child.id);
                const storeChild = storeNodes.find((s) => s.id === child.id);
                const childBasePos = childInit ?? storeChild?.position ?? child.position;
                positionUpdates.push({
                  id: child.id,
                  position: {
                    x: childBasePos.x + deltaX + snapDeltaX,
                    y: childBasePos.y + deltaY + snapDeltaY,
                  },
                });
              }
            }
          }

          // Persist the dragged node's own position.
          positionUpdates.push({
            id: change.id,
            position: {
              x: change.position.x + snapDeltaX,
              y: change.position.y + snapDeltaY,
            },
          });
        } else if (change.type === 'dimensions' && change.dimensions) {
          if (change.resizing === false) {
            resizeAxesRef.current.delete(change.id);
          } else if (change.resizing === true) {
            const axes = resizeAxesRef.current.get(change.id) ?? { width: false, height: false };
            if (change.setAttributes === true || change.setAttributes === 'width') axes.width = true;
            if (change.setAttributes === true || change.setAttributes === 'height') axes.height = true;
            resizeAxesRef.current.set(change.id, axes);
            dimensionUpdates.push({
              id: change.id,
              width: change.dimensions.width,
              height: change.dimensions.height,
            });
          }
        }
        // NOTE: 'select' changes from ReactFlow are intentionally ignored.
        // Selection is managed entirely by Zustand store + node onClick handlers.
      }

      setAlignmentGuides(currentAlignmentGuides);

      // Single batched store update for ALL position changes.
      if (positionUpdates.length > 0) {
        useTaskEditorStore.getState().updateNodePositions(positionUpdates);
      }
      if (dimensionUpdates.length > 0) {
        useTaskEditorStore.getState().updateNodeDimensions(dimensionUpdates);
      }
    },
    [nodes, getNodeBounds],
  );

  const handleNodeDragStart: OnNodeDrag = useCallback(() => {
    useTaskEditorStore.getState().beginHistoryTransaction();
  }, []);

  const handleNodeDragStop: OnNodeDrag = useCallback(
    (_, rawNode) => {
      const node = rawNode as Node<TaskCanvasNodeData>;
      liveDragIdsRef.current.delete(node.id);
      multiDragRef.current = null;
      setAlignmentGuides([]);
      useTaskEditorStore.getState().commitHistoryTransaction();

      // Re-measure the question group node after drag so ReactFlow applies
      // the correct wrapper height (including all DOM children).
      requestAnimationFrame(() => {
        updateNodeInternals(node.id);
      });
    },
    [updateNodeInternals],
  );

  const handlePaneClick = useCallback(() => {
    clearSelection();
    focusNode(null);
  }, [clearSelection, focusNode]);

  const doc = useTaskEditorDocument();
  const { data: currentQuestion } = useQuestion(doc.questionId);
  const isSentenceBuilder = currentQuestion?.currentVersion?.questionType === 'SENTENCE_BUILDER';
  const hasQuestion = Boolean(doc.questionId);
  const isEmpty = !hasQuestion && blocks.length === 0;

  // Practice interactive preview state (local, не сохраняется в QuestionVersion)
  const [practiceAnswer, setPracticeAnswer] = useState<{ tokenIds: string[] }>({ tokenIds: [] });
  const [practiceResult, setPracticeResult] = useState<'correct' | 'incorrect' | null>(null);

  // Сброс практики при смене вопроса
  useEffect(() => {
    setPracticeAnswer({ tokenIds: [] });
    setPracticeResult(null);
  }, [currentQuestion?.id]);

  if (hasQuestion && isSentenceBuilder) {
    const version: any = currentQuestion?.currentVersion;
    const tokens = version?.sentenceBuilderContent?.tokens ?? [];
    const questionText = version?.questionText ?? doc.questionText ?? 'I work every day';
    const canonicalIds = tokens.map((t: any) => t.id);
    const handleCheck = () => {
      const isCorrect = JSON.stringify(practiceAnswer.tokenIds) === JSON.stringify(canonicalIds);
      setPracticeResult(isCorrect ? 'correct' : 'incorrect');
    };
    const handleReset = () => {
      setPracticeAnswer({ tokenIds: [] });
      setPracticeResult(null);
    };
    return (
      <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', p: 3, position: 'relative', overflowY: 'auto' }}>
        <Typography variant="h6" sx={{ fontWeight: 600, mb: 1 }}>
          {doc.title || 'Вопрос'}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          Собрать предложение · 1 балл
        </Typography>
        <Typography variant="body1" sx={{ mb: 2, fontWeight: 500 }}>
          {questionText}
        </Typography>
        <SentenceBuilderPlayer tokens={tokens} value={practiceAnswer} onChange={setPracticeAnswer} />
        <Box sx={{ display: 'flex', gap: 1, mt: 2 }}>
          <Button variant="contained" onClick={handleCheck} disabled={practiceAnswer.tokenIds.length !== tokens.length}>
            Проверить
          </Button>
          <Button variant="outlined" onClick={handleReset}>
            Попробовать снова
          </Button>
        </Box>
        {practiceResult && (
          <Typography
            variant="body2"
            sx={{ mt: 1.5, fontWeight: 600, color: practiceResult === 'correct' ? 'success.main' : 'error.main' }}
          >
            {practiceResult === 'correct' ? '✓ Правильно!' : '✗ Неверный порядок'}
          </Typography>
        )}
        <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
          Порядок слов задаётся в упражнении — изменения применяются к исходному упражнению
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', position: 'relative' }}>
      <ReactFlow
        nodes={nodes}
        onNodesChange={handleNodesChange}
        onNodeDragStart={handleNodeDragStart}
        onNodeDragStop={handleNodeDragStop}
        onPaneClick={handlePaneClick}
        onMove={handleViewportMove}
        nodeTypes={nodeTypes}
        deleteKeyCode={null}
        panOnDrag={activeEditorTool === 'hand'}
        panOnScroll
        selectionOnDrag={activeEditorTool === 'select'}
        selectionKeyCode="Shift"
        multiSelectionKeyCode={['Shift', 'ShiftLeft', 'ShiftRight']}
        zoomOnDoubleClick={false}
        proOptions={{ hideAttribution: true }}
        colorMode={dark ? 'dark' : 'light'}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={24}
          size={1.5}
          color={theme.palette.divider}
          bgColor={theme.palette.background.default}
        />
      </ReactFlow>

      {/* ── Canvas zoom controls (outside ReactFlow to avoid viewport transform) ── */}
      <CanvasControls
        onZoomIn={() => void zoomTo(stepZoom(getViewport().zoom, 1, DEFAULT_MIN_ZOOM, DEFAULT_MAX_ZOOM)).catch((err: unknown) => reportAsyncFailure('TASK_EDITOR zoom-in', err))}
        onZoomOut={() => void zoomTo(stepZoom(getViewport().zoom, -1, DEFAULT_MIN_ZOOM, DEFAULT_MAX_ZOOM)).catch((err: unknown) => reportAsyncFailure('TASK_EDITOR zoom-out', err))}
        onFitView={() => void fitView({ padding: 0.2, duration: 300 }).catch((err: unknown) => reportAsyncFailure('TASK_EDITOR fit-view', err))}
        isCollapsed={isNavCollapsed}
        onToggleCollapse={handleToggleNavCollapse}
        zoomIndicator={<CanvasZoomInput />}
      />

      <AlignmentGuides guides={alignmentGuides} viewport={viewport} />

      {isEmpty && (
        <Box
          sx={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            textAlign: 'center',
            pointerEvents: 'auto',
            maxWidth: 400,
          }}
        >
          <Typography variant="h6" color="text.secondary" sx={{ mb: 0.5, fontWeight: 600 }}>
            Вопросы упражнения
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
            В упражнении пока нет вопросов
          </Typography>
          <Typography variant="body2" color="text.disabled" sx={{ mb: 2, lineHeight: 1.5 }}>
            Добавьте первый вопрос, выбрав нужный формат: тестовый выбор, ввод числового значения или сопоставление.
          </Typography>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => addBlock('NEW_QUESTION')}
          >
            Добавить вопрос
          </Button>
        </Box>
      )}

      <EditorToolbar
        editorContext="TASK"
        activeTool={activeEditorTool}
        onToolChange={handleToolSwitch}
        onAddBlock={addBlock}
      />
      <SelectionActionToolbar />
      <AnswerPropertiesPanel />
    </Box>
  );
}

export function TaskCanvasViewport(): ReactNode {
  return (
    <ReactFlowProvider>
      <TaskCanvasContent />
    </ReactFlowProvider>
  );
}
