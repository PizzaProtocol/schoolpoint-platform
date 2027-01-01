import React, { useCallback } from 'react';
import { Box, Typography } from '@mui/material';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import type {
  StudentContentElement,
  StudentInputDefinition,
} from '../types/StudentQuestion';
import { InlineInput } from './InlineInput';
import { QuestionYouTubeReadOnly } from '@/shared/youtube/QuestionYouTubeReadOnly';

interface InlineInputQuestionRendererProps {
  content: StudentContentElement[];
  inputs: StudentInputDefinition[];
  answers: Record<string, string>;
  onAnswerChange: (id: string, value: string) => void;
  disabled?: boolean;
  inputAppearance?: 'outlined' | 'inline';
  inputClassName?: string;
  /** Optional typography overrides for embedding the renderer in a card. */
  textSx?: {
    fontSize?: string;
    lineHeight?: number | string;
    color?: string;
  };
}

export const InlineInputQuestionRenderer: React.FC<InlineInputQuestionRendererProps> = ({
  content,
  inputs,
  answers,
  onAnswerChange,
  disabled = false,
  inputAppearance = 'outlined',
  inputClassName,
  textSx,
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
        ...textSx,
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

        if (element.type === 'MATH' && element.value) {
          return (
            <span
              key={`math-${index}`}
              dangerouslySetInnerHTML={{
                __html: katex.renderToString(element.value, {
                  throwOnError: false,
                  displayMode: false,
                }),
              }}
            />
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
              appearance={inputAppearance}
              className={inputClassName}
            />
          );
        }

        if (element.type === 'YOUTUBE' && element.data) {
          return (
            <Box
              key={`youtube-${index}`}
              data-testid="question-youtube-content"
              sx={{ my: 1.5, lineHeight: 1.5 }}
            >
              <QuestionYouTubeReadOnly data={element.data} />
            </Box>
          );
        }

        return null;
      })}
    </Box>
  );
};
