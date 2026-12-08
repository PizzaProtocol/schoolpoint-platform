import React from 'react';
import { Box, Typography, Paper } from '@mui/material';
import {
  CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon,
  HelpOutline as HelpOutlineIcon,
} from '@mui/icons-material';
import type { StudentAnswerResult, InputEvaluationStatus } from '../types/StudentQuestion';
import type { FeedbackVisibility } from '@/features/question-player/lib/answerFeedback';
import { RecommendationBlock } from './RecommendationBlock';

interface StudentQuestionResultProps {
  result: StudentAnswerResult;
  /**
   * Human-readable labels keyed by placeholder id. When provided, per-input
   * results never expose the raw id (which can be a UUID).
   */
  inputLabels?: Record<string, string>;
  /** Two-level feedback visibility policy (verdict always, reference/explanation conditional). */
  feedbackVisibility?: FeedbackVisibility;
  /** Authored explanation from the question version (passed separately from answer result). */
  explanation?: string | null;
}

function getStatusColor(status: InputEvaluationStatus | undefined): 'success' | 'error' | 'warning' | 'default' {
  switch (status) {
    case 'CORRECT': return 'success';
    case 'INCORRECT': return 'error';
    case 'HIDDEN': return 'warning';
    case 'NOT_EVALUATED': return 'default';
    default: return 'default';
  }
}

function getStatusText(status: InputEvaluationStatus | undefined): string {
  switch (status) {
    case 'CORRECT': return 'верно';
    case 'INCORRECT': return 'неверно';
    case 'HIDDEN': return '';
    case 'NOT_EVALUATED': return 'не оценивалось';
    default: return '';
  }
}

export const StudentQuestionResult: React.FC<StudentQuestionResultProps> = ({
  result,
  inputLabels,
  feedbackVisibility = { showVerdict: true, showReferenceAnswer: false, showExplanation: false },
  explanation,
}) => {
  const { correct, evaluationStatus, inputStatuses, earnedPoints, maxPoints, recommendations } = result;

  // Determine display state based on correct and evaluationStatus
  const isRevealed = correct !== null && evaluationStatus === 'EVALUATED';
  const isPending = evaluationStatus === 'PENDING';
  const isNotEvaluated = evaluationStatus === 'NOT_EVALUATED';

  // Two-level feedback: verdict (level 1) always shown when revealed.
  // The author's feedback (level 2) only if feedbackVisibility allows — it is
  // disclosed by the server after the confirmed completion of the whole work.
  const showLevelTwo = isRevealed && feedbackVisibility?.showExplanation;

  return (
    <Paper
      variant="outlined"
      sx={{
        mt: 2,
        p: 2,
        borderColor: isRevealed
          ? (correct ? 'success.main' : 'error.main')
          : 'grey.400',
        bgcolor: isRevealed
          ? (correct ? 'success.50' : 'error.50')
          : 'grey.50',
      }}
    >
      {/* Main status — Level 1: verdict */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
        {isRevealed ? (
          correct ? (
            <CheckCircleIcon color="success" />
          ) : (
            <CancelIcon color="error" />
          )
        ) : (
          <HelpOutlineIcon color="action" />
        )}
        <Typography variant="body1" sx={{ fontWeight: 600 }}>
          {isRevealed
            ? (correct ? 'Ответ верный' : 'Ответ неверный')
            : isPending
            ? 'Ответ отправлен'
            : isNotEvaluated
            ? 'Ответ записан'
            : 'Ответ отправлен'}
        </Typography>
      </Box>

      {/* Points — only show when revealed (Level 1) */}
      {isRevealed && earnedPoints !== null && (
        <Typography variant="body2" color="text.secondary">
          Баллы: {earnedPoints} из {maxPoints}
        </Typography>
      )}

      {/* Per-input statuses — only show when revealed (Level 1) */}
      {isRevealed && inputStatuses && Object.keys(inputStatuses).length > 0 && (
        <Box sx={{ mt: 1 }}>
          {Object.entries(inputStatuses).map(([inputId, status], index) => (
            <Typography
              key={inputId}
              variant="body2"
              color={`${getStatusColor(status)}.main`}
            >
              {inputLabels?.[inputId] ?? `Поле ${index + 1}`}: {getStatusText(status)}
            </Typography>
          ))}
        </Box>
      )}

      {/* Recommendations block — visually separated from verdict, shown when revealed */}
      {isRevealed && (
        <RecommendationBlock recommendations={recommendations} />
      )}

      {/* Level 2: Explanation — only if feedbackVisibility allows */}
      {showLevelTwo && explanation && (
        <Box sx={{ mt: 1, pt: 1, borderTop: '1px solid', borderColor: 'divider' }}>
          <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600, mb: 0.5 }}>
            Объяснение
          </Typography>
          <Typography variant="body2" color="text.primary">
            {explanation}
          </Typography>
        </Box>
      )}
    </Paper>
  );
};
