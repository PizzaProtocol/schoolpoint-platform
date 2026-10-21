import type { AnswerFeedbackMode, InputType } from '../../content-studio/questions/types/Question';

export type InputEvaluationStatus = 'CORRECT' | 'INCORRECT' | 'HIDDEN' | 'NOT_EVALUATED';
export type QuestionEvaluationStatus = 'EVALUATED' | 'PENDING' | 'NOT_EVALUATED';

export interface StudentInputDefinition {
  id: string;
  inputType: InputType;
}

export interface StudentInputQuestionResponse {
  questionVersionId: string;
  questionText: string;
  content: StudentContentElement[];
  inputs: StudentInputDefinition[];
  points: number;
  answerFeedbackMode: AnswerFeedbackMode;
}

export interface StudentContentElement {
  /** MATH is returned by the backend for structured INPUT/FILL_GAPS content. */
  type: 'TEXT' | 'INPUT' | 'MATH';
  value?: string;
  id?: string;
}

export interface StudentSubmitAnswerRequest {
  questionVersionId: string;
  answers: Record<string, string>;
}

export interface StudentAnswerResult {
  questionVersionId: string;
  evaluationStatus: QuestionEvaluationStatus;
  inputStatuses: Record<string, InputEvaluationStatus>;
  correct: boolean | null;
  earnedPoints: number | null;
  maxPoints: number;
}
