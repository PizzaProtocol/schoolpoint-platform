import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { TenantContext, SchoolContext, UserContext } from './context.types';
import { STORAGE_KEYS } from '../utils/storageKeys';

interface ContextState {
  tenant: TenantContext | null;
  school: SchoolContext | null;
  loading: boolean;
  initialized: boolean;
}

interface ContextActions {
  setTenant: (tenant: TenantContext) => void;
  setSchool: (school: SchoolContext) => void;
  clear: () => void;
  initialize: (ctx: UserContext) => void;
  startLoading: () => void;
  finishLoading: () => void;
  markInitialized: () => void;
}

type ContextStore = ContextState & ContextActions;

export const useContextStore = create<ContextStore>()(
  persist(
    (set) => ({
      tenant: null,
      school: null,
      loading: false,
      initialized: false,

      setTenant: (tenant) => set({ tenant, school: null }),

      setSchool: (school) =>
        set((state) => {
          if (!state.tenant) {
            console.warn('Cannot select school without selected tenant.');
            return state;
          }
          return { school };
        }),

      clear: () => set({ tenant: null, school: null, loading: false, initialized: false }),

      initialize: (ctx) => set({
        tenant: ctx.tenant,
        school: ctx.school,
        initialized: true,
        loading: false,
      }),

      startLoading: () => set({ loading: true }),

      finishLoading: () => set({ loading: false }),

      markInitialized: () => set({ initialized: true, loading: false }),
    }),
    {
      name: STORAGE_KEYS.CONTEXT,
      storage: createJSONStorage(() => localStorage),
      // Persist only tenant.
      // Active school is always resolved from the backend context.
      partialize: (state) => ({ tenant: state.tenant }),
    },
  ),
);
