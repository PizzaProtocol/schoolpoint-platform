import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import {
  CheckCircleOutline as CheckIcon,
  ErrorOutline as ErrorIcon,
  InfoOutlined as InfoIcon,
} from '@mui/icons-material';
import type { LocalInputStatus } from '@/features/question-player/lib/answerCheck';
import { parseExplanation } from '../../../task-editor/components/parseExplanation';

export interface LocalCheckDetail {
  id: string;
  /** Human-readable field name («Поле 1»); raw ids are never displayed. */
  label: string;
  status: LocalInputStatus;
}

export interface LocalCheckFeedbackProps {
  /** `null` — проверка ещё не выполнялась. */
  status: 'CORRECT' | 'INCORRECT' | null;
  /** Per-field statuses; shown only for a failed multi-field check. */
  details?: LocalCheckDetail[];
  /** Authored explanation; rendered only after a check. */
  explanation?: string | null;
  /** Replaces the check UI when the task cannot be checked locally. */
  unavailableMessage?: string | null;
  /** State hint shown before the check (e.g. «Заполните все поля…»). */
  hint?: string | null;
}

const SUCCESS_COLOR = '#10B981';
const ERROR_COLOR = '#EF4444';
const MUTED_COLOR = '#9CA3AF';

function detailText(status: LocalInputStatus): string {
  switch (status) {
    case 'CORRECT':
      return 'верно';
    case 'INCORRECT':
      return 'неверно';
    default:
      return 'не оценивалось';
  }
}

function detailColor(status: LocalInputStatus): string {
  if (status === 'CORRECT') return SUCCESS_COLOR;
  if (status === 'INCORRECT') return ERROR_COLOR;
  return MUTED_COLOR;
}

function ExplanationBody({ explanation }: { explanation: string }): ReactNode {
  const segments = parseExplanation(explanation);

  if (segments.length === 0) {
    return <>{explanation}</>;
  }

  return (
    <>
      {segments.map((segment, index) => (
        segment.type === 'text' ? (
          <span key={index}>{segment.content}</span>
        ) : (
          <span key={index} dangerouslySetInnerHTML={{ __html: segment.html }} />
        )
      ))}
    </>
  );
}

/**
 * Результат локальной проверки ответа в `QUESTION_REFERENCE`.
 *
 * Показывает только «верно/неверно», статусы полей и авторское объяснение.
 * Правильный ответ здесь не раскрывается: эталон остаётся в данных версии и
 * используется только для сравнения.
 */
export function LocalCheckFeedback({
  status,
  details,
  explanation,
  unavailableMessage,
  hint,
}: LocalCheckFeedbackProps): ReactNode {
  const trimmedExplanation = explanation?.trim() ?? '';
  const showDetails = status === 'INCORRECT' && (details?.length ?? 0) > 1;

  if (unavailableMessage) {
    return (
      <Box sx={{ mt: 1.5, display: 'flex', alignItems: 'flex-start', gap: 0.75 }}>
        <InfoIcon sx={{ fontSize: 16, color: MUTED_COLOR, mt: '1px' }} />
        <Typography sx={{ fontSize: '13px', lineHeight: '18px', color: MUTED_COLOR }}>
          {unavailableMessage}
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ mt: 1.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
      {status == null && hint && (
        <Typography sx={{ fontSize: '12px', lineHeight: '16px', color: MUTED_COLOR }}>
          {hint}
        </Typography>
      )}

      {status != null && (
        <Box
          role="status"
          aria-live="polite"
          sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}
        >
          {status === 'CORRECT' ? (
            <CheckIcon sx={{ fontSize: 18, color: SUCCESS_COLOR }} />
          ) : (
            <ErrorIcon sx={{ fontSize: 18, color: ERROR_COLOR }} />
          )}
          <Typography
            sx={{
              fontSize: '14px',
              lineHeight: '20px',
              fontWeight: 600,
              color: status === 'CORRECT' ? SUCCESS_COLOR : ERROR_COLOR,
            }}
          >
            {status === 'CORRECT' ? 'Верно!' : 'Пока неверно. Попробуйте ещё раз'}
          </Typography>
        </Box>
      )}

      {showDetails && details && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.25 }}>
          {details.map((detail) => (
            <Typography
              key={detail.id}
              sx={{ fontSize: '13px', lineHeight: '18px', color: detailColor(detail.status) }}
            >
              {detail.label}: {detailText(detail.status)}
            </Typography>
          ))}
        </Box>
      )}

      {status != null && trimmedExplanation.length > 0 && (
        <Box sx={{ mt: 0.5 }}>
          <Typography
            sx={{
              fontSize: '13px',
              lineHeight: '18px',
              fontWeight: 600,
              color: MUTED_COLOR,
              mb: 0.5,
            }}
          >
            Объяснение
          </Typography>
          <Typography
            component="div"
            sx={{
              fontSize: '14px',
              lineHeight: '22px',
              color: '#D1D5DB',
              wordBreak: 'break-word',
              '& .katex': { fontSize: '1em' },
              '& .katex-display': { my: 0.5 },
            }}
          >
            <ExplanationBody explanation={trimmedExplanation} />
          </Typography>
        </Box>
      )}
    </Box>
  );
}

export default LocalCheckFeedback;
