import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Stack,
  Typography,
  Alert,
  FormControlLabel,
  Checkbox,
  Radio,
  RadioGroup,
} from '@mui/material';
import { Send as SendIcon, RestartAlt as ResetIcon } from '@mui/icons-material';
import { useNotifier } from '../../../app/providers/NotifierProvider';
import { InlineInputQuestionRenderer } from './InlineInputQuestionRenderer';
import { useSubmitAnswer } from '../hooks/useSubmitAnswer';
import type {
  StudentLegacyQuestionResponse,
  StudentContentElement,
  StudentInputDefinition,
} from '../types/StudentLegacyActivity';
import type { StudentAnswerResult } from '../types/StudentQuestion';
import { ApiError } from '../../../shared/api/errors/ApiError';
import { ServerError } from '../../../shared/api/errors/ServerError';
import { resolveFeedbackVisibility } from '@/features/question-player/lib/answerFeedback';
import type { FeedbackVisibility } from '@/features/question-player/lib/answerFeedback';

interface StudentLegacyQuestionCardProps {
  question: StudentLegacyQuestionResponse;
}

/**
 * Student-facing card for a question from a legacy Activity (no ExerciseReference).
 *
 * Uses the existing Legacy Submit API:
 * GET /api/v1/questions/{questionId}/student → questionVersionId
 * POST /api/v1/questions/{questionVersionId}/answer
 *
 * Supports question types: INPUT, FILL_GAPS, FILL_IN_BLANKS, SHORT_TEXT, NUMBER, EXPRESSION, SENTENCE_BUILDER
 */
export const StudentLegacyQuestionCard: React.FC<StudentLegacyQuestionCardProps> = ({
  question,
}) => {
  const { notifyError } = useNotifier();

  const submitMutation = useSubmitAnswer();

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [answersVersionId, setAnswersVersionId] = useState<string | null>(null);
  const [result, setResult] = useState<StudentAnswerResult | null>(null);
  const [assignmentCompleted, setAssignmentCompleted] = useState(false);
  const [disclosedExplanation, setDisclosedExplanation] = useState<string | null>(null);

  // The published version identifies the field structure
  const questionVersionId = question.questionVersionId;
  const inputIds = useMemo(
    () => (question.inputs ?? []).map((input) => input.id),
    [question.inputs],
  );

  // Reset answers when question version changes
  if (answersVersionId !== questionVersionId) {
    setAnswersVersionId(questionVersionId);
    setAnswers(createEmptyAnswers(question.inputs ?? []));
    setAssignmentCompleted(false);
    setDisclosedExplanation(question.explanation ?? null);
    setResult(null);
  }

  const submitInFlightRef = useRef(false);

  const feedbackVisibility: FeedbackVisibility = useMemo(
    () => resolveFeedbackVisibility({
      audience: 'STUDENT',
      answerFeedbackMode: question.answerFeedbackMode,
      assignmentCompleted,
    }),
    [assignmentCompleted, question.answerFeedbackMode],
  );

  const handleAnswerChange = useCallback((id: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [id]: value }));
  }, []);

  const handleReset = useCallback(() => {
    setAnswers(createEmptyAnswers(question.inputs ?? []));
    setResult(null);
  }, [question.inputs]);

  const handleSubmit = useCallback(async () => {
    if (submitInFlightRef.current) return;
    submitInFlightRef.current = true;
    try {
      const payload: Record<string, string> = {};
      for (const id of inputIds) {
        payload[id] = answers[id] ?? '';
      }

      // For simple-value types (including EXPRESSION), the API expects exactly one key "answer".
      // The backend validates this, but we ensure the key exists.
      const isSimpleValue =
        question.questionType === 'SHORT_TEXT' ||
        question.questionType === 'NUMBER' ||
        question.questionType === 'EXPRESSION';
      if (isSimpleValue && Object.keys(payload).length === 0) {
        payload['answer'] = '';
      } else if (isSimpleValue && !payload['answer']) {
        // Ensure the key is "answer" for simple value types
        const firstKey = Object.keys(payload)[0];
        if (firstKey && firstKey !== 'answer') {
          payload['answer'] = payload[firstKey];
          delete payload[firstKey];
        }
      }

      const response = await submitMutation.mutateAsync({
        questionVersionId,
        answers: payload,
      });

      setResult(response);
      setAssignmentCompleted(response.assignmentCompleted ?? false);
      setDisclosedExplanation(response.explanation ?? null);
    } catch (error: unknown) {
      notifyError(resolveSubmitErrorMessage(error));
    } finally {
      submitInFlightRef.current = false;
    }
  }, [answers, inputIds, notifyError, questionVersionId, question.questionType, submitMutation]);

  const hasAnyValue = Object.values(answers).some((value) => value !== '');

  // Render choice options for INPUT family if needed
  // Note: Legacy INPUT/FILL_GAPS questions don't have choice options
  // Choice types (SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE) are handled by Snapshot flow

  return (
    <Card variant="outlined">
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 1 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
            Вопрос
          </Typography>
          <Chip
            size="small"
            variant="outlined"
            label={question.questionType}
          />
          <Chip
            size="small"
            color="primary"
            variant="outlined"
            label={`${question.points} ${question.points === 1 ? 'балл' : 'баллов'}`}
          />
        </Box>

        {question.questionText && (
          <Typography variant="body2" sx={{ mb: 1.5, whiteSpace: 'pre-wrap' }}>
            {question.questionText}
          </Typography>
        )}

        {question.content.length > 0 && (
          <Box sx={{ opacity: 0.9 }}>
            <InlineInputQuestionRenderer
              content={question.content}
              inputs={question.inputs}
              answers={answers}
              onAnswerChange={handleAnswerChange}
              disabled={result !== null || submitMutation.isPending}
            />
          </Box>
        )}

        {result && (
          <Alert
            severity={resolveVerdictAlert(result).severity}
            sx={{ mt: 2 }}
          >
            <Typography variant="body2">
              {resolveVerdictAlert(result).text}
            </Typography>
            {result.earnedPoints != null && (
              <Typography variant="caption">
                Набрано баллов: {result.earnedPoints} из {result.maxPoints}
              </Typography>
            )}
            {disclosedExplanation && feedbackVisibility === 'FULL' && (
              <Box sx={{ mt: 1 }}>
                <Typography variant="body2" color="text.secondary">
                  {disclosedExplanation}
                </Typography>
              </Box>
            )}
          </Alert>
        )}

        {!result && (
          <Box sx={{ mt: 2, display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
            <Button
              variant="contained"
              startIcon={<SendIcon />}
              onClick={handleSubmit}
              disabled={submitMutation.isPending}
            >
              {submitMutation.isPending ? 'Отправка...' : 'Ответить'}
            </Button>
            <Button
              variant="outlined"
              startIcon={<ResetIcon />}
              onClick={handleReset}
              disabled={!hasAnyValue || submitMutation.isPending}
            >
              Сбросить ответы
            </Button>
          </Box>
        )}
      </CardContent>
    </Card>
  );
};

type VerdictAlert = {
  severity: 'success' | 'warning' | 'info';
  text: string;
};

/** Legacy EXPRESSION verdict classification: diagnostic statuses are derived from the per-field status. */
function resolveVerdictAlert(result: StudentAnswerResult): VerdictAlert {
  const answerStatus = result.inputStatuses?.['answer'];

  if (
    result.correct === null ||
    result.evaluationStatus === 'PENDING' ||
    answerStatus === 'HIDDEN'
  ) {
    return { severity: 'info', text: 'Ответ принят' };
  }

  if (answerStatus === 'INVALID_SYNTAX') {
    switch (result.publicErrorCode) {
      case 'EMPTY_ANSWER':
        return { severity: 'warning', text: 'Ответ не засчитан: поле ответа пустое.' };
      case 'INVALID_FORMAT':
        return {
          severity: 'warning',
          text: 'Ответ не засчитан: некорректная запись выражения. Проверьте скобки, дроби и знаки операций.',
        };
      case 'EXPRESSION_TOO_LONG':
        return { severity: 'warning', text: 'Ответ не засчитан: выражение слишком длинное.' };
      default:
        return {
          severity: 'warning',
          text: 'Ответ не засчитан: не удалось распознать математическое выражение.',
        };
    }
  }

  if (answerStatus === 'NON_EVALUABLE') {
    return {
      severity: 'warning',
      text: 'Ответ не засчитан: выражение невозможно вычислить (например, деление на ноль или неподдерживаемая операция).',
    };
  }

  if (result.correct === true) {
    return { severity: 'success', text: 'Ответ принят (верно)' };
  }
  if (result.correct === false) {
    return { severity: 'warning', text: 'Ответ принят (неверно)' };
  }
  return { severity: 'info', text: 'Ответ принят' };
}

/** HTTP error classification for the Legacy submit flow. ServerError extends ApiError and must be checked first. */
function resolveSubmitErrorMessage(error: unknown): string {
  if (error instanceof ServerError) {
    return 'Ошибка проверки задания на сервере. Попробуйте позже или сообщите преподавателю.';
  }
  if (
    error instanceof ApiError &&
    (error.code === 'MISSING_STUDENT_ANSWER' || error.code === 'VALIDATION_ERROR')
  ) {
    return 'Не удалось передать ответ. Проверьте поле ввода и попробуйте отправить ещё раз.';
  }
  if (error instanceof ApiError) {
    return 'Не удалось обработать запрос. Попробуйте ещё раз. Если ошибка повторится, сообщите преподавателю.';
  }
  return 'Не удалось отправить ответ. Проверьте соединение и попробуйте ещё раз.';
}

/** Create empty answers object for the current question's inputs. */
function createEmptyAnswers(inputs: StudentInputDefinition[]): Record<string, string> {
  const values: Record<string, string> = {};
  for (const input of inputs) {
    values[input.id] = '';
  }
  // For simple-value types (including EXPRESSION), ensure "answer" key exists
  if (values['answer'] === undefined && inputs.length === 0) {
    values['answer'] = '';
  }
  return values;
}
