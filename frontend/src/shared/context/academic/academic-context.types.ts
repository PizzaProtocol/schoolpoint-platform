import type { ContextProgramStatus } from '../../api/types/content-context.types';

export interface AcademicContext {
  educationSystemId?: number;
  educationSystemName?: string;
  programId?: number;
  programName?: string;
  programStatus?: ContextProgramStatus;
  gradeId?: number;
  gradeName?: string;
  subjectId?: number;
  subjectName?: string;
  programGradeId?: number;
}

export type ContextIdField =
  | 'educationSystemId'
  | 'programId'
  | 'gradeId'
  | 'subjectId';

export interface ContextSelection {
  id: number;
  name: string;
  status?: ContextProgramStatus;
}

export interface AcademicContextActions {
  setSavedContext: (context: AcademicContext) => void;
  clear: () => void;
  clearSavedContext: () => void;
  startEditing: () => void;
  updateContextSelection: (field: ContextIdField, selection: ContextSelection | null) => void;
  applyEditing: () => void;
  cancelEditing: () => void;
  resetEditingContext: () => void;
}

export interface AcademicContextStore extends AcademicContextActions {
  savedContext: AcademicContext;
  editingContext: AcademicContext;
}
