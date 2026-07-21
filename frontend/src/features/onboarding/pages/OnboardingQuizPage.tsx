import React, { useState, useCallback } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Container,
  Typography,
} from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { useOnboardingQuiz } from '../hooks/useOnboardingQuiz';
import { useSubmitOnboardingQuiz } from '../hooks/useSubmitOnboardingQuiz';
import { OnboardingQuizForm } from '../components/OnboardingQuizForm';
import { OnboardingResult } from '../components/OnboardingResult';
import type { SubmitResponse } from '../types';
import { ROUTES } from '../../../app/router/routes';
import { useTranslation } from '../../../shared/i18n/useTranslation';

const ERROR_ALREADY_COMPLETED = 'already_completed';
const ERROR_NOT_AVAILABLE = 'not_available';
const ERROR_GENERIC = 'generic';

type ErrorKey = typeof ERROR_ALREADY_COMPLETED | typeof ERROR_NOT_AVAILABLE | typeof ERROR_GENERIC;

type PageState =
  | { type: 'loading' }
  | { type: 'error'; message: ErrorKey; isFatal: boolean }
  | { type: 'quiz' }
  | { type: 'submitting' }
  | { type: 'result'; result: SubmitResponse };

export const OnboardingQuizPage: React.FC = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { data: questions, isLoading, isError, error, refetch } = useOnboardingQuiz();
  const submitMutation = useSubmitOnboardingQuiz();

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [pageState, setPageState] = useState<PageState>({ type: 'loading' });

  React.useEffect(() => {
    if (isLoading) {
      setPageState({ type: 'loading' });
    } else if (isError) {
      const message = extractErrorMessage(error);
      const isFatal = message === ERROR_ALREADY_COMPLETED || message === ERROR_NOT_AVAILABLE;
      setPageState({ type: 'error', message, isFatal });
    } else if (questions && questions.length > 0) {
      setPageState({ type: 'quiz' });
    } else {
      setPageState({ type: 'error', message: ERROR_NOT_AVAILABLE, isFatal: true });
    }
  }, [isLoading, isError, error, questions]);

  const handleAnswerChange = useCallback((questionCode: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [questionCode]: value }));
  }, []);

  const handleSubmit = useCallback(() => {
    if (submitMutation.isPending) return;

    setPageState({ type: 'submitting' });
    const payload = {
      answers: Object.entries(answers).map(([questionCode, selectedOption]) => ({
        questionCode,
        selectedOption,
      })),
    };

    submitMutation.mutate(payload, {
      onSuccess: (result) => {
        setPageState({ type: 'result', result });
      },
      onError: (err) => {
        const message = extractErrorMessage(err);
        if (message === ERROR_ALREADY_COMPLETED) {
          setPageState({ type: 'error', message, isFatal: true });
        } else {
          setPageState({ type: 'error', message: ERROR_GENERIC, isFatal: false });
        }
      },
    });
  }, [answers, submitMutation]);

  const handleFinish = useCallback(() => {
    navigate(ROUTES.profile);
  }, [navigate]);

  const errorLabel = (key: ErrorKey): { title: string; description: string } => {
    switch (key) {
      case ERROR_NOT_AVAILABLE:
        return { title: t('onboarding.quizNotAvailable'), description: t('onboarding.quizNotAvailableDesc') };
      case ERROR_ALREADY_COMPLETED:
        return { title: t('onboarding.alreadyCompleted'), description: t('onboarding.alreadyCompletedDesc') };
      default:
        return { title: t('onboarding.errorGeneric'), description: t('onboarding.errorGenericDesc') };
    }
  };

  const renderError = () => {
    if (pageState.type !== 'error') return null;
    const cfg = errorLabel(pageState.message);
    return (
      <Box sx={{ textAlign: 'center', py: 8 }}>
        <Alert severity="warning" sx={{ mb: 2, maxWidth: 480, mx: 'auto' }}>
          <Typography variant="h6" fontWeight={600}>
            {cfg.title}
          </Typography>
          <Typography variant="body2">{cfg.description}</Typography>
        </Alert>
        {!pageState.isFatal && (
          <Button onClick={() => refetch()} variant="outlined" sx={{ mt: 2 }}>
            {t('onboarding.retry')}
          </Button>
        )}
        {pageState.isFatal && (
          <Button onClick={handleFinish} variant="outlined" sx={{ mt: 2 }}>
            {t('onboarding.goToProfile')}
          </Button>
        )}
      </Box>
    );
  };

  return (
    <Container maxWidth="md" sx={{ py: 4 }}>
      {pageState.type === 'loading' && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress />
        </Box>
      )}
      {pageState.type === 'error' && renderError()}
      {pageState.type === 'quiz' && questions && (
        <OnboardingQuizForm
          questions={questions}
          answers={answers}
          onAnswerChange={handleAnswerChange}
          onSubmit={handleSubmit}
          isSubmitting={false}
        />
      )}
      {pageState.type === 'submitting' && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress />
        </Box>
      )}
      {pageState.type === 'result' && (
        <OnboardingResult result={pageState.result} onFinish={handleFinish} />
      )}
    </Container>
  );
};

function extractErrorMessage(error: unknown): ErrorKey {
  if (error && typeof error === 'object' && 'response' in error) {
    const axiosError = error as { response?: { status?: number; data?: { message?: string } } };
    if (axiosError.response?.status === 400) {
      const msg = axiosError.response?.data?.message;
      if (msg?.includes?.('already been completed')) return ERROR_ALREADY_COMPLETED;
      if (msg?.includes?.('not available') || msg?.includes?.('not found')) return ERROR_NOT_AVAILABLE;
      return ERROR_GENERIC;
    }
    if (axiosError.response?.status === 404) return ERROR_NOT_AVAILABLE;
  }
  return ERROR_GENERIC;
}
