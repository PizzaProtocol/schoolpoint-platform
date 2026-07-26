export interface GradeSubject {
  id: number;
  programId: number;
  subjectId: number;
  subjectName?: string;
  gradeId: number;
  gradeName?: string;
  topicCount?: number;
  currentVersion?: number;
  publishedVersion?: number | null;
  createdAt: string;
}

export interface CurriculumInfo {
  id: number;
  gradeLevel: string;
  title: string;
  hours: number;
  sortOrder: number;
}

export interface GradeSubjectWithCurriculum extends GradeSubject {
  curricula: CurriculumInfo[];
  description: string | null;
  code: string;
  title: string;
  sortOrder: number;
  updatedAt: string;
  version: number;
}

export interface CreateGradeSubjectRequest {
  programId: number;
  subjectId: number;
  gradeId: number;
}
