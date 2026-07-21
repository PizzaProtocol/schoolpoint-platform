export type UUID = string;

export const QuestionStatus = {
  DRAFT: 'DRAFT',
  IN_REVIEW: 'IN_REVIEW',
  PUBLISHED: 'PUBLISHED',
  ARCHIVED: 'ARCHIVED',
} as const;
export type QuestionStatus = (typeof QuestionStatus)[keyof typeof QuestionStatus];

export const QuestionType = {
  SINGLE_CHOICE: 'SINGLE_CHOICE',
  MULTIPLE_CHOICE: 'MULTIPLE_CHOICE',
  TRUE_FALSE: 'TRUE_FALSE',
  SHORT_TEXT: 'SHORT_TEXT',
  NUMBER: 'NUMBER',
  MATCHING: 'MATCHING',
  ORDERING: 'ORDERING',
  FILL_GAPS: 'FILL_GAPS',
  ESSAY: 'ESSAY',
} as const;
export type QuestionType = (typeof QuestionType)[keyof typeof QuestionType];

export const ContentScope = {
  PRIVATE: 'PRIVATE',
  SCHOOL: 'SCHOOL',
  SYSTEM: 'SYSTEM',
} as const;
export type ContentScope = (typeof ContentScope)[keyof typeof ContentScope];

export const ActivityType = {
  PRACTICE: 'PRACTICE',
  QUIZ: 'QUIZ',
  TEST: 'TEST',
  HOMEWORK: 'HOMEWORK',
  LAB: 'LAB',
  PROJECT: 'PROJECT',
  EXAM: 'EXAM',
  CUSTOM: 'CUSTOM',
} as const;
export type ActivityType = (typeof ActivityType)[keyof typeof ActivityType];

export type DifficultyLevel = 1 | 2 | 3 | 4 | 5;
