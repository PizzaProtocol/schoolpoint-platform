import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Paper, Typography, Button, IconButton, Chip, Alert, Skeleton,
} from '@mui/material';
import { Add as AddIcon, Delete as DeleteIcon, ChevronRight as ChevronRightIcon } from '@mui/icons-material';
import { useProgramRouteResolved } from '../context/ProgramRouteContext';
import { useProgramSubjects, useDeleteProgramSubject } from '../hooks/useProgramSubjects';
import { useProgramGrades } from '../hooks/useProgramGrades';
import { ProgramSubjectDialog } from '../components/ProgramSubjectDialog';
import { ConfirmDialog } from '../../../shared/design-system/components/ConfirmDialog';
import type { ProgramGradeSubject } from '../types/Program';

export const ProgramSubjectsTab: React.FC = () => {
  const navigate = useNavigate();
  const { programId, program } = useProgramRouteResolved();
  const { data: subjects, isLoading, refetch } = useProgramSubjects(programId);
  const { data: grades } = useProgramGrades(programId);
  const deleteSubject = useDeleteProgramSubject();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProgramGradeSubject | null>(null);

  const subjectsByGrade = useMemo(() => {
    if (!subjects) return [];
    const grouped = new Map<number, { gradeLevelName: string; gradeLevel: number; subjects: ProgramGradeSubject[] }>();
    for (const s of subjects) {
      const key = s.gradeLevel;
      if (!grouped.has(key)) {
        grouped.set(key, { gradeLevelName: s.gradeLevelName, gradeLevel: s.gradeLevel, subjects: [] });
      }
      grouped.get(key)!.subjects.push(s);
    }
    return Array.from(grouped.values()).sort((a, b) => a.gradeLevel - b.gradeLevel);
  }, [subjects]);

  const gradeLevelIds = useMemo(() => {
    return grades?.map((g) => g.gradeLevelId) ?? [];
  }, [grades]);

  const handleDelete = () => {
    if (!deleteTarget) return;
    deleteSubject.mutate(
      { programId, subjectId: deleteTarget.id },
      { onSuccess: () => setDeleteTarget(null) },
    );
  };

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} variant="rounded" height={120} />
        ))}
      </Box>
    );
  }

  if (!subjects || subjects.length === 0) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'center', py: 6 }}>
        <Typography variant="h6" sx={{ fontWeight: 600, mb: 1 }}>
          В программе пока нет предметов
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Добавьте первый предмет, чтобы начать наполнение программы
        </Typography>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => setDialogOpen(true)}
        >
          Добавить предмет
        </Button>
        <ProgramSubjectDialog
          open={dialogOpen}
          programId={programId}
          gradeLevelIds={gradeLevelIds}
          onClose={() => setDialogOpen(false)}
          onSuccess={() => { setDialogOpen(false); refetch(); }}
        />
      </Box>
    );
  }

  if (!grades || grades.length === 0) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'center', py: 6 }}>
        <Typography variant="h6" sx={{ fontWeight: 600, mb: 1 }}>
          Сначала выберите классы
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Перейдите на вкладку «Классы программы» и выберите классы для программы
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {subjectsByGrade.map(({ gradeLevel, gradeLevelName, subjects: gradeSubjects }) => (
        <Paper key={gradeLevel} sx={{ p: 3, borderRadius: 2 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="h6" sx={{ fontWeight: 600 }}>
              {gradeLevel} класс — {gradeLevelName}
            </Typography>
            <Button
              size="small"
              startIcon={<AddIcon />}
              onClick={() => setDialogOpen(true)}
            >
              Добавить предмет
            </Button>
          </Box>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {gradeSubjects.map((s) => (
              <Chip
                key={s.id}
                label={s.subjectName}
                onClick={() => navigate(`/content/programs/${programId}/subjects/${s.id}/topics`)}
                onDelete={(e) => { e.stopPropagation(); setDeleteTarget(s); }}
                deleteIcon={<DeleteIcon fontSize="small" />}
                variant="outlined"
                color="primary"
                sx={{ borderRadius: 1.5, fontWeight: 500, cursor: 'pointer' }}
              />
            ))}
          </Box>
        </Paper>
      ))}

      <ProgramSubjectDialog
        open={dialogOpen}
        programId={programId}
        gradeLevelIds={gradeLevelIds}
        onClose={() => setDialogOpen(false)}
        onSuccess={() => { setDialogOpen(false); refetch(); }}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Удаление предмета"
        message={`Вы уверены, что хотите удалить предмет "${deleteTarget?.subjectName}" из программы?`}
        confirmLabel="Удалить"
        confirmColor="error"
        isPending={deleteSubject.isPending}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </Box>
  );
};

export default ProgramSubjectsTab;
