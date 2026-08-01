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
  gradeCount: number;
  subjectCount: number;
  createdAt: string;
  updatedAt: string;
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
}

export interface UpdateGradesRequest {
  gradeLevelIds: number[];
}

export interface AddSubjectRequest {
  subjectId: number;
  gradeLevelIds: number[];
}
