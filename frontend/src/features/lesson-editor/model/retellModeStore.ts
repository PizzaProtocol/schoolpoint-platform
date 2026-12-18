import { createWithEqualityFn } from 'zustand/traditional';
import { useStore } from 'zustand';
import { initialHiddenRetellIds, isRetellHideableBlock } from './retellMode';
import { useEditorStore } from './editorStore';

/**
 * Transient state of the lesson presentation / режим скрытия текста.
 *
 * Deliberately separated from `editorStore`:
 *  - hiding/showing a block during a lesson never edits the document, AST,
 *    revision, history, autosave or PDF export;
 *  - `hiddenForRetell` lives only for the mounted presentation session and is
 *    discarded on exit (not persisted anywhere);
 *  - `canControl` is true only for a teacher-like role in the lesson mode;
 *    students see placeholders and have no controls to reveal the content.
 *    Every mutation action is also guarded by `canControl`, so a student UI
 *    cannot reveal a block even if it calls the store directly.
 */
interface RetellModeState {
  active: boolean;
  canControl: boolean;
  hiddenForRetell: ReadonlySet<string>;
  enter: (options?: {
    canControl?: boolean;
    hiddenIds?: Iterable<string>;
    /** Block whose toolbar triggered retell mode — it is hidden immediately. */
    targetId?: string | null;
  }) => void;
  exit: () => void;
  setCanControl: (canControl: boolean) => void;
  hideBlock: (id: string) => void;
  showBlock: (id: string) => void;
  toggleBlock: (id: string) => void;
  hideAll: (ids: Iterable<string>) => void;
  showAll: () => void;
  reset: () => void;
}

const EMPTY_HIDDEN: ReadonlySet<string> = new Set<string>();

const INITIAL_STATE = {
  active: false,
  canControl: false,
  hiddenForRetell: EMPTY_HIDDEN,
} as const;

export const useRetellModeStore = createWithEqualityFn<RetellModeState>()(
  (set) => ({
    ...INITIAL_STATE,

    enter: (options) => {
      let hidden: Set<string>;
      if (options?.hiddenIds != null) {
        hidden = new Set(Array.from(options.hiddenIds));
      } else {
        const blocks = useEditorStore.getState().document.blocks;
        // TEXT blocks with configured hide settings (explicit hideMode
        // blur/collapse or «Скрыт по умолчанию») start hidden; every other
        // block stays visible for the teacher to hide manually.
        hidden = new Set(initialHiddenRetellIds(blocks));
        // The block whose own toolbar triggered retell mode is hidden right
        // away even without pre-configured hide settings (defaults to blur).
        if (options?.targetId != null) {
          const target = blocks.find((block) => block.id === options.targetId);
          if (target != null && isRetellHideableBlock(target)) {
            hidden.add(target.id);
          }
        }
      }
      set({
        active: true,
        canControl: options?.canControl === true,
        hiddenForRetell: hidden,
      });
    },

    exit: () => set({ ...INITIAL_STATE }),

    setCanControl: (canControl) => set({ canControl }),

    hideBlock: (id) =>
      set((state) => {
        if (!state.active || !state.canControl || state.hiddenForRetell.has(id)) return state;
        const next = new Set(state.hiddenForRetell);
        next.add(id);
        return { hiddenForRetell: next };
      }),

    showBlock: (id) =>
      set((state) => {
        if (!state.active || !state.canControl || !state.hiddenForRetell.has(id)) return state;
        const next = new Set(state.hiddenForRetell);
        next.delete(id);
        return { hiddenForRetell: next };
      }),

    toggleBlock: (id) =>
      set((state) => {
        if (!state.active || !state.canControl) return state;
        const next = new Set(state.hiddenForRetell);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return { hiddenForRetell: next };
      }),

    hideAll: (ids) =>
      set((state) => {
        if (!state.active || !state.canControl) return state;
        const next = new Set(state.hiddenForRetell);
        let changed = false;
        for (const id of ids) {
          if (!next.has(id)) {
            next.add(id);
            changed = true;
          }
        }
        return changed ? { hiddenForRetell: next } : state;
      }),

    showAll: () =>
      set((state) => {
        if (!state.active || !state.canControl || state.hiddenForRetell.size === 0) return state;
        return { hiddenForRetell: EMPTY_HIDDEN };
      }),

    reset: () => set({ ...INITIAL_STATE }),
  }),
  Object.is,
);

/** Whether the lesson/presentation retell mode is currently active. */
export function useRetellModeActive(): boolean {
  return useStore(useRetellModeStore, (state) => state.active);
}

/** Whether the current viewer is a teacher allowed to hide/show blocks. */
export function useRetellCanControl(): boolean {
  return useStore(useRetellModeStore, (state) => state.active && state.canControl);
}

/** Currently hidden block ids for the active retell session. */
export function useRetellHiddenBlockIds(): ReadonlySet<string> {
  return useRetellModeStore((state) =>
    state.active ? state.hiddenForRetell : EMPTY_HIDDEN,
  );
}

/** Whether a specific block is currently hidden in retell mode. */
export function useIsHiddenForRetell(blockId: string | null | undefined): boolean {
  return useStore(useRetellModeStore, (state) =>
    blockId != null && state.active && state.hiddenForRetell.has(blockId),
  );
}
