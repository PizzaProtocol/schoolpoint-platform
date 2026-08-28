import type { ReactNode } from 'react';
import { Box, Typography, InputBase } from '@mui/material';
import type { TaskInputDefinition } from '../model/types';
import type { TaskNode } from '../model/types';

interface TaskAnswerInputProps {
  inputNode?: TaskNode | null;
  inputDef?: TaskInputDefinition | null;
  isSelected?: boolean;
  readOnly?: boolean;
  value?: string;
  onChange?: (val: string) => void;
}

export function TaskAnswerInput({
  inputNode,
  inputDef,
  isSelected = false,
  readOnly = false,
  value,
  onChange,
}: TaskAnswerInputProps): ReactNode {
  const inputType = inputDef?.inputType ?? 'TEXT';
  const charWidth = inputDef?.charWidth ?? 8;
  const widthPx = Math.max(100, Math.min(280, charWidth * 14));

  const inputMode =
    inputType === 'NUMBER'
      ? 'numeric'
      : inputType === 'DECIMAL'
        ? 'decimal'
        : 'text';

  const isNumeric = inputType === 'NUMBER' || inputType === 'DECIMAL';

  return (
    <Box
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 1.5,
        mt: 2.5,
        width: '100%',
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <Typography
        variant="body2"
        sx={{
          fontWeight: 500,
          color: 'text.secondary',
          fontSize: '0.875rem',
          userSelect: 'none',
        }}
      >
        Ответ:
      </Typography>

      <InputBase
        value={value ?? ''}
        onChange={(e) => onChange?.(e.target.value)}
        disabled={readOnly}
        inputMode={inputMode}
        type="text"
        placeholder=""
        autoComplete="off"
        sx={{
          height: 38,
          width: `${widthPx}px`,
          px: 1.5,
          fontSize: '0.9375rem',
          fontWeight: 500,
          fontFamily: 'inherit',
          borderRadius: '8px',
          border: '1px solid',
          borderColor: isSelected ? '#4ade80' : 'rgba(255, 255, 255, 0.15)',
          bgcolor: 'rgba(255, 255, 255, 0.03)',
          boxShadow: isSelected ? '0 0 0 2px rgba(74, 222, 128, 0.2)' : 'none',
          transition: 'all 150ms ease',
          '& input': {
            p: 0,
            height: '100%',
            textAlign: isNumeric ? 'center' : 'left',
          },
          '&:hover': {
            borderColor: isSelected ? '#4ade80' : 'rgba(255, 255, 255, 0.3)',
          },
          '&.Mui-focused': {
            borderColor: '#4ade80',
            boxShadow: '0 0 0 2px rgba(74, 222, 128, 0.25)',
          },
        }}
      />
    </Box>
  );
}
