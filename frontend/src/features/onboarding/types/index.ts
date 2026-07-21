export type QuestionType = 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'OPEN_ANSWER';

export interface OnboardingOption {
  value: string;
  label: string;
}

export interface OnboardingQuestion {
  questionCode: string;
  questionText: string;
  options: OnboardingOption[];
}

export interface SubmitAnswer {
  questionCode: string;
  selectedOption: string;
}

export interface SubmitRequest {
  answers: SubmitAnswer[];
}

export interface SubmitResponse {
  totalXp: number;
  level: number;
  currentStreak: number;
  onboardingCompleted: boolean;
}
