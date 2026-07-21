import React from 'react';
import {
  FormControl,
  FormControlLabel,
  Radio,
  RadioGroup,
  Typography,
  Box,
  Paper,
} from '@mui/material';
import type { OnboardingQuestion } from '../types';

interface SingleChoiceQuestionProps {
  question: OnboardingQuestion;
  value: string;
  onChange: (value: string) => void;
}

export const SingleChoiceQuestion: React.FC<SingleChoiceQuestionProps> = ({
  question,
  value,
  onChange,
}) => {
  return (
    <Paper variant="outlined" sx={{ p: 3 }}>
      <Typography variant="h6" gutterBottom sx={{ fontWeight: 600 }}>
        {question.questionText}
      </Typography>
      <FormControl component="fieldset" sx={{ mt: 1 }}>
        <RadioGroup value={value} onChange={(e) => onChange(e.target.value)}>
          {question.options.map((option) => (
            <FormControlLabel
              key={option.value}
              value={option.value}
              control={<Radio />}
              label={
                <Box sx={{ py: 0.5 }}>
                  <Typography>{option.label}</Typography>
                </Box>
              }
              sx={{
                mb: 0.5,
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 1,
                px: 2,
                mx: 0,
                '&:hover': { backgroundColor: 'action.hover' },
              }}
            />
          ))}
        </RadioGroup>
      </FormControl>
    </Paper>
  );
};
