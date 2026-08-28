export interface QuizListItem {
  id: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  title: string;
  quizType: string;
  status: string;
  questionCount: number;
}

export interface QuizListParams {
  search?: string;
  page?: number;
  size?: number;
  sort?: string;
}
