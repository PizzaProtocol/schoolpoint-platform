import React from 'react';
import { Box, Typography, Button } from '@mui/material';
import { Assignment as AssignmentIcon } from '@mui/icons-material';
import { useAcademicContextUIStore } from '@/shared/context/academic/AcademicContextUIStore';
import { useAcademicContext } from '@/shared/context/academic/useAcademicContext';
import { useContextGradesByProgram } from '../hooks/useContextGradesByProgram';

interface ContextRequiredEmptyStateProps {
  title?: string;
  description?: string;
  actionLabel?: string;
  icon?: React.ReactNode;
}

export const ContextRequiredEmptyState: React.FC<ContextRequiredEmptyStateProps> = ({
  title = 'Рабочий контекст не выбран',
  description = 'Выберите программу, класс и предмет.',
  actionLabel = 'Выбрать контекст',
  icon,
}) => {
  const { openDrawer } = useAcademicContextUIStore();
  const savedContext = useAcademicContext();

  const { data: grades, isFetched } = useContextGradesByProgram(savedContext.programId ?? undefined);
  const structureNotConfigured =
    savedContext.programId != null && isFetched && grades != null && grades.length === 0;

  if (structureNotConfigured) {
    return (
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          py: 8,
          px: 3,
          textAlign: 'center',
        }}
      >
        <Box sx={{ color: 'text.disabled', mb: 2 }}>
          {icon || <AssignmentIcon sx={{ fontSize: 48 }} />}
        </Box>
        <Typography variant="h6" color="text.secondary" gutterBottom>
          Структура выбранной образовательной программы еще не настроена
        </Typography>
        <Typography variant="body2" color="text.disabled" sx={{ mb: 3, maxWidth: 400 }}>
          {`Для программы «${savedContext.programName ?? ''}» не назначены классы и предметы. Обратитесь к администратору платформы для настройки структуры программы.`}
        </Typography>
        <Button variant="contained" onClick={() => openDrawer('emptyState')}>
          {actionLabel}
        </Button>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        py: 8,
        px: 3,
        textAlign: 'center',
      }}
    >
      <Box sx={{ color: 'text.disabled', mb: 2 }}>
        {icon || <AssignmentIcon sx={{ fontSize: 48 }} />}
      </Box>
      <Typography variant="h6" color="text.secondary" gutterBottom>
        {title}
      </Typography>
      <Typography variant="body2" color="text.disabled" sx={{ mb: 3, maxWidth: 360 }}>
        {description}
      </Typography>
      <Button variant="contained" onClick={() => openDrawer('emptyState')}>
        {actionLabel}
      </Button>
    </Box>
  );
};
