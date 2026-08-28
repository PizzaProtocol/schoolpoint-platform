export type QuestionType = 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TRUE_FALSE' | 'SHORT_TEXT' | 'NUMBER' | 'INPUT' | 'MATCHING' | 'ORDERING';

export type InputType = 'TEXT' | 'NUMBER' | 'DECIMAL';

export type QuestionStatus = 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED' | 'ARCHIVED';

export interface InputContentElement {
  type: 'TEXT' | 'INPUT' | 'MATH';
  value?: string;
  id?: string;
  position?: { x: number; y: number };
}

export interface InputDefinition {
  id: string;
  inputType: InputType;
  correctAnswers: string[];
  caseSensitive: boolean;
}

export interface InputQuestionContent {
  content: InputContentElement[];
  inputs: InputDefinition[];
}

export interface QuestionOption {
  id: string;
  text: string;
  correct: boolean;
  orderNumber: number;
}

export interface TagResponse {
  id: string;
  name: string;
  color: string;
}

export interface QuestionVersionResponse {
  id: string;
  versionNumber: number;
  title: string;
  questionText: string;
  explanation: string;
  questionType: QuestionType;
  difficultyLevel: number;
  points: number;
  xpReward: number | null;
  status: QuestionStatus;
  contentScope: string;
  subjectId: number | null;
  topicId: number | null;
  chapterId: number | null;
  version: number;
  tags: TagResponse[];
  options: QuestionOption[];
  content: InputQuestionContent | null;
  createdAt: string;
}

export interface QuestionResponse {
  id: string;
  createdBy: number;
  activityId: number | null;
  currentVersion: QuestionVersionResponse | null;
  publishedVersion: QuestionVersionResponse | null;
  snapshotId: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
  versions: QuestionVersionResponse[];
}

export interface CreateQuestionRequest {
  title: string;
  questionText: string;
  explanation?: string;
  questionType: QuestionType;
  difficultyLevel: number;
  points: number;
  xpReward?: number;
  activityId?: number;
  subjectId?: number;
  topicId?: number;
  chapterId?: number;
  tagIds?: string[];
  options?: { text: string; correct: boolean; orderNumber: number }[];
  correctAnswer?: string;
  content?: InputQuestionContent;
}

export interface UpdateQuestionRequest {
  title: string;
  questionText: string;
  explanation?: string;
  questionType: QuestionType;
  difficultyLevel: number;
  points: number;
  xpReward?: number;
  subjectId?: number;
  topicId?: number;
  chapterId?: number;
  tagIds?: string[];
  options?: { id?: string; text: string; correct: boolean; orderNumber: number }[];
  correctAnswer?: string;
  content?: InputQuestionContent;
  expectedVersion: number;
}

export interface SubmitInputAnswerRequest {
  questionVersionId: string;
  answers: Record<string, string>;
}

export interface InputAnswerResult {
  questionVersionId: string;
  inputResults: Record<string, boolean>;
  correct: boolean;
  earnedPoints: number;
  maxPoints: number;
}
