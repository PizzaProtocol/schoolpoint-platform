import type { UUID, DifficultyLevel, ActivityType } from '../core/enums';
import { QuestionStatus, QuestionType, ContentScope } from '../core/enums';

export type { UUID, DifficultyLevel, ActivityType };
export { QuestionStatus, QuestionType, ContentScope };

export interface Grade {
  id: number;
  name: string;
}

export interface Subject {
  id: number;
  name: string;
  gradeId: number;
}

export interface Topic {
  id: number;
  name: string;
  subjectId: number;
}

export interface Chapter {
  id: number;
  name: string;
  topicId: number;
}

export interface Lesson {
  id: number;
  name: string;
  chapterId: number;
}

export interface Activity {
  id: number;
  name: string;
  type: ActivityType;
  lessonId: number;
}

export interface ContentPath {
  grade: Grade;
  subject: Subject;
  topic: Topic;
  chapter: Chapter;
  lesson: Lesson;
  activity: Activity;
}

export interface Tag {
  id: UUID;
  name: string;
  color?: string;
}

export interface QuestionOption {
  id: UUID;
  text: string;
  correct: boolean;
  orderNumber: number;
}

export type QuestionOptionResponse = QuestionOption;

export interface QuestionVersion {
  id: UUID;
  versionNumber: number;
  status: QuestionStatus;
  title: string;
  questionText: string;
  explanation: string;
  questionType: QuestionType;
  difficultyLevel: DifficultyLevel;
  points: number;
  xpReward: number | null;
  contentScope: ContentScope;
  options: QuestionOption[];
  tags: Tag[];
  version: number;
  createdBy: number;
  createdAt: string;
  lockedBy?: number;
  lockedAt?: string;
  subjectId: number | null;
  topicId: number | null;
  chapterId: number | null;
  activityId: number | null;
}

export interface Question {
  id: UUID;
  createdBy: number;
  createdAt: string;
  updatedAt: string;
  currentVersion: QuestionVersion;
  versions?: QuestionVersion[];
}

export interface CreateOptionRequest {
  text: string;
  correct: boolean;
  orderNumber: number;
}

export interface CreateQuestionRequest {
  title: string;
  questionText: string;
  explanation?: string;
  questionType: QuestionType;
  difficultyLevel: DifficultyLevel;
  subjectId: number;
  topicId: number;
  chapterId: number;
  points: number;
  xpReward?: number;
  tagIds?: UUID[];
  options: CreateOptionRequest[];
}

export interface UpdateOptionRequest {
  id?: UUID;
  text: string;
  correct: boolean;
  orderNumber: number;
}

export interface UpdateQuestionVersionRequest {
  title: string;
  questionText: string;
  explanation?: string;
  questionType: QuestionType;
  difficultyLevel: DifficultyLevel;
  points: number;
  xpReward?: number;
  tagIds?: UUID[];
  options: UpdateOptionRequest[];
  expectedVersion: number;
}

export interface QuestionFilters {
  search?: string;
  gradeId?: number;
  subjectId?: number;
  topicId?: number;
  chapterId?: number;
  lessonId?: number;
  activityId?: number;
  type?: QuestionType;
  status?: QuestionStatus;
  difficultyMin?: DifficultyLevel;
  difficultyMax?: DifficultyLevel;
  contentScope?: ContentScope;
  createdBy?: number;
  updatedBy?: number;
  dateCreatedFrom?: string;
  dateCreatedTo?: string;
  dateUpdatedFrom?: string;
  dateUpdatedTo?: string;
  tagIds?: UUID[];
  page: number;
  size: number;
}

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
}

export interface BulkOperationResponse {
  total: number;
  success: number;
  failed: number;
}

export interface BulkUpdateRequest {
  ids: UUID[];
  fields: Partial<{
    difficultyLevel: DifficultyLevel;
    points: number;
    tagIds: UUID[];
    activityId: number;
    scope: ContentScope;
    status: QuestionStatus;
  }>;
}

export interface FieldDiff {
  field: string;
  oldValue: string | null;
  newValue: string | null;
  type: 'changed' | 'added' | 'removed';
}

export interface VersionDiff {
  versionFrom: number;
  versionTo: number;
  fields: FieldDiff[];
}

export type { LookupItem } from '../../../shared/types/lookup';
import type { LookupItem } from '../../../shared/types/lookup';
export type CurriculumLookup = LookupItem;
export type ProgramLookup = LookupItem;
export interface CurriculumGradeLookup {
  id: number;
  curriculumId: number;
  gradeLevelId: number;
  gradeLevelName: string;
  level: number;
  sortOrder: number;
  active: boolean;
}
export interface CurriculumGradeSubjectLookup {
  id: number;
  subjectId: number;
  subjectName: string;
}
export interface TopicLookup {
  id: number;
  name: string;
}
export interface SectionLookup {
  id: number;
  name: string;
}
export interface LessonLookup {
  id: number;
  name: string;
}
