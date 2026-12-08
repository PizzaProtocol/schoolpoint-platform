import type { QuestionType, AnswerFeedbackMode, InputType } from '../../content-studio/questions/types/Question';

/**
 * Student-facing legacy question from a live Exercise (no ExerciseReference).
 *
 * Mirrors the backend StudentLegacyQuestionResponse DTO.
 * Contains no correct answers — safe for student view.
 */
export interface StudentLegacyQuestionResponse {
  /** UUID of the published question version — required for Legacy Submit API */
  questionVersionId: string;
  /** UUID of the question aggregate */
  questionId: string;
  /** Question text */
  questionText: string;
  /** Question type (INPUT, FILL_GAPS, FILL_IN_BLANKS, SHORT_TEXT, NUMBER, EXPRESSION, SENTENCE_BUILDER) */
  questionType: QuestionType;
  /** Max points */
  points: number;
  /** Structured content elements (INPUT family only) */
  content: StudentContentElement[];
  /** Sanitized input definitions without correct answers (INPUT family only) */
  inputs: StudentInputDefinition[];
  /** Feedback mode (IMMEDIATE, CREATOR_ONLY, AFTER_COMPLETION) */
  answerFeedbackMode: AnswerFeedbackMode;
  /** Author's explanation (disclosed per feedback policy) */
  explanation?: string | null;
}

export interface StudentContentElement {
  type: 'TEXT' | 'INPUT' | 'MATH';
  value?: string;
  id?: string;
}

export interface StudentInputDefinition {
  id: string;
  inputType: InputType;
  evaluationMode: 'IMMEDIATE' | 'DEFERRED' | 'NO_EVALUATION';
}

/**
 * Response containing published questions for a legacy Activity.
 */
export interface StudentLegacyActivityQuestionsResponse {
  activityId: number;
  exerciseId: number | null;
  exerciseTitle: string | null;
  questions: StudentLegacyQuestionResponse[];
}
