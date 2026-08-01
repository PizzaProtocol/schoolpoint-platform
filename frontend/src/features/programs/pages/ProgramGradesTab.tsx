import { useState, useEffect, useCallback } from 'react';
import {
  Box, Paper, Typography, Checkbox, FormControlLabel, Button, Alert, Skeleton, Stack,
} from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { useProgramRouteResolved } from '../context/ProgramRouteContext';
import { useProgramGrades, useUpdateProgramGrades } from '../hooks/useProgramGrades';
import { gradeLevelService } from '../../reference/grade-levels/api/gradeLevelService';
import type { GradeLevel } from '../../reference/grade-levels/types/gradeLevel';

export const ProgramGradesTab: React.FC = () => {
  const { t } = useTranslation();
  const { programId, program } = useProgramRouteResolved();
  const { data: grades, isLoading: gradesLoading } = useProgramGrades(programId);
  const updateGrades = useUpdateProgramGrades();

  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [changed, setChanged] = useState(false);
  const [loadingLevels, setLoadingLevels] = useState(true);

  useEffect(() => {
    gradeLevelService.getAll().then((levels) => {
      setGradeLevels(levels.filter((g) => g.isActive).sort((a, b) => a.sortOrder - b.sortOrder));
      setLoadingLevels(false);
    });
  }, []);

  useEffect(() => {
    if (grades) {
      setSelectedIds(new Set(grades.map((g) => g.gradeLevelId)));
    }
  }, [grades]);

  const handleToggle = useCallback((gradeLevelId: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(gradeLevelId)) {
        next.delete(gradeLevelId);
      } else {
        next.add(gradeLevelId);
      }
      setChanged(true);
      return next;
    });
  }, []);

  const handleSave = () => {
    updateGrades.mutate(
      { programId, data: { gradeLevelIds: Array.from(selectedIds) } },
      { onSuccess: () => setChanged(false) },
    );
  };

  if (loadingLevels || gradesLoading) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} variant="rounded" height={48} />
        ))}
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Paper sx={{ p: 3, borderRadius: 2 }}>
        <Typography variant="h6" sx={{ fontWeight: 600, mb: 2 }}>
          Выберите классы для программы «{program.title}»
        </Typography>
        <Stack spacing={1}>
          {gradeLevels.map((gl) => (
            <FormControlLabel
              key={gl.id}
              control={
                <Checkbox
                  checked={selectedIds.has(gl.id)}
                  onChange={() => handleToggle(gl.id)}
                />
              }
              label={`${gl.level} — ${gl.name}`}
            />
          ))}
        </Stack>
        {grades && grades.length > 0 && (
          <Alert severity="info" sx={{ mt: 2 }}>
            Выбрано классов: {grades.length}
          </Alert>
        )}
        <Box sx={{ mt: 2, display: 'flex', gap: 1 }}>
          <Button
            variant="contained"
            onClick={handleSave}
            disabled={!changed || updateGrades.isPending}
          >
            Сохранить
          </Button>
        </Box>
      </Paper>
    </Box>
  );
};

export default ProgramGradesTab;
