import { useState } from 'react';
import { Box, TextField, Typography } from '@mui/material';
import { tokens } from '@/shared/design-system/tokens';

/**
 * Поле «Количество баллов» в верхней панели редактора вопроса.
 *
 * Поле хранит ТЕКСТ, а не число: промежуточные состояния редактирования
 * (пустое поле, «0») должны оставаться в поле и не откатываться
 * к предыдущему значению. Разобранное число отдаётся наружу только тогда,
 * когда оно допустимо по доменному контракту.
 */

/** Подпись поля — объясняет, что означает число. */
export const POINTS_FIELD_LABEL = 'Количество баллов, которое можно получить';

/** Сообщение о недопустимом значении (и способ исправления). */
export const POINTS_FIELD_ERROR = 'Укажите количество баллов — целое число больше нуля';

const POINTS_LABEL_ID = 'question-points-label';
const POINTS_ERROR_ID = 'question-points-error';

/**
 * Разбирает текст поля баллов.
 *
 * Источник истины — доменный контракт: `QuestionVersionEntity#validateFields`
 * требует `points > 0`, а тип баллов — `int`. Поэтому допустимо только целое
 * число больше нуля; пустая строка, «0», дробь и нечисловой текст — нет.
 *
 * @returns целое число > 0 либо `null`, если значение пустое/недопустимое.
 */
export function parsePointsInput(raw: string | null | undefined): number | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isSafeInteger(value) && value >= 1 ? value : null;
}

export interface PointsFieldProps {
  /** Текст поля. Владелец — композер, поэтому незавершённый ввод не теряется. */
  value: string;
  /** Вызывается на каждый ввод символа — в том числе на очистку поля. */
  onChange: (raw: string) => void;
  disabled?: boolean;
}

export const PointsField = ({ value, onChange, disabled }: PointsFieldProps) => {
  // Ошибку показываем только после ухода фокуса: пока автор просто стирает
  // цифры, поле не должно ругаться.
  const [touched, setTouched] = useState(false);
  const invalid = parsePointsInput(value) === null;
  const showError = touched && invalid;

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
      <Typography
        id={POINTS_LABEL_ID}
        variant="caption"
        sx={{
          color: tokens.dark.textMuted,
          fontSize: '0.7rem',
          lineHeight: 1.15,
          maxWidth: 160,
          whiteSpace: 'normal',
        }}
      >
        {POINTS_FIELD_LABEL}
      </Typography>
      <TextField
        type="text"
        inputMode="numeric"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => setTouched(true)}
        variant="standard"
        size="small"
        error={showError}
        inputProps={{
          min: 1,
          pattern: "[0-9]*",
          'aria-labelledby': POINTS_LABEL_ID,
          ...(showError ? { 'aria-describedby': POINTS_ERROR_ID } : {}),
          style: { textAlign: 'center', fontSize: '0.8rem' },
        }}
        sx={{
          width: 60,
          flexShrink: 0,
          '& .MuiInputBase-root': { bgcolor: tokens.dark.bgPrimary, borderRadius: '8px', px: 0.5 },
          '& .MuiInputBase-input': { color: tokens.dark.textPrimary, fontSize: '0.8rem', py: '4px !important' },
        }}
        disabled={disabled}
      />
      {showError && (
        <Typography
          id={POINTS_ERROR_ID}
          variant="caption"
          sx={{ color: '#FCA5A5', fontSize: '0.7rem', lineHeight: 1.15, maxWidth: 220 }}
        >
          {POINTS_FIELD_ERROR}
        </Typography>
      )}
    </Box>
  );
};

export default PointsField;
