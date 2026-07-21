import React from 'react';
import {
  FormControl,
  InputLabel,
  MenuItem,
  Select,
} from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useGradeLevels } from '../../../reference/grade-levels/hooks/useGradeLevels';
import { useSubjectsLookup } from '../hooks/useSubjectsLookup';

interface CurriculumFiltersProps {
  gradeLevelId: number | null;
  subjectId: number | null;
  active: boolean | null;
  onGradeChange: (value: number | null) => void;
  onSubjectChange: (value: number | null) => void;
  onStatusChange: (value: boolean | null) => void;
}

export const CurriculumFilters: React.FC<CurriculumFiltersProps> = ({
  gradeLevelId,
  subjectId,
  active,
  onGradeChange,
  onSubjectChange,
  onStatusChange,
}) => {
  const { t } = useTranslation();
  const { data: grades = [] } = useGradeLevels();
  const { data: subjects = [] } = useSubjectsLookup();

  return (
    <>
      <FormControl size="small" sx={{ minWidth: 140 }}>
        <InputLabel>{t('curriculum.filterGrade')}</InputLabel>
        <Select
          value={gradeLevelId ?? ''}
          label={t('curriculum.filterGrade')}
          onChange={(e) => onGradeChange(e.target.value ? Number(e.target.value) : null)}
        >
          <MenuItem value="">{t('curriculum.filterAllGrades')}</MenuItem>
          {grades.map((g) => (
            <MenuItem key={g.id} value={g.id}>
              {g.name}
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      <FormControl size="small" sx={{ minWidth: 140 }}>
        <InputLabel>{t('curriculum.filterSubject')}</InputLabel>
        <Select
          value={subjectId ?? ''}
          label={t('curriculum.filterSubject')}
          onChange={(e) => onSubjectChange(e.target.value ? Number(e.target.value) : null)}
        >
          <MenuItem value="">{t('curriculum.filterAllSubjects')}</MenuItem>
          {subjects.map((s) => (
            <MenuItem key={s.id} value={s.id}>
              {s.name}
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      <FormControl size="small" sx={{ minWidth: 120 }}>
        <InputLabel>{t('curriculum.filterStatus')}</InputLabel>
        <Select
          value={active === null ? '' : String(active)}
          label={t('curriculum.filterStatus')}
          onChange={(e) => {
            const v = e.target.value;
            onStatusChange(v === '' ? null : v === 'true');
          }}
        >
          <MenuItem value="">{t('curriculum.filterAllStatuses')}</MenuItem>
          <MenuItem value="true">{t('curriculum.statusPublished')}</MenuItem>
          <MenuItem value="false">{t('curriculum.statusArchived')}</MenuItem>
        </Select>
      </FormControl>
    </>
  );
};
