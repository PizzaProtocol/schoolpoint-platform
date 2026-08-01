import { createWithEqualityFn } from 'zustand/traditional';

export type SaveStatus = 'idle' | 'saving' | 'success' | 'error';

interface AcademicContextUIState {
  drawerOpen: boolean;
  saveStatus: SaveStatus;
  lastError: string | null;
  showDiscardDialog: boolean;
  requestedBy?: string;

  openDrawer: (requestedBy?: string) => void;
  closeDrawer: () => void;
  setSaveStatus: (status: SaveStatus) => void;
  setError: (error: string | null) => void;
  requestClose: () => void;
  confirmDiscard: () => void;
  cancelDiscard: () => void;
  resetSaveStatus: () => void;
}

export const useAcademicContextUIStore = createWithEqualityFn<AcademicContextUIState>()(
  (set) => ({
    drawerOpen: false,
    saveStatus: 'idle',
    lastError: null,
    showDiscardDialog: false,
    requestedBy: undefined,

    openDrawer: (requestedBy?: string) => {
      set({ drawerOpen: true, saveStatus: 'idle', lastError: null, requestedBy });
    },

    closeDrawer: () => {
      set({ drawerOpen: false, saveStatus: 'idle', lastError: null, showDiscardDialog: false });
    },

    setSaveStatus: (status: SaveStatus) => {
      set({ saveStatus: status });
    },

    setError: (error: string | null) => {
      set({ lastError: error });
    },

    requestClose: () => {
      set({ showDiscardDialog: true });
    },

    confirmDiscard: () => {
      set({ showDiscardDialog: false, drawerOpen: false, saveStatus: 'idle', lastError: null });
    },

    cancelDiscard: () => {
      set({ showDiscardDialog: false });
    },

    resetSaveStatus: () => {
      set({ saveStatus: 'idle', lastError: null });
    },
  }),
  Object.is,
);
