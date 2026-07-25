import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { navigationApi, type NavigationNode } from '../api/navigationApi';
import { getNavigationIndex } from '../../../shared/navigation/services/NavigationIndexService';
import { cleanupRegistry } from '../../../shared/core/cleanupRegistry';
import { augmentEducationSection, augmentDeveloperSection } from '../services/augmentNavigationTree';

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
          const subjectsAugmented = augmentEducationSection(response.tree);
          const tree = augmentDeveloperSection(subjectsAugmented, workspaceId);

          console.log('[NAVIGATION_TREE]', tree);
          console.log('[TARGET_MAP]', collectTargets(tree));

          try {
            getNavigationIndex().build(tree, workspaceId);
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
              : 'Failed to load navigation';

          set({ loading: false, loaded: true, error: message });
        }
      },

      refreshNavigation: async () => {
        const id = ++fetchId;
        set({ loading: true, error: null });

        try {
          const response = await navigationApi.getTree();
          if (id !== fetchId) return;
          const ws = get().workspaceId;
          const subjectsAugmented = augmentEducationSection(response.tree);
          const tree = augmentDeveloperSection(subjectsAugmented, ws);

          console.log('[NAVIGATION_TREE]', tree);
          console.log('[TARGET_MAP]', collectTargets(tree));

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
