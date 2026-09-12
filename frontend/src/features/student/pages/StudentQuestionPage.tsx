import React, { useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  Paper,
  Button,
  CircularProgress,
  Alert,
  Chip,
} from '@mui/material';
import {
  ArrowBack as ArrowBackIcon,
  Send as SendIcon,
} from '@mui/icons-material';
import { useStudentQuestion } from '../hooks/useStudentQuestion';
import { useSubmitAnswer } from '../hooks/useSubmitAnswer';
import { InlineInputQuestionRenderer } from '../components/InlineInputQuestionRenderer';
import { StudentQuestionResult } from '../components/StudentQuestionResult';
import type { StudentAnswerResult } from '../types/StudentQuestion';

export const StudentQuestionPage: React.FC = () => {
  const { questionId } = useParams<{ questionId: string }>();
  const navigate = useNavigate();

  const { data: question, isLoading, error } = useStudentQuestion(questionId);
  const submitMutation = useSubmitAnswer();

  const [answers, setAnswers] = React.useState<Record<string, string>>({});
  const [result, setResult] = React.useState<StudentAnswerResult | null>(null);

  const handleAnswerChange = useCallback((id: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [id]: value }));
  }, []);

  const handleSubmit = useCallback(async () => {
    if (!question) return;
    try {
      const response = await submitMutation.mutateAsync({
        questionVersionId: question.questionVersionId,
        answers,
      });
      setResult(response);
    } catch {
      submitMutation.reset();
    }
  }, [question, answers, submitMutation]);

  const handleBack = useCallback(() => {
    navigate('/student');
  }, [navigate]);

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">
          Не удалось загрузить вопрос. Попробуйте позже.
        </Alert>
        <Button startIcon={<ArrowBackIcon />} onClick={handleBack} sx={{ mt: 2 }}>
          Назад
        </Button>
      </Box>
    );
  }

  if (!question) return null;

  return (
    <Box sx={{ width: '100%', px: { xs: 2, md: 3 } }}>
      <Paper sx={{ p: { xs: 2, md: 3 }, borderRadius: 2 }}>
        <Button
          startIcon={<ArrowBackIcon />}
          onClick={handleBack}
          sx={{ mb: 2 }}
        >
          Назад
        </Button>

        <Typography variant="h6" sx={{ fontWeight: 600, mb: 2 }}>
          Вопрос
        </Typography>

        <Box sx={{ mb: 3 }}>
          <Chip
            label={`${question.points} ${question.points === 1 ? 'балл' : 'баллов'}`}
            color="primary"
            variant="outlined"
            size="small"
            sx={{ mb: 1 }}
          />
        </Box>

        <InlineInputQuestionRenderer
          content={question.content}
          inputs={question.inputs}
          answers={answers}
          onAnswerChange={handleAnswerChange}
          disabled={result !== null}
        />

        {result && <StudentQuestionResult result={result} />}

        {!result && (
          <Button
            variant="contained"
            startIcon={<SendIcon />}
            onClick={handleSubmit}
            disabled={submitMutation.isPending}
            sx={{ mt: 3 }}
          >
            {submitMutation.isPending ? 'Отправка...' : 'Ответить'}
          </Button>
        )}
      </Paper>
    </Box>
  );
};
