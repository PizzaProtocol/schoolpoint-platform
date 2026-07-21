import { QuestionType, type DifficultyLevel } from '../../core/enums';
import type { QuestionOption } from '../../shared/model';
import { getRenderer } from '../ui/renders/registry';

export interface ValidationErrors {
  title?: string;
  questionText?: string;
  questionType?: string;
  difficultyLevel?: string;
  points?: string;
  activityId?: string;
  options?: string;
}

export function validateQuestion(data: {
  title: string;
  questionText: string;
  questionType: QuestionType;
  difficultyLevel: DifficultyLevel;
  points: number;
  activityId: number | null;
  options: QuestionOption[];
}): ValidationErrors {
  const errors: ValidationErrors = {};

  if (!data.title.trim()) errors.title = 'Title is required.';
  else if (data.title.length > 255) errors.title = 'Title must be 255 characters or less.';

  if (!data.questionText.trim()) errors.questionText = 'Question text is required.';

  if (!data.activityId) errors.activityId = 'Activity is required.';

  if (data.difficultyLevel < 1 || data.difficultyLevel > 5) errors.difficultyLevel = 'Difficulty must be between 1 and 5.';

  if (data.points <= 0) errors.points = 'Points must be greater than 0.';

  const renderer = (() => { try { return getRenderer(data.questionType); } catch { return null; } })();
  if (renderer) {
    const optionError = renderer.validate(data.options);
    if (optionError) errors.options = optionError;
  }

  return errors;
}
