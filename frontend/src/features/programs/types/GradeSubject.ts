export interface GradeSubject {
  id: number;
  programId: number;
  subjectId: number;
  subjectName?: string;
  gradeId: number;
  gradeName?: string;
  topicCount?: number;
  createdAt: string;
}

export interface CreateGradeSubjectRequest {
  programId: number;
  subjectId: number;
  gradeId: number;
}
