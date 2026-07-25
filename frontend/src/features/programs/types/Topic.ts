export interface Topic {
  id: number;
  gradeSubjectId: number;
  name: string;
  code: string;
  description?: string | null;
  order: number;
  lessonCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTopicRequest {
  gradeSubjectId: number;
  name: string;
  code: string;
  description?: string;
}
