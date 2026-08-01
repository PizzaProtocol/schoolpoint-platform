import React from 'react';
import { Box, Typography, Divider } from '@mui/material';
import type { AcademicContext } from '@/shared/context/academic/academic-context.types';

interface CurrentContextCardProps {
  context: AcademicContext;
  actions?: React.ReactNode;
  footer?: React.ReactNode;
}

const levels: { key: keyof AcademicContext; label: string }[] = [
  { key: 'educationSystemName', label: 'Образовательная система' },
  { key: 'programName', label: 'Программа' },
  { key: 'gradeName', label: 'Класс' },
  { key: 'subjectName', label: 'Предмет' },
];

export const CurrentContextCard: React.FC<CurrentContextCardProps> = ({
  context,
  actions,
  footer,
}) => {
  const hasContext = context.programId != null;

  if (!hasContext) {
    return (
      <Box sx={{ py: 2 }}>
        <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>
          Контекст не выбран
        </Typography>
        <Typography variant="body2" color="text.disabled">
          Выберите образовательную систему, программу, класс и предмет.
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ py: 1 }}>
      {levels.map(({ key, label }) => {
        const value = context[key];
        if (!value) return null;
        return (
          <Box key={key} sx={{ mb: 1 }}>
            <Typography variant="caption" color="text.disabled" sx={{ lineHeight: 1.2 }}>
              {label}
            </Typography>
            <Typography variant="body2" fontWeight={500}>
              {String(value)}
            </Typography>
          </Box>
        );
      })}
      {actions && (
        <Box sx={{ mt: 1.5 }}>
          {actions}
        </Box>
      )}
      {footer && (
        <>
          <Divider sx={{ my: 1.5 }} />
          {footer}
        </>
      )}
    </Box>
  );
};
