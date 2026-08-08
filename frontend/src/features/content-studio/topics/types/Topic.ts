export type TopicStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export type VisibilityScope = 'PRIVATE' | 'CLASS' | 'SCHOOL' | 'PUBLIC' | 'RESTRICTED';

export interface Topic {
  id: number;
  programGradeSubjectId?: number;
  subjectName?: string;
  /** @deprecated Use programGradeSubjectId instead */
  curriculumId?: number | null;
  /** @deprecated Use subjectName instead */
  curriculumTitle?: string | null;
  code: string;
  title: string;
  description?: string | null;
  sortOrder: number;
  estimatedHours?: number | null;
  status: TopicStatus;
  visibilityScope?: VisibilityScope | null;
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
  gradeId: number;
  subjectId: number;
}

export interface CreateTopicRequest {
  title: string;
  description?: string | null;
  sortOrder: number;
  estimatedHours?: number | null;
}

export interface UpdateTopicRequest {
  title: string;
  description?: string | null;
  sortOrder: number;
  estimatedHours?: number | null;
}

export interface TopicVisibilityChangeRequest {
  visibilityScope: VisibilityScope;
}
