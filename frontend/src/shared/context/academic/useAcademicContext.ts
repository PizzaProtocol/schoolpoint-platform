import { useMemo } from 'react';
import { shallow } from 'zustand/shallow';
import { useAcademicContextStore, selectIsDirty } from './AcademicContextStore';
import { useActivePrograms } from './useActivePrograms';
import { getProgramEditState, type ProgramEditState } from './useProgramEditState';
import type { AcademicContext, AcademicContextStore, ContextSelection } from './academic-context.types';
import type { ContextProgramStatus } from '../../api/types/content-context.types';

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

/**
 * Статус программы текущего рабочего контекста.
 * Источник истины — список активных программ (сервер), при отсутствии данных
 * используется статус, сохранённый в контексте (localStorage/preferences).
 */
export function useAcademicProgramStatus(): ContextProgramStatus | undefined {
  const ctx = useAcademicContext();
  const { data: programs } = useActivePrograms();
  const fromList = programs?.find((p) => p.id === ctx.programId)?.status;
  return fromList ?? ctx.programStatus;
}

/**
 * Edit-state программы текущего рабочего контекста Content Studio.
 * Источник статуса — список активных программ (сервер), при отсутствии данных
 * используется статус, сохранённый в контексте (localStorage/preferences).
 */
export function useAcademicContextEditState(): ProgramEditState {
  const ctx = useAcademicContext();
  const { data: programs } = useActivePrograms();
  const status = programs?.find((p) => p.id === ctx.programId)?.status ?? ctx.programStatus;
  return useMemo(
    () => getProgramEditState(status ?? 'DRAFT'),
    [status],
  );
}

/**
 * Read Only режим Content Studio (ADR-014 Copy-on-Write):
 * опубликованная программа доступна только для просмотра;
 * изменения возможны только в рабочем черновике.
 */
export function useIsAcademicContextReadOnly(): boolean {
  return useAcademicContextEditState().readOnly;
}

export const ContextRequirement = {
  PROGRAM: 'PROGRAM',
  PROGRAM_GRADE: 'PROGRAM_GRADE',
  PROGRAM_GRADE_SUBJECT: 'PROGRAM_GRADE_SUBJECT',
} as const;
export type ContextRequirement = (typeof ContextRequirement)[keyof typeof ContextRequirement];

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
