export interface TopicResponse {
  id: number;
  gradeSubjectId: number;
  gradeSubjectTitle: string;
  code: string;
  title: string;
  description: string | null;
  sortOrder: number;
  currentVersion: number;
  publishedVersion: number | null;
  snapshotId: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface TopicCreateRequest {
  gradeSubjectId: number;
  code: string;
  title: string;
  description?: string;
  sortOrder: number;
}

export interface TopicUpdateRequest {
  code: string;
  title: string;
  description?: string;
  sortOrder: number;
}

export interface ReorderItem {
  id: number;
  sortOrder: number;
}
