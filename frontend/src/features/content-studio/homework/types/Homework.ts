import type { ContentDifficulty } from '../../activities/types/Activity';

export type HomeworkStatus = 'DRAFT' | 'ARCHIVED';

export type HomeworkItemType = 'EXERCISE' | 'TEST';

export interface HomeworkItem {
  id: number;
  type: HomeworkItemType;
  exerciseId: number | null;
  testId: string | null;
  difficulty: ContentDifficulty | null;
  points: number | null;
  sortOrder: number;
}

export interface Homework {
  id: number;
  lessonId: number;
  title: string | null;
  description: string | null;
  status: HomeworkStatus;
  items: HomeworkItem[];
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface HomeworkUpdateRequest {
  title: string;
  description: string | null;
}

export interface HomeworkItemCreateRequest {
  type: HomeworkItemType;
  exerciseId: number | null;
  testId: string | null;
}
