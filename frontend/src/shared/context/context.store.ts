import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type {
  SchoolContext,
  EducationSystemContext,
  UserContextResponse,
  ExecutionContext,
  ViewScope,
  SchoolViewMode,
} from './context.types';
import { STORAGE_KEYS } from '../utils/storageKeys';
import { cleanupRegistry } from '../core/cleanupRegistry';

interface ContextState {
  execution: ExecutionContext;
  view: ViewScope;
  loading: boolean;
  initialized: boolean;
}

interface ContextActions {
  setSchool: (school: SchoolContext) => void;
  setEducationSystem: (system: EducationSystemContext) => void;
  setSchoolViewMode: (mode: SchoolViewMode) => void;
  clearExecution: () => void;
  clearView: () => void;
  clearAll: () => void;
  clear: () => void;
  initialize: (ctx: UserContextResponse) => void;
  startLoading: () => void;
  finishLoading: () => void;
  markInitialized: () => void;
}

type ContextStore = ContextState & ContextActions;

const INITIAL_EXECUTION: ExecutionContext = {
  school: null,
  educationSystem: null,
};

const INITIAL_VIEW: ViewScope = {
  schoolMode: 'CURRENT',
};

export const useContextStore = create<ContextStore>()(
  persist(
    (set) => ({
      execution: INITIAL_EXECUTION,
      view: INITIAL_VIEW,
      loading: false,
      initialized: false,

      setSchool: (school) =>
        set((state) => ({
          execution: {
            ...state.execution,
            school,
          },
        })),

      setEducationSystem: (educationSystem) =>
        set((state) => ({
          execution: {
            ...state.execution,
            educationSystem,
          },
        })),

      setSchoolViewMode: (schoolMode) =>
        set((state) => ({
          view: {
            ...state.view,
            schoolMode,
          },
        })),

      clearExecution: () =>
        set(() => ({
          execution: INITIAL_EXECUTION,
        })),

      clearView: () =>
        set(() => ({
          view: INITIAL_VIEW,
        })),

      clearAll: () =>
        set({
          execution: INITIAL_EXECUTION,
          view: INITIAL_VIEW,
          loading: false,
          initialized: false,
        }),

      clear: () =>
        set({
          execution: INITIAL_EXECUTION,
          view: INITIAL_VIEW,
          loading: false,
          initialized: false,
        }),

      initialize: (ctx) =>
        set({
          execution: {
            school: ctx.school,
            educationSystem: null,
          },
          view: INITIAL_VIEW,
          initialized: true,
          loading: false,
        }),

      startLoading: () => set({ loading: true }),

      finishLoading: () => set({ loading: false }),

      markInitialized: () => set({ initialized: true, loading: false }),
    }),
    {
      name: STORAGE_KEYS.EXECUTION_CONTEXT,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        execution: state.execution,
      }),
      migrate: (persistedState: unknown, version: number) => {
        const state = persistedState as Record<string, unknown>;
        if (version === 0) {
          return {
            execution: {
              school: state.school ?? null,
              educationSystem: null,
            },
          } as Partial<ContextState>;
        }
        return state as Partial<ContextState>;
      },
      version: 2,
    },
  ),
);

cleanupRegistry.register(() => {
  useContextStore.getState().clearAll();
});
