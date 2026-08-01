export { useAcademicContextStore, selectIsDirty } from './AcademicContextStore';
export { areAcademicContextsEqual } from './areAcademicContextsEqual';
export { AcademicContextProvider } from './AcademicContextProvider';
export { AcademicContextStorage } from './AcademicContextStorage';
export { useAcademicContextUIStore } from './AcademicContextUIStore';
export {
  useAcademicContext,
  useAcademicEducationSystem,
  useAcademicProgram,
  useAcademicSubject,
  useAcademicGrade,
  useSetSavedContext,
  useClearAcademicContext,
  useClearSavedContext,
  useEditingContext,
  useStartEditing,
  useIsDirty,
  useUpdateContextSelection,
  useApplyEditing,
  useCancelEditing,
  useResetEditingContext,
  useHasAcademicContext,
  ContextRequirement,
} from './useAcademicContext';

export type {
  AcademicContext,
  ContextIdField,
  ContextSelection,
  AcademicContextActions,
  AcademicContextStore,
} from './academic-context.types';

export type { SaveStatus } from './AcademicContextUIStore';
