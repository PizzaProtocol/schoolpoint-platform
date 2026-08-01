import type { AcademicContext } from './academic-context.types';

export function areAcademicContextsEqual(a: AcademicContext, b: AcademicContext): boolean {
  return (
    a.educationSystemId === b.educationSystemId &&
    a.programId === b.programId &&
    a.gradeId === b.gradeId &&
    a.subjectId === b.subjectId
  );
}
