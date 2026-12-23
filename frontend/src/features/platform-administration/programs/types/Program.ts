export type ProgramStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface Program {
  id: number;
  educationSystemId: number;
  educationSystemName?: string;
  title: string;
  code: string;
  description?: string | null;
  goals?: string | null;
  status: ProgramStatus;
  currentVersion: number;
  publishedVersion: number | null;
  snapshotId: string | null;
  copiedFromProgramId: number | null;
  gradeCount: number;
  subjectCount: number;
  lessonsActualTotal: number;
  lessonsPlannedTotal: number;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface CreateProgramRequest {
  educationSystemId: number;
  title: string;
  code?: string;
  description?: string;
  goals?: string;
}

export interface UpdateProgramRequest {
  educationSystemId?: number;
  title?: string;
  code?: string;
  description?: string;
  goals?: string;
}

export interface ProgramGrade {
  id: number;
  programId: number;
  gradeLevelId: number;
  gradeLevelName: string;
  gradeLevel: number;
}

export interface ProgramGradeSubject {
  id: number;
  programGradeId: number;
  programId: number;
  gradeLevelId: number;
  gradeLevelName: string;
  gradeLevel: number;
  subjectId: number;
  subjectName: string;
  sortOrder?: number;
  active: boolean;
  /**
   * Агрегаты наполнения уроками (ProgramGradeSubjectResponse):
   * присутствуют в GET /api/v1/programs/{id}/subjects.
   */
  lessonsActualTotal?: number;
  lessonsPlannedTotal?: number;
}

export interface ProgramGradeStructure {
  programGradeId: number;
  gradeLevelId: number;
  gradeLevelName: string;
  gradeLevel: number;
  subjects: ProgramGradeSubject[];
}

export interface ProgramStructure {
  programId: number;
  programTitle: string;
  educationSystemId: number;
  educationSystemName: string;
  grades: ProgramGradeStructure[];
}

export interface GenerateStructureRequest {
  gradeLevelIds: number[];
  subjectIds: number[];
}

export interface GenerateStructureResponse {
  createdGradeSubjects: number;
  createdCurricula: number;
  skippedExisting: number;
}

export interface UpdateGradesRequest {
  gradeLevelIds: number[];
}

export interface AddSubjectRequest {
  subjectId: number;
  gradeLevelIds: number[];
}

export interface CopySubjectsRequest {
  sourceGradeLevelId: number;
  targetGradeLevelIds: number[];
}

export interface CopySubjectsResponse {
  copiedCount: number;
  skippedDuplicateCount: number;
}
