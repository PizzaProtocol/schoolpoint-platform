import React, { useCallback } from 'react';
import { TextField } from '@mui/material';
import type { InputType } from '../../content-studio/questions/types/Question';

interface InlineInputProps {
  id: string;
  inputType: InputType;
  value: string;
  onChange: (id: string, value: string) => void;
  disabled?: boolean;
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
}) => {
  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      onChange(id, e.target.value);
    },
    [id, onChange],
  );

  return (
    <TextField
      type={getHtmlInputType(inputType)}
      inputMode={getInputMode(inputType)}
      value={value}
      onChange={handleChange}
      disabled={disabled}
      size="small"
      variant="outlined"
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
        verticalAlign: 'middle',
        mx: 0.5,
        '& .MuiInputBase-input': {
          py: 0.5,
          px: 1,
          fontSize: '0.95rem',
          textAlign: 'center',
        },
      }}
    />
  );
};
