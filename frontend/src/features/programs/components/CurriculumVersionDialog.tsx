import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button,
  Typography, Chip, Box,
} from '@mui/material';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';
import { VersionTable, VersionTableEmpty } from './VersionTable';
import type { GradeSubjectWithCurriculum } from '../types/GradeSubject';

interface CurriculumVersionDialogProps {
  open: boolean;
  gradeSubject: GradeSubjectWithCurriculum;
  onClose: () => void;
}

export const CurriculumVersionDialog: React.FC<CurriculumVersionDialogProps> = ({
  open,
  gradeSubject,
  onClose,
}) => {
  const { t } = useTranslation();

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography variant="h6" sx={{ fontWeight: 600 }}>
            {gradeSubject.subjectName ?? `#${gradeSubject.subjectId}`}
          </Typography>
          {gradeSubject.gradeName && (
            <Chip label={gradeSubject.gradeName} size="small" variant="outlined" />
          )}
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {t('education.versionTable.currentVersion' as TranslationKeys)}: v{gradeSubject.currentVersion ?? '-'}
          {gradeSubject.publishedVersion != null && (
            <> {'·'} {t('education.versionTable.publishedVersion' as TranslationKeys)}: v{gradeSubject.publishedVersion}</>
          )}
        </Typography>
      </DialogTitle>
      <DialogContent>
        {gradeSubject.curricula.length === 0 ? <VersionTableEmpty /> : <VersionTable entries={gradeSubject.curricula} />}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t('common.close')}</Button>
      </DialogActions>
    </Dialog>
  );
};
