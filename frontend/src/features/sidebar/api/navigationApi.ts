import { axiosClient } from '../../../shared/api/axios-client';
import { NavigationTarget } from '../../../shared/navigation/NavigationTarget';

export type NodeType = 'group' | 'menu' | 'link' | 'header' | 'divider' | 'external';
export type NodeStatus = 'active' | 'disabled';

export type NavigationNode = {
  code: string;
  nodeType: NodeType;
  titleKey?: string | null;
  /** Pre-resolved translation sent by the backend.
   *  When present, this is the highest-priority label source. */
  title?: string | null;
  icon?: string;
  /** Route target. Absent for non-navigable nodes (divider, header). */
  target?: NavigationTarget | null;
  /** Temporary alias: backend may send screenCode instead of target.
   *  The response transformer maps it to target for downstream consumption. */
  screenCode?: string | null;
  children: NavigationNode[];
  status: NodeStatus;
  order: number;
  badge?: string | null;
  metadata?: Record<string, string> | null;
  moduleId?: string | null;
  featureId?: string | null;
  featureCode?: string | null;
  workspace?: string | null;
  featureTitle?: string | null;
  description?: string | null;
  beta?: boolean | null;
  deprecated?: boolean | null;
};

export interface NavigationResponse {
  version: number;
  tree: NavigationNode[];
}

export interface NavigationVersionResponse {
  version: number;
}

// Set of all known NavigationTarget values for fast lookup.
const VALID_TARGETS = new Set<string>(Object.values(NavigationTarget));

// Workspace prefixes that the backend may prepend to target values.
// SYS_ → system workspace (e.g., SYS_DASHBOARD → DASHBOARD).
// CONTENT_ targets already exist as-is in NavigationTarget (CONTENT_DASHBOARD, etc.).
const WS_PREFIXES = ['SYS_'];

/** Strip known workspace prefixes and return the first match, or the original value. */
function resolveTarget(value: string): string {
  if (VALID_TARGETS.has(value)) return value;
  for (const prefix of WS_PREFIXES) {
    if (value.startsWith(prefix)) {
      const stripped = value.slice(prefix.length);
      if (VALID_TARGETS.has(stripped)) return stripped;
    }
  }
  return value;
}

/** Normalize a single node: promote screenCode → target, resolve workspace-prefixed targets. */
export function normalizeNode(node: NavigationNode): void {
  if ((node.target == null) && node.screenCode) {
    node.target = resolveTarget(node.screenCode) as NavigationTarget;
  } else if (node.target) {
    node.target = resolveTarget(node.target) as NavigationTarget;
  }
  if (node.children) {
    for (const child of node.children) {
      normalizeNode(child);
    }
  }
}

function normalizeTree(tree: NavigationNode[]): NavigationNode[] {
  for (const node of tree) {
    normalizeNode(node);
  }
  return tree;
}

export const navigationApi = {
  getTree: async (signal?: AbortSignal): Promise<NavigationResponse> => {
    const response = await axiosClient.get<NavigationResponse>('/api/navigation', { signal });
    const data = response.data;
    const tree = normalizeTree(data.tree);
    return { version: data.version, tree };
  },

  getVersion: async (signal?: AbortSignal): Promise<NavigationVersionResponse> => {
    const response = await axiosClient.get<NavigationVersionResponse>('/api/navigation/version', { signal });
    return response.data;
  },
};
