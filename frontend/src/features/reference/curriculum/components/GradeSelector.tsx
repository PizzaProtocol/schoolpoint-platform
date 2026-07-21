import React from 'react';
import {
  FormControl,
  InputLabel,
  MenuItem,
  Select,
} from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useGradeLevels } from '../../../reference/grade-levels/hooks/useGradeLevels';

interface GradeSelectorProps {
  gradeId: number | null;
  onChange: (gradeId: number | null) => void;
}

export const GradeSelector: React.FC<GradeSelectorProps> = ({ gradeId, onChange }) => {
  const { t } = useTranslation();
  const { data: grades = [] } = useGradeLevels();

  const validValue = gradeId !== null && grades.some((g) => g.id === gradeId) ? gradeId : '';

  return (
    <FormControl size="small" sx={{ minWidth: 200 }}>
      <InputLabel>{t('curriculum.selectGrade')}</InputLabel>
      <Select
        value={validValue}
        label={t('curriculum.selectGrade')}
        onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
      >
        {grades.map((g) => (
          <MenuItem key={g.id} value={g.id}>
            {g.name}
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  );
};
