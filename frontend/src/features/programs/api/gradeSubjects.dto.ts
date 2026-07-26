export interface CurriculumEntryResponse {
  id: number;
  gradeLevel: string;
  title: string;
  hours: number;
  sortOrder: number;
}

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
  curricula: CurriculumEntryResponse[];
  createdAt: string;
  updatedAt: string;
  version: number;
}
