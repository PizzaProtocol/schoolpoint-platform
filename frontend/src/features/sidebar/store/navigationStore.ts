import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { navigationApi, type NavigationNode } from '../api/navigationApi';
import { getNavigationIndex } from '../../../shared/navigation/services/NavigationIndexService';
import { cleanupRegistry } from '../../../shared/core/cleanupRegistry';
import { augmentSubjectsSection, augmentDeveloperSection } from '../services/augmentNavigationTree';

type TargetMap = Record<string, string | null>;

function hasDeveloper(nodes: NavigationNode[]): boolean {
  for (const n of nodes) {
    if (n.target === 'DEVELOPER' || n.code === 'developer') return true;
    if (n.children && hasDeveloper(n.children)) return true;
  }
  return false;
}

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
}

let fetchId = 0;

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

      loadNavigation: async (workspaceId?: string) => {
        const state = get();
        if (state.loading) return;

        const id = ++fetchId;
        set({ loading: true, error: null });

        try {
          const response = await navigationApi.getTree();
          if (id !== fetchId) return;
          console.log('[NAV] loadNavigation called with workspaceId:', JSON.stringify(workspaceId));
          console.log('[NAV] raw tree from API:', JSON.stringify(response.tree.map(n => ({ code: n.code, target: n.target, children: n.children?.map(c => ({ code: c.code, target: c.target })) }))));
          const subjectsAugmented = augmentSubjectsSection(response.tree);
          console.log('[NAV] after augmentSubjectsSection, hasDeveloper:', hasDeveloper(subjectsAugmented));
          const tree = augmentDeveloperSection(subjectsAugmented, workspaceId);
          console.log('[NAV] after augmentDeveloperSection, hasDeveloper:', hasDeveloper(tree));
          console.log('[NAV] final tree set to store:', JSON.stringify(tree.map(n => ({ code: n.code, target: n.target, children: n.children?.map(c => ({ code: c.code, target: c.target })) }))));
          const ws = workspaceId;
          try {
            getNavigationIndex().build(tree, ws);
          } catch (err) {
            console.error('[NavigationStore] Failed to build navigation index:', err);
          }
          set({
            tree,
            targetByCode: collectTargets(tree),
            version: response.version,
            loading: false,
            loaded: true,
            error: null,
          });
          console.log('[NAV] stored tree (get().tree):', JSON.stringify(get().tree.map(n => ({ code: n.code, target: n.target }))));
        } catch (err) {
          const message =
            err instanceof Error
              ? err.message
              : 'Failed to load navigation';

          set({ loading: false, error: message });
        }
      },

      refreshNavigation: async () => {
        const id = ++fetchId;
        set({ loading: true, error: null });

        try {
          const response = await navigationApi.getTree();
          if (id !== fetchId) return;
          const ws = get().workspaceId;
          console.log('[NAV] refreshNavigation called, workspaceId:', JSON.stringify(ws));
          const subjectsAugmented = augmentSubjectsSection(response.tree);
          const tree = augmentDeveloperSection(subjectsAugmented, ws);
          console.log('[NAV] refresh: hasDeveloper after augment:', hasDeveloper(tree));
          try {
            getNavigationIndex().build(tree, ws);
          } catch (err) {
            console.error('[NavigationStore] Failed to build navigation index:', err);
          }
          set({
            tree,
            targetByCode: collectTargets(tree),
            version: response.version,
            loading: false,
            loaded: true,
            error: null,
          });
        } catch (err) {
          const message =
            err instanceof Error
              ? err.message
              : 'Failed to refresh navigation';

          set({ loading: false, error: message });
        }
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
