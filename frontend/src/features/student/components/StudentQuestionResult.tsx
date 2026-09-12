import React from 'react';
import { Box, Typography, Paper } from '@mui/material';
import {
  CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon,
  HelpOutline as HelpOutlineIcon,
} from '@mui/icons-material';
import type { StudentAnswerResult, InputEvaluationStatus } from '../types/StudentQuestion';

interface StudentQuestionResultProps {
  result: StudentAnswerResult;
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
    case 'HIDDEN': return '';  // Don't show result for hidden
    case 'NOT_EVALUATED': return 'не оценивалось';
    default: return '';
  }
}

export const StudentQuestionResult: React.FC<StudentQuestionResultProps> = ({ result }) => {
  const { correct, evaluationStatus, inputStatuses, earnedPoints, maxPoints } = result;

  // Determine display state based on correct and evaluationStatus
  const isRevealed = correct !== null && evaluationStatus === 'EVALUATED';
  const isPending = evaluationStatus === 'PENDING';
  const isNotEvaluated = evaluationStatus === 'NOT_EVALUATED';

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
      {/* Main status */}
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

      {/* Points — only show when revealed */}
      {isRevealed && earnedPoints !== null && (
        <Typography variant="body2" color="text.secondary">
          Баллы: {earnedPoints} из {maxPoints}
        </Typography>
      )}

      {/* Per-input statuses — only show when revealed and has status info */}
      {isRevealed && inputStatuses && Object.keys(inputStatuses).length > 0 && (
        <Box sx={{ mt: 1 }}>
          {Object.entries(inputStatuses).map(([inputId, status]) => (
            <Typography
              key={inputId}
              variant="body2"
              color={`${getStatusColor(status)}.main`}
            >
              Поле #{inputId.split('-').pop()}: {getStatusText(status)}
            </Typography>
          ))}
        </Box>
      )}
    </Paper>
  );
};
