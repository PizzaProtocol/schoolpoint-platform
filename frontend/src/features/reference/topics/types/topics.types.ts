export interface CurriculumTopic {
  id: number;
  curriculumGradeSubjectId: number;
  name: string;
  code?: string;
  description?: string;
  sortOrder: number;
  active: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTopicRequest {
  name: string;
  code?: string;
  description?: string;
  sortOrder?: number;
}

export interface PatchTopicRequest {
  name?: string;
  code?: string;
  description?: string;
  sortOrder?: number;
  version: number;
}

export interface ReorderItem {
  id: number;
  sortOrder: number;
}
