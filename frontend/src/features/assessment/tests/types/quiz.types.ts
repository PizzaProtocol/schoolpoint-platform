export interface QuizListItem {
  id: string;
  title: string;
  quizType: string;
  status: string;
  questionCount: number;
  createdBy: number;
  createdAt: string;
  updatedAt: string;
}

export interface QuizCreateRequest {
  title: string;
  description?: string;
  quizType: string;
  timeLimitMinutes?: number;
  attemptLimit?: number;
  randomOrder?: boolean;
  shuffleAnswers?: boolean;
  passingScorePercent?: number;
}

export interface QuizUpdateRequest extends QuizCreateRequest {
  status?: string;
}

export interface QuizFilters {
  page: number;
  size: number;
  search?: string;
  status?: string;
  sort?: string;
}
