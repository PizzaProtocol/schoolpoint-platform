import React from 'react';
import {
  Box,
  Button,
  Stack,
  Typography,
} from '@mui/material';
import type { OnboardingQuestion } from '../types';
import { QuestionRenderer } from './QuestionRenderer';
import { useTranslation } from '../../../shared/i18n/useTranslation';

interface OnboardingQuizFormProps {
  questions: OnboardingQuestion[];
  answers: Record<string, string>;
  onAnswerChange: (questionCode: string, value: string) => void;
  onSubmit: () => void;
  isSubmitting: boolean;
}

export const OnboardingQuizForm: React.FC<OnboardingQuizFormProps> = ({
  questions,
  answers,
  onAnswerChange,
  onSubmit,
  isSubmitting,
}) => {
  const { t } = useTranslation();
  const allAnswered = questions.every((q) => answers[q.questionCode]?.length > 0);

  return (
    <Box>
      <Typography variant="h5" gutterBottom sx={{ fontWeight: 700, mb: 3 }}>
        {t('onboarding.title')}
      </Typography>
      <Stack spacing={3}>
        {questions.map((question) => (
          <QuestionRenderer
            key={question.questionCode}
            question={question}
            value={answers[question.questionCode] || ''}
            onChange={(value) => onAnswerChange(question.questionCode, value)}
          />
        ))}
      </Stack>
      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4 }}>
        <Button
          variant="contained"
          size="large"
          onClick={onSubmit}
          disabled={!allAnswered || isSubmitting}
          sx={{ minWidth: 200 }}
        >
          {isSubmitting ? t('onboarding.submitting') : t('onboarding.finishButton')}
        </Button>
      </Box>
    </Box>
  );
};
