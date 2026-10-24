import type { AnswerFeedbackMode, InputType } from '../../content-studio/questions/types/Question';

export type InputEvaluationStatus = 'CORRECT' | 'INCORRECT' | 'HIDDEN' | 'NOT_EVALUATED';
export type QuestionEvaluationStatus = 'EVALUATED' | 'PENDING' | 'NOT_EVALUATED';

export interface StudentInputDefinition {
  id: string;
  inputType: InputType;
  evaluationMode: 'IMMEDIATE' | 'DEFERRED' | 'NO_EVALUATION';
}

export interface StudentInputQuestionResponse {
  questionVersionId: string;
  questionText: string;
  content: StudentContentElement[];
  inputs: StudentInputDefinition[];
  points: number;
  answerFeedbackMode: AnswerFeedbackMode;
  /**
   * Server-confirmed completion of the whole assigned work.
   * Optional: a server that does not send it is treated as "not completed"
   * (fail-closed) — the client never infers completion on its own.
   */
  assignmentCompleted?: boolean;
  explanation?: string | null;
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
  /**
   * Server-confirmed completion of the whole assigned work after this attempt.
   * The answer that finishes the work carries the confirmed state, so the
   * second feedback level opens without an extra request.
   */
  assignmentCompleted?: boolean;
  /** Author's explanation — disclosed by the server only when the policy allows. */
  explanation?: string | null;
}
