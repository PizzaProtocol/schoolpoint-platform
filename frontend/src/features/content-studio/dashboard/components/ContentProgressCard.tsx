import React from 'react';
import {
  Alert, Box, LinearProgress, Paper, Skeleton, Typography,
} from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useProgramLessonProgress } from '../hooks/useProgramLessonProgress';
import { useSubjectLessonProgress } from '../hooks/useSubjectLessonProgress';
import { progressPercent } from '../utils/progress';

interface ContentProgressCardProps {
  programId?: number | null;
  programName?: string | null;
  /** ProgramGradeSubject выбранного предмета (из academic context / structure). */
  programGradeSubjectId?: number | null;
  subjectName?: string | null;
  /** Пока структура программы ещё определяет ProgramGradeSubject выбранного предмета. */
  subjectProgressLoading?: boolean;
}

/**
 * «Прогресс наполнения» выбранного предмета (ProgramGradeSubjectResponse),
 * а при отсутствии предмета — fallback на агрегаты программы.
 * План уже учитывает targetLessonsCount и defaultLessonsPerTopic.
 */
export const ContentProgressCard: React.FC<ContentProgressCardProps> = ({
  programId,
  programName,
  programGradeSubjectId,
  subjectName,
  subjectProgressLoading = false,
}) => {
  const { t } = useTranslation();
  const hasSubject = programGradeSubjectId != null;
  const subjectQuery = useSubjectLessonProgress(hasSubject ? programGradeSubjectId : null);
  const programQuery = useProgramLessonProgress(
    !hasSubject && !subjectProgressLoading ? programId ?? null : null,
  );
  const activeQuery = hasSubject ? subjectQuery : programQuery;
  const { data, error } = activeQuery;
  const isLoading =
    activeQuery.isLoading || (!hasSubject && subjectProgressLoading);
  const isError = activeQuery.isError;

  const percent = progressPercent(data?.lessonsActualTotal, data?.lessonsPlannedTotal);
  const errorMessage = error instanceof Error ? error.message : '';
  const labelName = hasSubject
    ? subjectName ?? subjectQuery.data?.subjectName
    : programName ?? programQuery.data?.title;
  const label = labelName
    ? t(
        hasSubject
          ? 'contentDashboard.progress.subjectLabel'
          : 'contentDashboard.progress.programLabel',
        { name: labelName },
      )
    : null;

  return (
    <Paper sx={{ p: 3, borderRadius: 2 }} data-testid="content-progress-card">
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 600 }}>
            {t('contentDashboard.progress.title')}
          </Typography>
          {label && (
            <Typography variant="body2" color="text.secondary">
              {label}
            </Typography>
          )}
        </Box>

        {isLoading && (
          <Box data-testid="content-progress-loading">
            <Skeleton variant="text" width={180} height={36} />
            <Skeleton variant="rounded" height={10} sx={{ mt: 1 }} />
          </Box>
        )}

        {!isLoading && isError && (
          <Alert severity="error">
            {errorMessage
              ? t('contentDashboard.progress.errorWithDetails', { message: errorMessage })
              : t('contentDashboard.progress.error')}
          </Alert>
        )}

        {!isLoading && !isError && !data && (
          <Typography color="text.secondary">
            {t('contentDashboard.progress.empty')}
          </Typography>
        )}

        {!isLoading && !isError && data && (
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 2 }}>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>
                {t('contentDashboard.progress.lessons', {
                  actual: data.lessonsActualTotal,
                  planned: data.lessonsPlannedTotal,
                })}
              </Typography>
              <Typography variant="h6" color="text.secondary" sx={{ fontWeight: 600 }}>
                {t('contentDashboard.progress.percent', { percent })}
              </Typography>
            </Box>
            <LinearProgress
              variant="determinate"
              value={percent}
              aria-label={t('contentDashboard.progress.title')}
              sx={{ height: 10, borderRadius: 5, mt: 1 }}
            />
          </Box>
        )}
      </Box>
    </Paper>
  );
};
