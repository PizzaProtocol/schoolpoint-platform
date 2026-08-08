import type { AcademicContext } from './academic-context.types';

export function normalizeAcademicContext(
  state: AcademicContext,
): AcademicContext {
  const hasProgram = state.programId != null;
  const hasSubject = hasProgram && state.subjectId != null;
  const hasGrade = hasSubject && state.gradeId != null;

  return {
    educationSystemId: state.educationSystemId,
    educationSystemName: state.educationSystemName,
    programId: hasProgram ? state.programId : undefined,
    programName: hasProgram ? state.programName : undefined,
    programStatus: hasProgram ? state.programStatus : undefined,
    subjectId: hasSubject ? state.subjectId : undefined,
    subjectName: hasSubject ? state.subjectName : undefined,
    gradeId: hasGrade ? state.gradeId : undefined,
    gradeName: hasGrade ? state.gradeName : undefined,
  };
}
