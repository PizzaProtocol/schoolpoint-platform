import React, { useCallback } from 'react';
import { TextField } from '@mui/material';
import type { InputType } from '../../content-studio/questions/types/Question';

interface InlineInputProps {
  id: string;
  inputType: InputType;
  value: string;
  onChange: (id: string, value: string) => void;
  disabled?: boolean;
  /**
   * `outlined` is the original student-page look. `inline` renders a compact
   * underline field that can sit inside a sentence on the lesson canvas.
   */
  appearance?: 'outlined' | 'inline';
  /** Extra classes (e.g. React Flow's `nodrag nopan`). */
  className?: string;
}

function getInputMode(inputType: InputType): 'text' | 'decimal' | 'numeric' {
  switch (inputType) {
    case 'NUMBER':
      return 'numeric';
    case 'DECIMAL':
      return 'decimal';
    default:
      return 'text';
  }
}

function getHtmlInputType(inputType: InputType): 'text' | 'number' {
  if (inputType === 'NUMBER') return 'number';
  return 'text';
}

export const InlineInput: React.FC<InlineInputProps> = ({
  id,
  inputType,
  value,
  onChange,
  disabled = false,
  appearance = 'outlined',
  className,
}) => {
  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      onChange(id, e.target.value);
    },
    [id, onChange],
  );

  return (
    <TextField
      className={className}
      type={getHtmlInputType(inputType)}
      inputMode={getInputMode(inputType)}
      value={value}
      onChange={handleChange}
      disabled={disabled}
      size="small"
      variant={appearance === 'inline' ? 'standard' : 'outlined'}
      autoComplete="off"
      data-testid={`input-${id}`}
      inputProps={{
        'data-input-id': id,
        'data-input-type': inputType,
      }}
      sx={{
        width: `${Math.max(value.length, 4) + 2}ch`,
        minWidth: '6ch',
        maxWidth: '20ch',
        verticalAlign: appearance === 'inline' ? 'baseline' : 'middle',
        mx: appearance === 'inline' ? 0.25 : 0.5,
        ...(appearance === 'inline'
          ? {
              '& .MuiInputBase-root': {
                color: 'inherit',
                fontSize: 'inherit',
                lineHeight: 'inherit',
                verticalAlign: 'baseline',
              },
              '& .MuiInputBase-input': {
                color: 'inherit',
                py: 0,
                px: 0.5,
                fontSize: 'inherit',
                lineHeight: 'inherit',
                textAlign: 'center',
              },
              '& .MuiInput-underline:before': {
                borderBottom: '1.5px solid rgba(243,244,246,0.45)',
              },
              '& .MuiInput-underline:hover:not(.Mui-disabled):before': {
                borderBottom: '1.5px solid rgba(243,244,246,0.75)',
              },
              '& .MuiInput-underline:after': {
                borderBottom: '1.5px solid #90CAF9',
              },
            }
          : {
              '& .MuiInputBase-input': {
                py: 0.5,
                px: 1,
                fontSize: '0.95rem',
                textAlign: 'center',
              },
            }),
      }}
    />
  );
};
