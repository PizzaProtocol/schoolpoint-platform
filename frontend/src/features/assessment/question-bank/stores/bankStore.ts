import { create } from 'zustand';
import type { UUID, QuestionFilters } from '../../shared/model';
import { QuestionStatus } from '../../core/enums';
import { cleanupRegistry } from '../../../../shared/core/cleanupRegistry';

interface BankState {
  selectedId: UUID | null;
  filters: QuestionFilters;
  bulkSelection: Set<UUID>;
  sidebarOpen: boolean;
  savedFilters: Record<string, QuestionFilters>;
  activeSavedFilter: string | null;

  selectQuestion: (id: UUID | null) => void;
  setFilters: (filters: QuestionFilters) => void;
  toggleBulk: (id: UUID) => void;
  selectAllBulk: (ids: UUID[]) => void;
  clearBulk: () => void;
  toggleSidebar: () => void;
  saveFilter: (name: string, filters: QuestionFilters) => void;
  applySavedFilter: (name: string) => void;
  deleteSavedFilter: (name: string) => void;
  reset: () => void;
}

const DEFAULT_FILTERS: QuestionFilters = { page: 1, size: 50 };

export const useBankStore = create<BankState>((set, get) => ({
  selectedId: null,
  filters: DEFAULT_FILTERS,
  bulkSelection: new Set(),
  sidebarOpen: true,
  savedFilters: {
    Published: { ...DEFAULT_FILTERS, status: QuestionStatus.PUBLISHED, page: 1, size: 50 },
    Drafts: { ...DEFAULT_FILTERS, status: QuestionStatus.DRAFT, page: 1, size: 50 },
  },
  activeSavedFilter: null,

  selectQuestion: (id) => set({ selectedId: id }),

  setFilters: (filters) => set({ filters, selectedId: null, activeSavedFilter: null }),

  toggleBulk: (id) => set((s) => {
    const next = new Set(s.bulkSelection);
    if (next.has(id)) next.delete(id); else next.add(id);
    return { bulkSelection: next };
  }),

  selectAllBulk: (ids) => set({ bulkSelection: new Set(ids) }),

  clearBulk: () => set({ bulkSelection: new Set() }),

  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),

  saveFilter: (name, filters) => set((s) => ({
    savedFilters: { ...s.savedFilters, [name]: filters },
  })),

  applySavedFilter: (name) => {
    const filter = get().savedFilters[name];
    if (filter) set({ filters: filter, activeSavedFilter: name, selectedId: null });
  },

  deleteSavedFilter: (name) => set((s) => {
    const filtered: Record<string, typeof s.savedFilters[string]> = {};
    for (const key of Object.keys(s.savedFilters)) {
      if (key !== name) filtered[key] = s.savedFilters[key];
    }
    return { savedFilters: filtered, activeSavedFilter: s.activeSavedFilter === name ? null : s.activeSavedFilter };
  }),

  reset: () => set({
    selectedId: null,
    filters: DEFAULT_FILTERS,
    bulkSelection: new Set(),
    sidebarOpen: true,
    activeSavedFilter: null,
  }),
}));

cleanupRegistry.register(() => {
  useBankStore.getState().reset();
});
