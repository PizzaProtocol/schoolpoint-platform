export type CurriculumStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface Curriculum {
  id: number;
  programGradeSubjectId: number;
  programId: number;
  programTitle?: string | null;
  subjectId: number;
  subjectName?: string | null;
  gradeLevelId: number;
  gradeLevelName?: string | null;
  gradeLevel?: number | null;
  title: string;
  hours?: number | null;
  sortOrder: number;
  status: CurriculumStatus;
  currentVersion: number;
  publishedVersion?: number | null;
  snapshotId?: string | null;
  createdAt: string;
  updatedAt: string;
  version?: number;
}

export interface CreateCurriculumRequest {
  programGradeSubjectId: number;
  title: string;
  hours?: number;
  sortOrder: number;
}

export interface UpdateCurriculumRequest {
  title: string;
  hours?: number;
  sortOrder: number;
}
