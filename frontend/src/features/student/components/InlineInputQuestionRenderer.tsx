import React, { useCallback } from 'react';
import { Box, Typography } from '@mui/material';
import type {
  StudentContentElement,
  StudentInputDefinition,
} from '../types/StudentQuestion';
import { InlineInput } from './InlineInput';

interface InlineInputQuestionRendererProps {
  content: StudentContentElement[];
  inputs: StudentInputDefinition[];
  answers: Record<string, string>;
  onAnswerChange: (id: string, value: string) => void;
  disabled?: boolean;
}

export const InlineInputQuestionRenderer: React.FC<InlineInputQuestionRendererProps> = ({
  content,
  inputs,
  answers,
  onAnswerChange,
  disabled = false,
}) => {
  const inputDefs = React.useMemo(
    () => new Map(inputs.map((inp) => [inp.id, inp])),
    [inputs],
  );

  const handleChange = useCallback(
    (id: string, value: string) => {
      onAnswerChange(id, value);
    },
    [onAnswerChange],
  );

  return (
    <Box
      sx={{
        lineHeight: 2.5,
        fontSize: '1.05rem',
      }}
    >
      {content.map((element, index) => {
        if (element.type === 'TEXT') {
          return (
            <Typography
              key={`text-${index}`}
              component="span"
              sx={{ fontSize: 'inherit' }}
            >
              {element.value ?? ''}
            </Typography>
          );
        }

        if (element.type === 'INPUT' && element.id) {
          const def = inputDefs.get(element.id);
          return (
            <InlineInput
              key={element.id}
              id={element.id}
              inputType={def?.inputType ?? 'TEXT'}
              value={answers[element.id] ?? ''}
              onChange={handleChange}
              disabled={disabled}
            />
          );
        }

        return null;
      })}
    </Box>
  );
};
