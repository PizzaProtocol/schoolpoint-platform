import { Box, Typography, Chip, IconButton } from '@mui/material';
import { ExpandMore, ChevronRight, MoreVert as MoreIcon } from '@mui/icons-material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { VersionStatusChip } from './VersionStatusChip';
import type { GradeSubject } from '../types/GradeSubject';

interface GradeSubjectHeaderProps {
  gradeSubject: GradeSubject;
  expanded: boolean;
  disabled?: boolean;
  onToggle: () => void;
  onMenuOpen: (e: React.MouseEvent<HTMLElement>) => void;
}

export const GradeSubjectHeader: React.FC<GradeSubjectHeaderProps> = ({
  gradeSubject,
  expanded,
  disabled,
  onToggle,
  onMenuOpen,
}) => {
  const { t } = useTranslation();

  return (
    <Box
      sx={{
        display: 'flex', alignItems: 'center', gap: 1, py: 1, px: 2, ml: 1,
        borderRadius: 1, cursor: 'pointer',
        '&:hover': { bgcolor: 'action.hover' },
        opacity: disabled ? 0.5 : 1,
      }}
      onClick={onToggle}
    >
      {expanded ? <ExpandMore fontSize="small" /> : <ChevronRight fontSize="small" />}
      <Box
        component="span"
        sx={{ fontSize: 20, lineHeight: 1, fontFamily: '"Material Symbols Rounded"', color: 'primary.main' }}
      >
        book
      </Box>
      <Typography variant="subtitle2" sx={{ fontWeight: 600, flex: 1 }}>
        {gradeSubject.subjectName ?? `#${gradeSubject.subjectId}`}
        {gradeSubject.gradeName && (
          <Chip label={gradeSubject.gradeName} size="small" sx={{ ml: 1 }} variant="outlined" />
        )}
        <VersionStatusChip
          currentVersion={gradeSubject.currentVersion}
          publishedVersion={gradeSubject.publishedVersion}
        />
      </Typography>
      <Typography variant="caption" color="text.secondary">
        {gradeSubject.topicCount ?? 0} {t('education.topics.title').toLowerCase()}
      </Typography>
      <IconButton size="small" onClick={onMenuOpen}>
        <MoreIcon fontSize="small" />
      </IconButton>
    </Box>
  );
};
