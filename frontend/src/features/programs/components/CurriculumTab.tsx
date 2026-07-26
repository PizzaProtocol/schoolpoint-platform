import { useState } from 'react';
import {
  Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Paper, Chip, Typography, CircularProgress, Alert, Button, IconButton,
} from '@mui/material';
import { Visibility as ViewIcon } from '@mui/icons-material';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';
import { useGradeSubjectsWithCurriculum } from '../hooks/useGradeSubjects';
import { CurriculumVersionDialog } from './CurriculumVersionDialog';
import type { GradeSubjectWithCurriculum } from '../types/GradeSubject';

interface CurriculumTabProps {
  programId: number;
}

export const CurriculumTab: React.FC<CurriculumTabProps> = ({ programId }) => {
  const { t } = useTranslation();
  const { data: gradeSubjects, isLoading, isError, refetch } = useGradeSubjectsWithCurriculum(programId);
  const [selectedGS, setSelectedGS] = useState<GradeSubjectWithCurriculum | null>(null);

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (isError) {
    return (
      <Alert severity="error" action={<Button size="small" onClick={() => refetch()}>{t('common.retry')}</Button>}>
        {t('common.loadFailed')}
      </Alert>
    );
  }

  if (!gradeSubjects?.length) {
    return (
      <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>
        {t('education.gradeSubjects.empty' as TranslationKeys)}
      </Typography>
    );
  }

  return (
    <Box>
      <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 600 }}>{t('education.gradeSubjects.fieldSubject' as TranslationKeys)}</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>{t('education.gradeSubjects.fieldGrade' as TranslationKeys)}</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>{t('education.programs.overview.currentVersion' as TranslationKeys)}</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>{t('education.programs.overview.publishedVersion' as TranslationKeys)}</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>{t('education.gradeSubjects.title' as TranslationKeys)}</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
              <TableCell align="right" sx={{ fontWeight: 600 }}>{t('common.actions' as TranslationKeys)}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {gradeSubjects.map((gs) => {
              const isDraft = gs.currentVersion !== gs.publishedVersion && gs.publishedVersion != null;
              const isNew = gs.currentVersion != null && gs.publishedVersion == null;
              const isPublished = gs.currentVersion === gs.publishedVersion;
              return (
                <TableRow key={gs.id} hover sx={{ cursor: 'pointer' }} onClick={() => setSelectedGS(gs)}>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {gs.subjectName ?? `#${gs.subjectId}`}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Chip label={gs.gradeName} size="small" variant="outlined" />
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={gs.currentVersion != null ? `v${gs.currentVersion}` : '-'}
                      size="small"
                      variant="outlined"
                      color="primary"
                    />
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={gs.publishedVersion != null ? `v${gs.publishedVersion}` : '-'}
                      size="small"
                      variant="outlined"
                      color={gs.publishedVersion != null ? 'success' : 'default'}
                    />
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" color="text.secondary">
                      {gs.curricula?.length ?? 0} curriculum entries
                    </Typography>
                  </TableCell>
                  <TableCell>
                    {isPublished && (
                      <Chip label="Published" size="small" color="success" variant="filled" />
                    )}
                    {isDraft && (
                      <Chip label="Draft" size="small" color="warning" variant="filled" />
                    )}
                    {isNew && (
                      <Chip label="New" size="small" color="info" variant="filled" />
                    )}
                  </TableCell>
                  <TableCell align="right">
                    <IconButton size="small" onClick={(e) => { e.stopPropagation(); setSelectedGS(gs); }}>
                      <ViewIcon fontSize="small" />
                    </IconButton>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>

      {selectedGS && (
        <CurriculumVersionDialog
          open={!!selectedGS}
          gradeSubject={selectedGS}
          onClose={() => setSelectedGS(null)}
        />
      )}
    </Box>
  );
};
