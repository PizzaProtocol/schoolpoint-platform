import React from 'react';
import { Chip } from '@mui/material';

interface SubjectStatusChipProps {
  active: boolean;
}

export const SubjectStatusChip: React.FC<SubjectStatusChipProps> = ({ active }) => (
  <Chip
    size="small"
    label={active ? 'Активен' : 'Неактивен'}
    color={active ? 'success' : 'default'}
    variant="outlined"
    sx={{ borderRadius: 1, height: 22, fontSize: '0.7rem' }}
  />
);
