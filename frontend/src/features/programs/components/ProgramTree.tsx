import { useState } from 'react';
import {
  Box, Typography, CircularProgress, Button, Alert, Paper, Chip,
} from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';
import { PermissionGuard } from '../../../auth/permissions/PermissionGuard';
import { PermissionCode } from '../../../auth/permissions/permission-codes';
import { useGradeSubjects, useCreateGradeSubject, useDeleteGradeSubject } from '../hooks/useGradeSubjects';
import { GradeSubjectForm, type CreateGradeSubjectPayload } from './GradeSubjectForm';
import { GradeSubjectNode } from './GradeSubjectNode';
import type { Program } from '../types/Program';

interface ProgramTreeProps {
  program: Program;
  subjects: { id: number; name: string }[];
  grades: { id: number; name: string }[];
}

export const ProgramTree: React.FC<ProgramTreeProps> = ({ program, subjects, grades }) => {
  const { t } = useTranslation();
  const [gsFormOpen, setGsFormOpen] = useState(false);

  const { data: gradeSubjects, isLoading, isError, refetch } = useGradeSubjects(program.id);
  const createGS = useCreateGradeSubject();
  const deleteGS = useDeleteGradeSubject();

  const handleCreateGS = (data: CreateGradeSubjectPayload) => {
    createGS.mutate({ ...data, programId: program.id }, {
      onSuccess: () => { setGsFormOpen(false); },
    });
  };

  const handleDeleteGS = (id: number) => {
    deleteGS.mutate(id);
  };

  return (
    <Paper variant="outlined" sx={{ borderRadius: 2, p: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography variant="h6" sx={{ fontWeight: 600 }}>
            {program.name}
          </Typography>
          <Chip
            label={t(`education.programs.status${program.status}` as TranslationKeys)}
            size="small"
            color={program.status === 'PUBLISHED' ? 'success' : program.status === 'ARCHIVED' ? 'default' : 'warning'}
            variant="outlined"
          />
        </Box>
        <PermissionGuard permission={PermissionCode.TOPIC_CREATE}>
          <Button
            size="small"
            variant="outlined"
            startIcon={<AddIcon />}
            onClick={() => setGsFormOpen(true)}
          >
            {t('education.gradeSubjects.createButton' as TranslationKeys)}
          </Button>
        </PermissionGuard>
      </Box>

      {isLoading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
          <CircularProgress />
        </Box>
      )}

      {isError && (
        <Alert severity="error" action={<Button size="small" onClick={() => refetch()}>{t('common.retry')}</Button>}>
          {t('common.loadFailed')}
        </Alert>
      )}

      {gradeSubjects?.length === 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>
          {t('education.gradeSubjects.empty' as TranslationKeys)}
        </Typography>
      )}

      {gradeSubjects?.map((gs) => (
        <GradeSubjectNode
          key={gs.id}
          gradeSubject={gs}
          onDelete={handleDeleteGS}
          isDeleting={deleteGS.isPending}
        />
      ))}

      <GradeSubjectForm
        open={gsFormOpen}
        mode="create"
        subjects={subjects}
        grades={grades}
        isPending={createGS.isPending}
        onClose={() => setGsFormOpen(false)}
        onSubmit={handleCreateGS}
      />
    </Paper>
  );
};
