import React from 'react';
import { Box, Grid2, Typography, Chip } from '@mui/material';
import { SectionCard, InfoRow } from '../../../shared/design-system';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';
import { useFormatDate } from '../../../shared/hooks/useFormatDate';
import { useProgramRoute } from '../context/ProgramRouteContext';

const STATUS_COLORS: Record<string, 'warning' | 'success' | 'default'> = {
  DRAFT: 'warning',
  PUBLISHED: 'success',
  ARCHIVED: 'default',
};

export const ProgramOverviewPage: React.FC = () => {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const { program } = useProgramRoute();

  if (!program) return null;

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Grid2 container spacing={3}>
        <Grid2 size={{ xs: 12, md: 6 }}>
          <SectionCard
            title={t('education.programs.overview.details' as TranslationKeys)}
            variant="default"
          >
            <InfoRow
              label={t('education.programs.overview.educationSystem' as TranslationKeys)}
              value={program.educationSystemName || '—'}
            />
            <InfoRow
              label={t('education.programs.overview.status' as TranslationKeys)}
              value={
                <Chip
                  label={t(`education.programs.status${program.status}` as TranslationKeys)}
                  color={STATUS_COLORS[program.status]}
                  size="small"
                  variant="outlined"
                />
              }
            />
            <InfoRow
              label={t('education.programs.overview.createdAt' as TranslationKeys)}
              value={formatDate(program.createdAt)}
            />
            <InfoRow
              label={t('education.programs.overview.updatedAt' as TranslationKeys)}
              value={formatDate(program.updatedAt)}
            />
            {program.description && (
              <InfoRow
                label={t('education.programs.overview.description' as TranslationKeys)}
                value={program.description}
              />
            )}
          </SectionCard>
        </Grid2>

        <Grid2 size={{ xs: 12, md: 6 }}>
          <SectionCard
            title={t('education.programs.overview.statistics' as TranslationKeys)}
            variant="default"
          >
            <InfoRow
              label={t('education.programs.overview.gradeSubjects' as TranslationKeys)}
              value={
                <Typography sx={{ fontWeight: 600, fontSize: '1.1rem' }}>
                  {program.gradeSubjectsCount ?? '—'}
                </Typography>
              }
            />
            <InfoRow
              label={t('education.programs.overview.topics' as TranslationKeys)}
              value={
                <Typography sx={{ fontWeight: 600, fontSize: '1.1rem' }}>
                  {program.topicsCount ?? '—'}
                </Typography>
              }
            />
            <InfoRow
              label={t('education.programs.overview.lessons' as TranslationKeys)}
              value={
                <Typography sx={{ fontWeight: 600, fontSize: '1.1rem' }}>
                  {program.lessonsCount ?? '—'}
                </Typography>
              }
            />
            <InfoRow
              label={t('education.programs.overview.activities' as TranslationKeys)}
              value={
                <Typography sx={{ fontWeight: 600, fontSize: '1.1rem' }}>
                  0
                </Typography>
              }
            />
          </SectionCard>
        </Grid2>
      </Grid2>
    </Box>
  );
};
