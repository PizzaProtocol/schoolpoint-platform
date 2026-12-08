import React, { useCallback, useMemo, useRef, useState } from 'react';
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
  RestartAlt as ResetIcon,
} from '@mui/icons-material';
import { useNotifier } from '../../../app/providers/NotifierProvider';
import { useStudentQuestion } from '../hooks/useStudentQuestion';
import { useSubmitAnswer } from '../hooks/useSubmitAnswer';
import { InlineInputQuestionRenderer } from '../components/InlineInputQuestionRenderer';
import { StudentQuestionResult } from '../components/StudentQuestionResult';
import { resolveFeedbackVisibility } from '@/features/question-player/lib/answerFeedback';
import type {
  StudentAnswerResult,
  StudentInputDefinition,
} from '../types/StudentQuestion';
import type { FeedbackVisibility } from '@/features/question-player/lib/answerFeedback';

/**
 * One empty answer per field of the published question version.
 *
 * The API contract requires the submitted map to contain EXACTLY the ids of
 * the question fields: `InputQuestionAnswerService.evaluateAnswers` compares
 * the submitted key set with the field id set and rejects a missing or an
 * extra id with HTTP 400. An untouched field is therefore an empty string,
 * never a missing key.
 */
function createEmptyAnswers(inputs: StudentInputDefinition[]): Record<string, string> {
  const values: Record<string, string> = {};
  for (const input of inputs) {
    values[input.id] = '';
  }
  return values;
}

export const StudentQuestionPage: React.FC = () => {
  const { questionId } = useParams<{ questionId: string }>();
  const navigate = useNavigate();
  const { notifyError } = useNotifier();

  const { data: question, isLoading, error } = useStudentQuestion(questionId);
  const submitMutation = useSubmitAnswer();

  // Answers live in the page state only — the lesson document, the editor
  // store and the authored question are never touched by the student flow.
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [answersVersionId, setAnswersVersionId] = useState<string | null>(null);

  // The server verdict of the submitted attempt. It stays null while the
  // attempt is pending and after a failed one — a failed attempt never
  // produces a result.
  const [result, setResult] = useState<StudentAnswerResult | null>(null);

  // Server-confirmed state of the whole assigned work. The question response
  // carries it, and every answer result refreshes it — the answer that finishes
  // the work brings the confirmed state, so the second feedback level opens
  // without an extra request. The client never infers completion on its own.
  const [assignmentCompleted, setAssignmentCompleted] = useState(false);

  // The author's explanation as disclosed by the server (null while the second
  // feedback level is closed).
  const [disclosedExplanation, setDisclosedExplanation] = useState<string | null>(null);

  // Ids of the fields of the version that is currently on screen. They are
  // the authoritative list for the submitted payload.
  const inputIds = useMemo(
    () => (question?.inputs ?? []).map((input) => input.id),
    [question?.inputs],
  );

  // The published version identifies the field structure. When the question
  // or its version changes, the answers of the previous question are dropped:
  // they belong to an incompatible structure. A plain re-render keeps the
  // same version, so the typed answers are never overwritten.
  const questionVersionId = question?.questionVersionId ?? null;
  if (answersVersionId !== questionVersionId) {
    setAnswersVersionId(questionVersionId);
    setAnswers(createEmptyAnswers(question?.inputs ?? []));
    // The completion state and the disclosed explanation belong to the work of
    // the question that is on screen — a different question means a different
    // assignment.
    setAssignmentCompleted(question?.assignmentCompleted ?? false);
    setDisclosedExplanation(question?.explanation ?? null);
    // The verdict of the previous question describes a different assignment:
    // it is never shown under the question that is now on screen.
    setResult(null);
  }

  // Guards a repeated click: the pending flag of the mutation only changes
  // after the request has been started, so a fast double click would send
  // two requests.
  const submitInFlightRef = useRef(false);

  // Feedback visibility policy (two levels): verdict is always shown immediately,
  // the author's feedback (explanation) only after the confirmed completion of the
  // whole assigned work. The completion state comes from the server — the client
  // never treats a single answered question as a completion.
  const feedbackVisibility: FeedbackVisibility = useMemo(
    () => resolveFeedbackVisibility({
      audience: 'STUDENT',
      answerFeedbackMode: question?.answerFeedbackMode ?? 'IMMEDIATE',
      assignmentCompleted,
    }),
    [assignmentCompleted, question?.answerFeedbackMode],
  );

  const handleAnswerChange = useCallback((id: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [id]: value }));
  }, []);

  const handleReset = useCallback(() => {
    setAnswers(createEmptyAnswers(question?.inputs ?? []));
    setResult(null);
  }, [question?.inputs]);

  const handleSubmit = useCallback(async () => {
    if (!question || submitInFlightRef.current) return;
    submitInFlightRef.current = true;
    try {
      // The payload is built from the fields of the current version, so it
      // always contains exactly the expected ids.
      const payload: Record<string, string> = {};
      for (const id of inputIds) {
        payload[id] = answers[id] ?? '';
      }
      const response = await submitMutation.mutateAsync({
        questionVersionId: question.questionVersionId,
        answers: payload,
      });
      setResult(response);
      // The server confirms the state of the whole assigned work after this
      // attempt — including the attempt that completes it.
      setAssignmentCompleted(response.assignmentCompleted ?? false);
      setDisclosedExplanation(response.explanation ?? null);
    } catch {
      // The attempt failed: no result is shown, the entered answers stay in
      // the form and the student can try again. The reason is reported
      // through the shared notifier — the API message may contain internal
      // details that must not be shown to the student.
      notifyError('Не удалось отправить ответ. Проверьте соединение и попробуйте ещё раз.');
    } finally {
      submitInFlightRef.current = false;
    }
  }, [answers, inputIds, notifyError, question, submitMutation]);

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

  const hasAnyValue = Object.values(answers).some((value) => value !== '');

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

        {result && (
          <StudentQuestionResult
            result={result}
            feedbackVisibility={feedbackVisibility}
            explanation={disclosedExplanation}
          />
        )}

        <Box sx={{ mt: 3, display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
          {!result && (
            <Button
              variant="contained"
              startIcon={<SendIcon />}
              onClick={handleSubmit}
              disabled={submitMutation.isPending}
            >
              {submitMutation.isPending ? 'Отправка...' : 'Ответить'}
            </Button>
          )}
          {/* The reset action stays available with a shown result: it clears the
              answers AND the result, so the fields become editable again and the
              student can answer once more (same contract as the QUESTION_REFERENCE
              card — audit Ф7). */}
          <Button
            variant="outlined"
            startIcon={<ResetIcon />}
            onClick={handleReset}
            disabled={!hasAnyValue || submitMutation.isPending}
          >
            Сбросить ответы
          </Button>
        </Box>
      </Paper>
    </Box>
  );
};
