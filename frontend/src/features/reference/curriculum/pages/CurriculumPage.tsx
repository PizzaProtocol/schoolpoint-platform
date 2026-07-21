import React, { useCallback } from 'react';
import { Box, Paper, Typography } from '@mui/material';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { PageHeader } from '../../../../shared/design-system';
import { CurriculumContent } from '../components/CurriculumContent';

export const CurriculumPage: React.FC = () => {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();

  const programIdParam = searchParams.get('programId');
  const programId = programIdParam ? Number(programIdParam) : null;
  const curriculumIdParam = searchParams.get('curriculumId');
  const curriculumId = curriculumIdParam ? Number(curriculumIdParam) : null;
  const gradeIdParam = searchParams.get('curriculumGradeId');
  const curriculumGradeId = gradeIdParam ? Number(gradeIdParam) : null;

  const mergeParams = useCallback(
    (params: Record<string, string>) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(params)) {
          if (v) next.set(k, v);
          else next.delete(k);
        }
        return next;
      }, { replace: true });
    },
    [setSearchParams],
  );

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <PageHeader
        title={t('curriculum.title')}
        subtitle={t('curriculum.description')}
      />

      <CurriculumContent
        programId={programId}
        curriculumId={curriculumId}
        curriculumGradeId={curriculumGradeId}
        onParamsChange={mergeParams}
      />

      {!programId && !curriculumId && !curriculumGradeId && (
        <Paper sx={{ textAlign: 'center', py: 8, px: 2, borderRadius: 2 }}>
          <Typography variant="h5" sx={{ fontWeight: 600, mb: 1 }}>
            {t('curriculum.selectProgram')}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t('curriculum.selectProgramDesc')}
          </Typography>
        </Paper>
      )}
    </Box>
  );
};
