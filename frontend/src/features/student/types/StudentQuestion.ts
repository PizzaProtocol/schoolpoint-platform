import type { AnswerFeedbackMode, InputType, YoutubeBlockData } from '../../content-studio/questions/types/Question';

export type InputEvaluationStatus = 'CORRECT' | 'INCORRECT' | 'HIDDEN' | 'NOT_EVALUATED';
export type QuestionEvaluationStatus = 'EVALUATED' | 'PENDING' | 'NOT_EVALUATED';

/**
 * Падежи и уровни серьезности рекомендаций приходят от бэкенда.
 * UI не формирует тексты рекомендаций, а только отображает их.
 */
export type RecommendationType = 'EXTRACT_WHOLE_PART' | 'REDUCE_FRACTION' | 'BOTH';
export type RecommendationSeverity = 'INFO' | 'WARNING';

export interface Recommendation {
  type: RecommendationType;
  text: string;
  severity: RecommendationSeverity;
}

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
  /** MATH/YOUTUBE are returned by the backend for structured content. */
  type: 'TEXT' | 'INPUT' | 'MATH' | 'YOUTUBE';
  value?: string;
  id?: string;
  /** YOUTUBE block data (no position; shared youtube-block-data contract). */
  data?: YoutubeBlockData;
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
  /** Pedagogical recommendations (side-channel, do not affect scoring). */
  recommendations?: Recommendation[];
}
