import React from 'react';
import { Box, Tooltip } from '@mui/material';
import {
  RadioButtonChecked as SingleIcon,
  CheckBox as MultipleIcon,
  CompareArrows as TrueFalseIcon,
  ShortText as ShortTextIcon,
  Numbers as NumberIcon,
  LinearScale as MatchingIcon,
  FormatListNumbered as OrderingIcon,
  PlaylistAddCheck as FillGapsIcon,
  Article as EssayIcon,
} from '@mui/icons-material';
import { QuestionType } from '../../core/enums';
import type { QuestionType as QuestionTypeT } from '../../core/enums';

const CONFIG: Record<QuestionTypeT, { icon: React.ReactNode; label: string; color: string }> = {
  [QuestionType.SINGLE_CHOICE]:  { icon: <SingleIcon fontSize="inherit" />,  label: 'Single Choice', color: '#1976d2' },
  [QuestionType.MULTIPLE_CHOICE]:{ icon: <MultipleIcon fontSize="inherit" />, label: 'Multiple Choice', color: '#388e3c' },
  [QuestionType.TRUE_FALSE]:    { icon: <TrueFalseIcon fontSize="inherit" />, label: 'True/False',     color: '#f57c00' },
  [QuestionType.SHORT_TEXT]:    { icon: <ShortTextIcon fontSize="inherit" />, label: 'Short Text',     color: '#7b1fa2' },
  [QuestionType.NUMBER]:        { icon: <NumberIcon fontSize="inherit" />,    label: 'Number',         color: '#00796b' },
  [QuestionType.MATCHING]:      { icon: <MatchingIcon fontSize="inherit" />,  label: 'Matching',       color: '#c2185b' },
  [QuestionType.ORDERING]:      { icon: <OrderingIcon fontSize="inherit" />,  label: 'Ordering',       color: '#5d4037' },
  [QuestionType.FILL_GAPS]:     { icon: <FillGapsIcon fontSize="inherit" />,  label: 'Fill Gaps',      color: '#455a64' },
  [QuestionType.ESSAY]:         { icon: <EssayIcon fontSize="inherit" />,     label: 'Essay',          color: '#37474f' },
};

interface TypeIconProps {
  type: QuestionTypeT;
  size?: number;
}

export const TypeIcon: React.FC<TypeIconProps> = ({ type, size = 20 }) => {
  const cfg = CONFIG[type];
  if (!cfg) return null;

  return (
    <Tooltip title={cfg.label} arrow>
      <Box
        sx={{
          width: size,
          height: size,
          fontSize: size * 0.7,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: cfg.color,
        }}
      >
        {cfg.icon}
      </Box>
    </Tooltip>
  );
};
