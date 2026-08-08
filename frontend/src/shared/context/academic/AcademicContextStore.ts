/**
 * AcademicContextStore
 *
 * Architecture note on denormalization (Id + Name):
 *
 * The store stores both IDs and display names (e.g. programId + programName).
 * This is intentional denormalization justified by:
 *
 *  1. Instant UI rendering — breadcrumbs and labels must show names immediately,
 *     without waiting for reference data (education systems, programs, etc.) to load.
 *  2. Session recovery — on app startup the context is restored from localStorage
 *     before any lookup APIs have responded. Without stored names the UI would
 *     show "Program #5" or blank until the catalog loads.
 *  3. Persistence — the Preferences API requires both id and name to be saved.
 *
 * To prevent desynchronization, names are NEVER set independently of IDs.
 * The only entry point is updateContextSelection(), which accepts an atomic
 * { id, name } pair, ensuring both values are always updated together.
 */

import { createWithEqualityFn } from 'zustand/traditional';
import type { AcademicContext, AcademicContextStore, ContextIdField, ContextSelection } from './academic-context.types';
import { areAcademicContextsEqual } from './areAcademicContextsEqual';
import { normalizeAcademicContext } from './normalizeAcademicContext';

const EMPTY_CONTEXT: AcademicContext = {};

export function selectIsDirty(store: AcademicContextStore): boolean {
  return !areAcademicContextsEqual(store.savedContext, store.editingContext);
}

const cascadeClears: Record<ContextIdField, ContextIdField[]> = {
  educationSystemId: ['programId', 'gradeId', 'subjectId'],
  programId: ['gradeId', 'subjectId'],
  gradeId: ['subjectId'],
  subjectId: [],
};

const nameField: Record<ContextIdField, keyof AcademicContext> = {
  educationSystemId: 'educationSystemName',
  programId: 'programName',
  gradeId: 'gradeName',
  subjectId: 'subjectName',
};

export const useAcademicContextStore = createWithEqualityFn<AcademicContextStore>()(
  (set, get) => ({
    savedContext: { ...EMPTY_CONTEXT },
    editingContext: { ...EMPTY_CONTEXT },

    setSavedContext: (context: AcademicContext) => {
      const normalized = normalizeAcademicContext(context);
      set({
        savedContext: normalized,
        editingContext: normalized,
      });
    },

    clear: () => set({
      savedContext: { ...EMPTY_CONTEXT },
      editingContext: { ...EMPTY_CONTEXT },
    }),

    clearSavedContext: () => {
      set({ savedContext: { ...EMPTY_CONTEXT } });
    },

    startEditing: () => {
      const { savedContext } = get();
      set({ editingContext: { ...savedContext } });
    },

    updateContextSelection: (field: ContextIdField, selection: ContextSelection | null) => {
      set((state) => {
        const updates: Partial<AcademicContext> = {
          [field]: selection?.id,
          [nameField[field]]: selection?.name,
        };

        if (field === 'programId') {
          updates.programStatus = selection?.status;
        }

        if (selection != null) {
          const toClear = cascadeClears[field];
          for (const f of toClear) {
            updates[f] = undefined;
            updates[nameField[f]] = undefined;
          }
          if (field === 'educationSystemId' || field === 'programId' || field === 'gradeId') {
            updates.programGradeId = undefined;
          }
          if (field === 'educationSystemId') {
            updates.programStatus = undefined;
          }
        }

        return {
          editingContext: { ...state.editingContext, ...updates },
        };
      });
    },

    applyEditing: () => {
      const { editingContext } = get();
      const normalized = normalizeAcademicContext(editingContext);

      set({
        savedContext: normalized,
        editingContext: normalized,
      });
    },

    cancelEditing: () => {
      const { savedContext } = get();
      set({
        editingContext: { ...savedContext },
      });
    },

    resetEditingContext: () => {
      set({ editingContext: { ...EMPTY_CONTEXT } });
    },
  }),
  Object.is,
);

