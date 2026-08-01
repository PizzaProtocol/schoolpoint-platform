import type { AcademicContext } from './academic-context.types';
import type { ProfilePreferences } from '../../../features/account/types/preferences.types';

export function preferencesToAcademicContext(prefs: ProfilePreferences): AcademicContext {
  return {
    educationSystemId: prefs.selectedEducationSystemId ?? undefined,
    educationSystemName: prefs.selectedEducationSystemName ?? undefined,
    programId: prefs.selectedProgramId ?? undefined,
    programName: prefs.selectedProgramName ?? undefined,
    subjectId: prefs.selectedSubjectId ?? undefined,
    subjectName: prefs.selectedSubjectName ?? undefined,
    gradeId: prefs.selectedGradeId ?? undefined,
    gradeName: prefs.selectedGradeName ?? undefined,
  };
}

export function academicContextToPreferences(
  context: AcademicContext,
  base: ProfilePreferences,
): ProfilePreferences {
  return {
    ...base,
    selectedEducationSystemId: context.educationSystemId ?? null,
    selectedEducationSystemName: context.educationSystemName ?? '',
    selectedProgramId: context.programId ?? null,
    selectedProgramName: context.programName ?? '',
    selectedSubjectId: context.subjectId ?? null,
    selectedSubjectName: context.subjectName ?? '',
    selectedGradeId: context.gradeId ?? null,
    selectedGradeName: context.gradeName ?? '',
  };
}
