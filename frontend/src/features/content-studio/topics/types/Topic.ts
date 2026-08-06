export type TopicStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface Topic {
  id: number;
  curriculumId: number;
  curriculumTitle?: string | null;
  code: string;
  title: string;
  description?: string | null;
  sortOrder: number;
  estimatedHours?: number | null;
  status: TopicStatus;
  visibilityScope?: string;
  currentVersion: number;
  publishedVersion?: number | null;
  snapshotId?: string | null;
  createdAt: string;
  updatedAt: string;
  lessonCount?: number;
  activityCount?: number;
}

export interface TopicContext {
  programId: number;
  programGradeId: number;
  subjectId: number;
}

export interface CreateTopicRequest {
  code: string;
  title: string;
  description?: string;
  sortOrder: number;
  estimatedHours?: number;
  visibilityScope: string;
}

export interface UpdateTopicRequest {
  title?: string;
  description?: string;
  sortOrder?: number;
  estimatedHours?: number;
}
