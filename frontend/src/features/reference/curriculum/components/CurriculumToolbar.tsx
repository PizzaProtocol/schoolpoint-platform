import React from 'react';
import { Paper, Stack, TextField } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';

interface CurriculumToolbarProps {
  search: string;
  onSearchChange: (value: string) => void;
}

export const CurriculumToolbar: React.FC<CurriculumToolbarProps> = ({
  search,
  onSearchChange,
}) => {
  const { t } = useTranslation();

  return (
    <Paper sx={{ p: 2, borderRadius: 2 }}>
      <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap">
        <TextField
          size="small"
          placeholder={t('curriculum.searchPlaceholder')}
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          sx={{ minWidth: 260, flex: 1 }}
        />
      </Stack>
    </Paper>
  );
};
