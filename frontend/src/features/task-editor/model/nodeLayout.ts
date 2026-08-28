const STORAGE_PREFIX = 'sp.task-editor.layout.v1.';

export interface NodeLayoutEntry {
  x: number;
  y: number;
}

export type NodeLayoutMap = Map<string, NodeLayoutEntry>;

function storageKey(questionId: string): string {
  return `${STORAGE_PREFIX}${questionId}`;
}

export function loadNodeLayouts(questionId: string): NodeLayoutMap {
  try {
    const raw = localStorage.getItem(storageKey(questionId));
    if (!raw) return new Map();
    const parsed = JSON.parse(raw) as Record<string, NodeLayoutEntry>;
    return new Map(Object.entries(parsed));
  } catch {
    return new Map();
  }
}

export function saveNodeLayout(questionId: string, nodeId: string, entry: NodeLayoutEntry): void {
  const map = loadNodeLayouts(questionId);
  map.set(nodeId, entry);
  persistMap(questionId, map);
}

export function saveNodeLayouts(questionId: string, entries: { nodeId: string; entry: NodeLayoutEntry }[]): void {
  const map = loadNodeLayouts(questionId);
  for (const { nodeId, entry } of entries) {
    map.set(nodeId, entry);
  }
  persistMap(questionId, map);
}

export function removeNodeLayout(questionId: string, nodeId: string): void {
  const map = loadNodeLayouts(questionId);
  if (map.delete(nodeId)) {
    persistMap(questionId, map);
  }
}

export function applyLayoutOverrides(
  questionId: string,
  nodes: { id: string; position: { x: number; y: number } }[],
): { id: string; position: { x: number; y: number } }[] {
  const layouts = loadNodeLayouts(questionId);
  if (layouts.size === 0) return nodes;
  return nodes.map((node) => {
    const override = layouts.get(node.id);
    return override ? { ...node, position: { x: override.x, y: override.y } } : node;
  });
}

function persistMap(questionId: string, map: NodeLayoutMap): void {
  const obj: Record<string, NodeLayoutEntry> = {};
  for (const [k, v] of map) {
    obj[k] = v;
  }
  try {
    localStorage.setItem(storageKey(questionId), JSON.stringify(obj));
  } catch {
    // localStorage full — silently ignore
  }
}
