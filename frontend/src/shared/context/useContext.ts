import { useContextStore } from './context.store';
import type {
  SchoolContext,
  EducationSystemContext,
  SchoolViewMode,
} from './context.types';

export function useExecutionSchool(): SchoolContext | null {
  return useContextStore((s) => s.execution.school);
}

export function useExecutionEducationSystem(): EducationSystemContext | null {
  return useContextStore((s) => s.execution.educationSystem);
}

export const useSetSchool = () => useContextStore((s) => s.setSchool);
export const useSetEducationSystem = () => useContextStore((s) => s.setEducationSystem);

export function useSchoolViewMode(): SchoolViewMode {
  return useContextStore((s) => s.view.schoolMode);
}

export const useSetSchoolViewMode = () => useContextStore((s) => s.setSchoolViewMode);

export const useClearContext = () => useContextStore((s) => s.clearAll);
export const useClearContextLegacy = () => useContextStore((s) => s.clear);

export function useContextReady(): boolean {
  return useContextStore((s) => s.initialized);
}

export function useContextLoading(): boolean {
  return useContextStore((s) => s.loading);
}

export const useClearExecution = () => useContextStore((s) => s.clearExecution);
export const useClearView = () => useContextStore((s) => s.clearView);
