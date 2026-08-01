import React from 'react';
import { Box, Typography, Button } from '@mui/material';
import { Assignment as AssignmentIcon } from '@mui/icons-material';
import { useAcademicContextUIStore } from '@/shared/context/academic/AcademicContextUIStore';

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
