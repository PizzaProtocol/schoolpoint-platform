import React, { useMemo } from 'react';
import { Box, Grid2, Paper, Typography, Chip, Alert, Button, Skeleton, alpha } from '@mui/material';
import {
  AutoStories as ProgramIcon, Book as SubjectIcon, Topic as TopicIcon,
  School as LessonIcon, ArrowForward as ArrowIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';
import { ContentCenterHeader } from '../components/ContentCenterHeader';
import { QuickActions } from '../components/QuickActions';
import { usePrograms } from '../../programs/hooks/usePrograms';
import { useFormatDate } from '../../../shared/hooks/useFormatDate';
import { CONTENT_ROUTES } from '../../../app/router/routes';
import type { Program, ProgramStatus } from '../../programs/types/Program';

const PROGRAM_STATUS_COLORS: Record<ProgramStatus, 'warning' | 'success' | 'default'> = {
  DRAFT: 'warning',
  PUBLISHED: 'success',
  ARCHIVED: 'default',
};

function ProgramCard({ program }: { program: Program }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const formatDate = useFormatDate();

  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2, borderRadius: 2, cursor: 'pointer',
        transition: 'all 200ms ease',
        '&:hover': {
          borderColor: 'primary.main',
          bgcolor: alpha('#000', 0.02),
          transform: 'translateY(-1px)',
        },
      }}
      onClick={() => navigate(`${CONTENT_ROUTES.programs}/${program.id}`)}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
        <ProgramIcon sx={{ color: 'primary.main', fontSize: 20 }} />
        <Typography variant="body2" sx={{ fontWeight: 600, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {program.name}
        </Typography>
        <Chip
          label={t(`education.programs.status${program.status}` as TranslationKeys)}
          size="small"
          color={PROGRAM_STATUS_COLORS[program.status] ?? 'default'}
          variant="outlined"
          sx={{ height: 20, '& .MuiChip-label': { fontSize: '0.65rem', px: 0.75 } }}
        />
      </Box>
      <Box sx={{ display: 'flex', gap: 1.5, mb: 0.75 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <SubjectIcon sx={{ fontSize: 14, color: 'text.disabled' }} />
          <Typography variant="caption" color="text.secondary">{program.gradeSubjectsCount ?? 0}</Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <TopicIcon sx={{ fontSize: 14, color: 'text.disabled' }} />
          <Typography variant="caption" color="text.secondary">{program.topicsCount ?? 0}</Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <LessonIcon sx={{ fontSize: 14, color: 'text.disabled' }} />
          <Typography variant="caption" color="text.secondary">{program.lessonsCount ?? 0}</Typography>
        </Box>
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
        <ArrowIcon sx={{ fontSize: 14, color: 'primary.main' }} />
        <Typography variant="caption" color="primary.main">
          {formatDate(program.updatedAt)}
        </Typography>
      </Box>
    </Paper>
  );
}

function ProgramCardSkeleton() {
  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
      <Skeleton variant="text" width="60%" height={20} sx={{ mb: 1 }} />
      <Skeleton variant="text" width="40%" height={16} />
      <Skeleton variant="text" width="30%" height={14} sx={{ mt: 0.5 }} />
    </Paper>
  );
}

export const ContentCenterPage: React.FC = () => {
  const { t } = useTranslation();
  const { data: programs, isLoading, isError, refetch } = usePrograms();

  const stats = useMemo(() => {
    if (!programs) return { total: 0, published: 0, drafts: 0, archived: 0 };
    let published = 0;
    let drafts = 0;
    let archived = 0;
    for (const p of programs) {
      if (p.status === 'PUBLISHED') published++;
      else if (p.status === 'DRAFT') drafts++;
      else if (p.status === 'ARCHIVED') archived++;
    }
    return { total: programs.length, published, drafts, archived };
  }, [programs]);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      <ContentCenterHeader />
      <QuickActions />

      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
        <Paper variant="outlined" sx={{ flex: 1, minWidth: 140, p: 2, borderRadius: 2 }}>
          <Typography variant="h4" sx={{ fontWeight: 700, color: 'primary.main' }}>{stats.total || '—'}</Typography>
          <Typography variant="caption" color="text.secondary">
            {t('contentCenter.stats.totalPrograms' as TranslationKeys)}
          </Typography>
        </Paper>
        <Paper variant="outlined" sx={{ flex: 1, minWidth: 140, p: 2, borderRadius: 2 }}>
          <Typography variant="h4" sx={{ fontWeight: 700, color: 'success.main' }}>{stats.published}</Typography>
          <Typography variant="caption" color="text.secondary">
            {t('contentCenter.stats.published' as TranslationKeys)}
          </Typography>
        </Paper>
        <Paper variant="outlined" sx={{ flex: 1, minWidth: 140, p: 2, borderRadius: 2 }}>
          <Typography variant="h4" sx={{ fontWeight: 700, color: 'warning.main' }}>{stats.drafts}</Typography>
          <Typography variant="caption" color="text.secondary">
            {t('contentCenter.stats.drafts' as TranslationKeys)}
          </Typography>
        </Paper>
        <Paper variant="outlined" sx={{ flex: 1, minWidth: 140, p: 2, borderRadius: 2 }}>
          <Typography variant="h4" sx={{ fontWeight: 700, color: 'text.disabled' }}>{stats.archived}</Typography>
          <Typography variant="caption" color="text.secondary">
            {t('contentCenter.stats.archived' as TranslationKeys)}
          </Typography>
        </Paper>
      </Box>

      {isError && (
        <Alert severity="error" action={<Button size="small" onClick={() => refetch()}>{t('common.retry')}</Button>}>
          {t('contentCenter.loadFailed' as TranslationKeys)}
        </Alert>
      )}

      {isLoading ? (
        <Grid2 container spacing={2}>
          {Array.from({ length: 6 }).map((_, i) => (
            <Grid2 key={i} size={{ xs: 12, sm: 6, md: 4 }}>
              <ProgramCardSkeleton />
            </Grid2>
          ))}
        </Grid2>
      ) : (
        <Grid2 container spacing={2}>
          {programs?.map((program) => (
            <Grid2 key={program.id} size={{ xs: 12, sm: 6, md: 4 }}>
              <ProgramCard program={program} />
            </Grid2>
          ))}
        </Grid2>
      )}
    </Box>
  );
};
