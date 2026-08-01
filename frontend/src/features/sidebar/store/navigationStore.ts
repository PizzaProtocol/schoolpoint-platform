import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { navigationApi, type NavigationNode } from '../api/navigationApi';
import { getNavigationIndex } from '../../../shared/navigation/services/NavigationIndexService';
import { cleanupRegistry } from '../../../shared/core/cleanupRegistry';
import { augmentEducationSection, augmentDeveloperSection, augmentContentDashboard } from '../services/navigation';

type TargetMap = Record<string, string | null>;

function collectTargets(tree: NavigationNode[]): TargetMap {
  const map: TargetMap = {};
  const walk = (nodes: NavigationNode[]) => {
    for (const node of nodes) {
      if (node.target) map[node.code] = node.target;
      if (node.children) walk(node.children);
    }
  };
  walk(tree);
  return map;
}

function logDebug(...args: unknown[]) {
  if (import.meta.env.DEV) {
    console.debug('[NavigationStore]', ...args);
  }
}

interface NavigationState {
  tree: NavigationNode[];
  targetByCode: TargetMap;
  loading: boolean;
  loaded: boolean;
  error: string | null;
  version: number | null;
  expandedGroups: Record<string, boolean>;
  workspaceId?: string;

  loadNavigation: (workspaceId?: string) => Promise<void>;
  refreshNavigation: () => Promise<void>;
  setWorkspace: (workspaceId: string | undefined) => void;
  clearNavigation: () => void;
  expandGroup: (code: string) => void;
  collapseGroup: (code: string) => void;
  toggleGroup: (code: string) => void;

  /** @internal used to cancel in-flight requests */
  _abortController: AbortController | null;
}

async function fetchNavigationTree(
  workspaceId: string | undefined,
  markLoaded: boolean,
  set: (partial: Partial<NavigationState>) => void,
  get: () => NavigationState,
): Promise<void> {
  get()._abortController?.abort();
  const abortController = new AbortController();
  set({ _abortController: abortController, loading: true, error: null });

  try {
    const response = await navigationApi.getTree(abortController.signal);
    const subjectsAugmented = augmentEducationSection(response.tree);
    const withDashboard = augmentContentDashboard(subjectsAugmented, workspaceId);
    const tree = augmentDeveloperSection(withDashboard, workspaceId);

    logDebug('Tree loaded', tree);
    logDebug('Target map', collectTargets(tree));

    try {
      getNavigationIndex().build(tree, workspaceId);
    } catch (err) {
      logDebug('Failed to build navigation index:', err);
    }

    set({
      tree,
      targetByCode: collectTargets(tree),
      version: response.version,
      workspaceId,
      loading: false,
      loaded: markLoaded,
      error: null,
    });
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') return;

    const message = err instanceof Error ? err.message : 'Failed to load navigation';
    set({ loading: false, loaded: markLoaded, error: message });
  }
}

export const useNavigationStore = create<NavigationState>()(
  persist(
    (set, get) => ({
      tree: [],
      targetByCode: {},
      loading: false,
      loaded: false,
      error: null,
      version: null,
      expandedGroups: {},
      workspaceId: undefined,
      _abortController: null,

      loadNavigation: async (workspaceId?: string) => {
        await fetchNavigationTree(workspaceId, true, set, get);
      },

      refreshNavigation: async () => {
        const ws = get().workspaceId;
        await fetchNavigationTree(ws, false, set, get);
      },

      setWorkspace: (workspaceId: string | undefined) => {
        set({ workspaceId });
      },

      clearNavigation: () => {
        getNavigationIndex().clear();
        set({
          tree: [],
          targetByCode: {},
          loading: false,
          loaded: false,
          error: null,
          version: null,
          expandedGroups: {},
          workspaceId: undefined,
        });
      },

      expandGroup: (code: string) => {
        set((s) => ({ expandedGroups: { ...s.expandedGroups, [code]: true } }));
      },

      collapseGroup: (code: string) => {
        set((s) => ({ expandedGroups: { ...s.expandedGroups, [code]: false } }));
      },

      toggleGroup: (code: string) => {
        set((s) => ({
          expandedGroups: {
            ...s.expandedGroups,
            [code]: !(s.expandedGroups[code] ?? false),
          },
        }));
      },
    }),
    {
      name: 'nav-expanded',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ expandedGroups: state.expandedGroups }),
    },
  ),
);

cleanupRegistry.register(() => {
  useNavigationStore.getState().clearNavigation();
});
