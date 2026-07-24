import { useContextStore } from './context.store';
import type { TenantContext, SchoolContext } from './context.types';

export function useTenant(): TenantContext | null {
  return useContextStore((s) => s.tenant);
}

export function useSchool(): SchoolContext | null {
  return useContextStore((s) => s.school);
}

export const useSetTenant = () => useContextStore((s) => s.setTenant);

export const useSetSchool = () => useContextStore((s) => s.setSchool);

export const useClearContext = () => useContextStore((s) => s.clear);

export function useContextReady(): boolean {
  return useContextStore((s) => s.initialized);
}

export function useContextLoading(): boolean {
  return useContextStore((s) => s.loading);
}
