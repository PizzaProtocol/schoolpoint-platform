import React from 'react';
import type { OnboardingQuestion, QuestionType } from '../types';
import { SingleChoiceQuestion } from './SingleChoiceQuestion';

type QuestionComponent = React.FC<{
  question: OnboardingQuestion;
  value: string;
  onChange: (value: string) => void;
}>;

const TYPE_MAP: Record<QuestionType, QuestionComponent> = {
  SINGLE_CHOICE: SingleChoiceQuestion,
  MULTIPLE_CHOICE: SingleChoiceQuestion,
  OPEN_ANSWER: SingleChoiceQuestion,
};

interface QuestionRendererProps {
  question: OnboardingQuestion;
  value: string;
  onChange: (value: string) => void;
  questionType?: QuestionType;
}

export const QuestionRenderer: React.FC<QuestionRendererProps> = ({
  question,
  value,
  onChange,
  questionType = 'SINGLE_CHOICE',
}) => {
  const Component = TYPE_MAP[questionType];
  return <Component question={question} value={value} onChange={onChange} />;
};
