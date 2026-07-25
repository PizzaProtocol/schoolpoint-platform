export interface GradeSubjectResponse {
  id: number;
  programId: number;
  programTitle: string;
  subjectId: number;
  subjectName: string;
  gradeId: number;
  gradeName: string;
  code: string;
  title: string;
  description: string | null;
  sortOrder: number;
  currentVersion: number;
  publishedVersion: number | null;
  snapshotId: string | null;
  curricula: CurriculumResponse[];
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface CurriculumResponse {
  id: number;
  gradeLevel: string;
  title: string;
  hours: number;
  sortOrder: number;
}

export interface GradeSubjectCreateRequest {
  programId: number;
  subjectId: number;
  gradeId: number;
  code: string;
  title: string;
  description?: string;
  sortOrder: number;
}

export interface GradeSubjectUpdateRequest {
  title: string;
  description?: string;
  sortOrder: number;
}

export interface GradeSubjectFilters {
  search?: string;
  page: number;
  size: number;
}
