import { shallow } from 'zustand/shallow';
import { useAcademicContextStore, selectIsDirty } from './AcademicContextStore';
import type { AcademicContext, AcademicContextStore, ContextSelection } from './academic-context.types';

export function useAcademicContext(): AcademicContext {
  return useAcademicContextStore((s) => s.savedContext, shallow);
}

const entityFields = {
  educationSystem: { id: 'educationSystemId', name: 'educationSystemName' },
  program: { id: 'programId', name: 'programName' },
  grade: { id: 'gradeId', name: 'gradeName' },
  subject: { id: 'subjectId', name: 'subjectName' },
} as const satisfies Record<string, { id: keyof AcademicContext; name: keyof AcademicContext }>;

function selectEntity(key: keyof typeof entityFields): (s: AcademicContextStore) => ContextSelection | null {
  return (s) => {
    const fields = entityFields[key];
    const id = s.savedContext[fields.id];
    const name = s.savedContext[fields.name];
    return id != null && name != null ? { id, name } : null;
  };
}

export const useAcademicEducationSystem = () => useAcademicContextStore(selectEntity('educationSystem'), shallow);
export const useAcademicProgram = () => useAcademicContextStore(selectEntity('program'), shallow);
export const useAcademicGrade = () => useAcademicContextStore(selectEntity('grade'), shallow);
export const useAcademicSubject = () => useAcademicContextStore(selectEntity('subject'), shallow);

export function useSetSavedContext() {
  return useAcademicContextStore((s) => s.setSavedContext);
}

export function useClearAcademicContext() {
  return useAcademicContextStore((s) => s.clear);
}

export function useClearSavedContext() {
  return useAcademicContextStore((s) => s.clearSavedContext);
}

export function useEditingContext(): AcademicContext {
  return useAcademicContextStore((s) => s.editingContext, shallow);
}

export function useStartEditing() {
  return useAcademicContextStore((s) => s.startEditing);
}

export function useIsDirty(): boolean {
  return useAcademicContextStore(selectIsDirty, shallow);
}

export function useUpdateContextSelection() {
  return useAcademicContextStore((s) => s.updateContextSelection);
}

export function useApplyEditing() {
  return useAcademicContextStore((s) => s.applyEditing);
}

export function useCancelEditing() {
  return useAcademicContextStore((s) => s.cancelEditing);
}

export function useResetEditingContext() {
  return useAcademicContextStore((s) => s.resetEditingContext);
}

export enum ContextRequirement {
  PROGRAM = 'PROGRAM',
  PROGRAM_GRADE = 'PROGRAM_GRADE',
  PROGRAM_GRADE_SUBJECT = 'PROGRAM_GRADE_SUBJECT',
}

export function useHasAcademicContext(requirement: ContextRequirement): boolean {
  const ctx = useAcademicContext();

  switch (requirement) {
    case ContextRequirement.PROGRAM:
      return ctx.programId != null;
    case ContextRequirement.PROGRAM_GRADE:
      return ctx.programId != null && ctx.gradeId != null;
    case ContextRequirement.PROGRAM_GRADE_SUBJECT:
      return ctx.programId != null && ctx.gradeId != null && ctx.subjectId != null;
  }
}
