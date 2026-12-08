import React from 'react';
import {
  Box,
  Typography,
  Alert,
  Paper,
  Button,
} from '@mui/material';
import {
  CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon,
  Warning as WarningIcon,
} from '@mui/icons-material';
import type { SnapshotAttemptResult } from '../types/SnapshotAttempt';
import { RecommendationBlock } from './RecommendationBlock';

interface StudentSnapshotQuestionResultProps {
  result: SnapshotAttemptResult;
  /** Whether the question type is EXPRESSION (for special handling) */
  isExpression?: boolean;
  /** Callback when user wants to retry (for incorrect answers) */
  onRetry?: () => void;
  /** Whether a retry/submission is in progress */
  retrying?: boolean;
}

export const StudentSnapshotQuestionResult: React.FC<StudentSnapshotQuestionResultProps> = ({
  result,
  isExpression = false,
  onRetry,
  retrying = false,
}) => {
  const { correct, earnedPoints, maxPoints, xpAwarded, xpGainResult, answeredAt, recommendations } = result;

  const canRetryIncorrect = !correct && onRetry;

  return (
    <Paper
      variant="outlined"
      sx={{
        mt: 2,
        p: 2,
        borderColor: correct ? 'success.main' : canRetryIncorrect ? 'warning.main' : 'error.main',
        bgcolor: correct ? 'success.50' : canRetryIncorrect ? 'warning.50' : 'error.50',
      }}
    >
      {/* Main status */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
        {correct ? (
          <CheckCircleIcon color="success" fontSize="large" />
        ) : canRetryIncorrect ? (
          <WarningIcon color="warning" fontSize="large" />
        ) : (
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            Ошибка при проверке ответа
          </Typography>
        )}
        {correct ? (
          <Typography variant="body1" sx={{ fontWeight: 600 }}>
            Ответ принят — верно
          </Typography>
        ) : canRetryIncorrect ? (
          <Typography variant="body1" sx={{ fontWeight: 600 }}>
            Ответ неверен — можно повторить
          </Typography>
        ) : null}
      </Box>

      {/* Points — only show when evaluated */}
      {earnedPoints !== null && earnedPoints !== undefined && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          Набрано баллов: {earnedPoints} из {maxPoints}
        </Typography>
      )}

      {/* XP info */}
      {xpAwarded && xpGainResult && (
        <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>
          XP начислено: {xpGainResult.xpEarned} (уровень {xpGainResult.currentLevel}, итого XP: {xpGainResult.totalXp})
          {xpGainResult.levelUp && ' — ПОВЫШЕНИЕ УРОВНЯ!'}
        </Typography>
      )}

      {!xpAwarded && earnedPoints !== null && earnedPoints !== undefined && (
        <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>
          XP не начислено (повторная попытка или нулевые баллы).
        </Typography>
      )}

      {/* Answer timestamp */}
      <Typography variant="caption" color="text.secondary" sx={{ mb: 1.5, display: 'block' }}>
        Ответ отправлен: {new Date(answeredAt).toLocaleString('ru-RU')}
      </Typography>

      {/* Recommendations block — visually separated from verdict */}
      <RecommendationBlock recommendations={recommendations} />

      {/* Retry button for incorrect answers */}
      {canRetryIncorrect && (
        <Button
          size="small"
          variant="outlined"
          startIcon={retrying ? <Typography>⟳</Typography> : undefined}
          onClick={onRetry}
          disabled={retrying}
          sx={{ mt: 1 }}
        >
          {retrying ? 'Повторная проверка…' : 'Попробовать снова'}
        </Button>
      )}

      {/* Expression-specific hint */}
      {isExpression && !correct && (
        <Alert severity="info" sx={{ mt: 1.5 }} variant="standard">

          <Typography variant="caption">
            <strong>Подсказка:</strong> для математических выражений используйте числа, арифметические операции
            <code> + - * / </code>, скобки и дроби (например: <code>2*(3+4)</code>, <code>1/2+1/3</code>, <code>-7</code>).
          </Typography>
        </Alert>
      )}
    </Paper>
  );
};
