/**
 * ProgramGradeSubjectResponse (backend DTO) с агрегатами наполнения уроками.
 * Источник: GET /api/v1/program-grade-subjects/{id}
 * (см. backend/docs/api/openapi-program-grade-subjects.yaml).
 */
export interface ProgramGradeSubjectResponse {
  id: number;
  programGradeId: number;
  programId: number;
  gradeLevelId: number;
  gradeLevelName: string;
  gradeLevel: number;
  subjectId: number;
  subjectName: string;
  sortOrder: number;
  active: boolean;
  /** Фактическое число неудалённых уроков по неудалённым темам предмета. */
  lessonsActualTotal: number;
  /** Сумма эффективных target по темам предмета (override → user default → 5). */
  lessonsPlannedTotal: number;
}
