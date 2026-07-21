import React from 'react';
import { Paper, Stack, TextField } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { CurriculumFilters } from './CurriculumFilters';

interface CurriculumToolbarProps {
  search: string;
  gradeLevelId: number | null;
  subjectId: number | null;
  active: boolean | null;
  onSearchChange: (value: string) => void;
  onGradeChange: (value: number | null) => void;
  onSubjectChange: (value: number | null) => void;
  onStatusChange: (value: boolean | null) => void;
}

export const CurriculumToolbar: React.FC<CurriculumToolbarProps> = ({
  search,
  gradeLevelId,
  subjectId,
  active,
  onSearchChange,
  onGradeChange,
  onSubjectChange,
  onStatusChange,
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
        <CurriculumFilters
          gradeLevelId={gradeLevelId}
          subjectId={subjectId}
          active={active}
          onGradeChange={onGradeChange}
          onSubjectChange={onSubjectChange}
          onStatusChange={onStatusChange}
        />
      </Stack>
    </Paper>
  );
};
