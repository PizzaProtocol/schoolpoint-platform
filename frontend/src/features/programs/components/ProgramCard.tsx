import { Box, Card, CardContent, CardActions, Typography, Chip, Button, IconButton, Skeleton } from '@mui/material';
import { OpenInNew as OpenIcon, Edit as EditIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';
import { PermissionGuard } from '../../../auth/permissions/PermissionGuard';
import { PermissionCode } from '../../../auth/permissions/permission-codes';
import type { Program } from '../types/Program';

interface ProgramCardProps {
  program: Program;
  onEdit: (program: Program) => void;
}

const STATUS_COLORS: Record<string, 'warning' | 'success' | 'default'> = {
  DRAFT: 'warning',
  PUBLISHED: 'success',
  ARCHIVED: 'default',
};

export const ProgramCard: React.FC<ProgramCardProps> = ({ program, onEdit }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <Card sx={{ borderRadius: 2, height: '100%', display: 'flex', flexDirection: 'column' }}>
      <CardContent sx={{ flex: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', mb: 1 }}>
          <Typography variant="h6" sx={{ fontWeight: 600, fontSize: '1rem' }}>
            {program.name}
          </Typography>
          <Chip
            label={t(`education.programs.status${program.status}` as TranslationKeys)}
            size="small"
            color={STATUS_COLORS[program.status]}
            variant="outlined"
          />
        </Box>
        {program.educationSystemName && (
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1.5 }}>
            {t('education.programs.system' as TranslationKeys)}: {program.educationSystemName}
          </Typography>
        )}
        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mt: 1 }}>
          <Box sx={{ textAlign: 'center', minWidth: 56 }}>
            <Typography variant="h6" sx={{ fontWeight: 700, fontSize: '1.1rem' }}>
              {program.gradeSubjectsCount ?? 0}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {t('education.programs.subjectsCount' as TranslationKeys)}
            </Typography>
          </Box>
          <Box sx={{ textAlign: 'center', minWidth: 56 }}>
            <Typography variant="h6" sx={{ fontWeight: 700, fontSize: '1.1rem' }}>
              {program.topicsCount ?? 0}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {t('education.programs.topicsCount' as TranslationKeys)}
            </Typography>
          </Box>
          <Box sx={{ textAlign: 'center', minWidth: 56 }}>
            <Typography variant="h6" sx={{ fontWeight: 700, fontSize: '1.1rem' }}>
              {program.lessonsCount ?? 0}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {t('education.programs.lessonsCount' as TranslationKeys)}
            </Typography>
          </Box>
        </Box>
        <Typography variant="caption" color="text.disabled" display="block" sx={{ mt: 1 }}>
          {t('education.programs.createdAt' as TranslationKeys)}: {new Date(program.createdAt).toLocaleDateString()}
        </Typography>
      </CardContent>
      <CardActions sx={{ px: 2, pb: 2, justifyContent: 'space-between' }}>
        <Button
          size="small"
          variant="contained"
          endIcon={<OpenIcon />}
          onClick={() => navigate(`/content/programs/${program.id}`)}
        >
          {t('common.view')}
        </Button>
        <PermissionGuard permission={PermissionCode.PROGRAM_UPDATE}>
          <IconButton size="small" onClick={() => onEdit(program)}>
            <EditIcon fontSize="small" />
          </IconButton>
        </PermissionGuard>
      </CardActions>
    </Card>
  );
};

export const ProgramCardSkeleton: React.FC = () => (
  <Card sx={{ borderRadius: 2, height: '100%' }}>
    <CardContent>
      <Skeleton variant="text" width="60%" height={32} />
      <Skeleton variant="text" width="40%" height={20} sx={{ mb: 1.5 }} />
      <Box sx={{ display: 'flex', gap: 2 }}>
        <Skeleton variant="rounded" width={56} height={48} />
        <Skeleton variant="rounded" width={56} height={48} />
        <Skeleton variant="rounded" width={56} height={48} />
      </Box>
    </CardContent>
    <CardActions sx={{ px: 2, pb: 2 }}>
      <Skeleton variant="rounded" width={100} height={36} />
    </CardActions>
  </Card>
);
