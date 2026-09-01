import type { CSSProperties } from 'react';
import type { Node } from '@xyflow/react';
import type { TaskNode } from './types';

export const GROUP_THRESHOLD = 120;

export interface TaskCanvasNodeData extends Record<string, unknown> {
  kind: 'text' | 'math' | 'question';
  blockId: string;
  contentNodes?: TaskNode[];
}

interface NodeGroup {
  id: string;
  position: { x: number; y: number };
  contentNodes: TaskNode[];
}

function getPosition(node: TaskNode): { x: number; y: number } {
  const x = Number.isFinite(node.position?.x) ? node.position.x : 250;
  const y = Number.isFinite(node.position?.y) ? node.position.y : 200;
  return { x, y };
}

function groupNodes(nodes: readonly TaskNode[]): NodeGroup[] {
  if (nodes.length === 0) return [];

  const mathNodes = nodes.filter((n) => n.type === 'MATH');
  const groups: NodeGroup[] = [];
  const claimed = new Set<string>();

  // Group by parentQuestionId: each MATH node collects TEXT nodes that reference it.
  for (const math of mathNodes) {
    claimed.add(math.id);

    const relatedTexts = nodes.filter(
      (n): n is TaskNode =>
        n.type === 'TEXT' &&
        n.data.parentQuestionId === math.id &&
        !claimed.has(n.id),
    );

    for (const t of relatedTexts) claimed.add(t.id);

    const contentNodes: TaskNode[] = [math, ...relatedTexts];
    groups.push({
      id: math.id,
      position: getPosition(math),
      contentNodes,
    });
  }

  // Remaining unclaimed nodes become standalone groups.
  for (const node of nodes) {
    if (claimed.has(node.id)) continue;
    claimed.add(node.id);

    groups.push({
      id: node.id,
      position: getPosition(node),
      contentNodes: [node],
    });
  }

  return groups;
}

export function taskNodesToCanvasNodes(
  nodes: readonly TaskNode[],
  selectedIds: readonly string[],
  focusedNodeId: string | null,
  previousNodes?: readonly Node<TaskCanvasNodeData>[],
): Node<TaskCanvasNodeData>[] {
  const selected = new Set(selectedIds);
  const prevMap = new Map(previousNodes?.map((n) => [n.id, n]));
  const groups = groupNodes(nodes);

  const result: Node<TaskCanvasNodeData>[] = [];

  for (const group of groups) {
    const hasMath = group.contentNodes.some((n) => n.type === 'MATH');
    const isQuestionGroup = hasMath;

    if (!isQuestionGroup) {
      for (const textNode of group.contentNodes) {
        if (textNode.type !== 'TEXT') continue;
        const isNodeSelected = selected.has(textNode.id);
        const isNodeFocused = focusedNodeId === textNode.id;
        const nodeDraggable = !isNodeFocused;

        const prev = prevMap.get(textNode.id);
        if (
          prev != null &&
          prev.type === 'text' &&
          prev.draggable === nodeDraggable &&
          prev.selected === isNodeSelected
        ) {
          const effectivePosition = getPosition(textNode);
          const prevStyle = prev.style;
          const hasStoredSize = textNode.width != null || textNode.height != null;
          const style: CSSProperties | undefined = hasStoredSize
            ? { width: textNode.width, height: textNode.height }
            : undefined;
          if (
            prev.position.x !== effectivePosition.x ||
            prev.position.y !== effectivePosition.y ||
            (style != null && (prevStyle?.width !== style.width || prevStyle?.height !== style.height))
          ) {
            result.push({
              ...prev,
              position: effectivePosition,
              ...(style != null ? { style } : {}),
            });
          } else {
            result.push(prev);
          }
          continue;
        }

        const storedStyle: CSSProperties | undefined =
          textNode.width != null || textNode.height != null
            ? { width: textNode.width, height: textNode.height }
            : undefined;
        result.push({
          id: textNode.id,
          type: 'text',
          position: getPosition(textNode),
          ...(storedStyle != null ? { style: storedStyle } : {}),
          data: {
            kind: 'text',
            blockId: textNode.id,
          } satisfies TaskCanvasNodeData,
          draggable: nodeDraggable,
          selected: isNodeSelected,
        });
      }
      continue;
    }

    const isGroupSelected =
      selected.has(group.id) ||
      group.contentNodes.some((n) => selected.has(n.id));

    const isContentFocused = group.contentNodes.some((n) => focusedNodeId === n.id);
    const draggable = !isContentFocused;

    const prev = prevMap.get(group.id);
    if (
      prev != null &&
      prev.type === 'question' &&
      prev.draggable === draggable &&
      prev.selected === isGroupSelected
    ) {
      const posChanged = prev.position.x !== group.position.x || prev.position.y !== group.position.y;
      const prevData = prev.data as TaskCanvasNodeData;
      const prevContentNodes = prevData.contentNodes ?? [];
      const contentNodesSame =
        prevContentNodes.length === group.contentNodes.length &&
        prevContentNodes.every((n, i) => n === group.contentNodes[i]);
      const leaderNode = group.contentNodes[0];
      const hasStoredSize = leaderNode?.width != null || leaderNode?.height != null;
      const style: CSSProperties | undefined = hasStoredSize
        ? { width: leaderNode.width, height: leaderNode.height }
        : undefined;
      const prevStyle = prev.style;
      const styleChanged =
        style != null && (prevStyle?.width !== style.width || prevStyle?.height !== style.height);
      if (posChanged || !contentNodesSame || styleChanged) {
        result.push({
          ...prev,
          position: posChanged ? { x: group.position.x, y: group.position.y } : prev.position,
          ...(styleChanged && style != null ? { style } : {}),
          data: {
            ...prevData,
            contentNodes: group.contentNodes,
          },
        });
      } else {
        result.push(prev);
      }
      continue;
    }

    const leaderNode = group.contentNodes[0];
    const storedStyle: CSSProperties | undefined =
      leaderNode?.width != null || leaderNode?.height != null
        ? { width: leaderNode.width, height: leaderNode.height }
        : undefined;
    result.push({
      id: group.id,
      type: 'question',
      position: group.position,
      ...(storedStyle != null ? { style: storedStyle } : {}),
      data: {
        kind: 'question',
        blockId: group.id,
        contentNodes: group.contentNodes,
      } satisfies TaskCanvasNodeData,
      draggable,
      selected: isGroupSelected,
    });
  }

  return result;
}
