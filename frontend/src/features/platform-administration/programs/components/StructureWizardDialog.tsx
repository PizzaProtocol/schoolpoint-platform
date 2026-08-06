import { useEffect, useMemo, useState } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, Checkbox, FormControlLabel, Box, Chip, Stack, Typography, Alert, CircularProgress, Divider,
} from '@mui/material';
import { gradeLevelService } from '@/features/reference/grade-levels/api/gradeLevelService';
import { subjectsApi } from '../api/subjects.api';
import { useGenerateStructure } from '../hooks/useProgramStructure';
import type { GradeLevel } from '@/features/reference/grade-levels/types/gradeLevel';
import type { GenerateStructureResponse } from '../types/Program';

interface StructureWizardDialogProps {
  open: boolean;
  programId: number;
  programTitle: string;
  onClose: () => void;
}

const GRADE_RANGES: { id: string; label: string; levels: number[] }[] = [
  { id: 'primary', label: 'Начальная школа (1–4 класс)', levels: [1, 2, 3, 4] },
  { id: 'middle', label: 'Основная школа (5–9 класс)', levels: [5, 6, 7, 8, 9] },
  { id: 'high', label: 'Средняя школа (10–11 класс)', levels: [10, 11] },
];

export const StructureWizardDialog: React.FC<StructureWizardDialogProps> = ({
  open, programId, programTitle, onClose,
}) => {
  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([]);
  const [subjects, setSubjects] = useState<{ id: number; name: string }[]>([]);
  const [selectedRangeIds, setSelectedRangeIds] = useState<Set<string>>(new Set());
  const [customGradeIds, setCustomGradeIds] = useState<Set<number>>(new Set());
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<Set<number>>(new Set());
  const [result, setResult] = useState<GenerateStructureResponse | null>(null);
  const generate = useGenerateStructure();

  useEffect(() => {
    if (open) {
      gradeLevelService.getAll().then((levels) =>
        setGradeLevels(levels.filter((g) => g.isActive).sort((a, b) => a.sortOrder - b.sortOrder)),
      );
      subjectsApi.listAll().then(setSubjects);
      setSelectedRangeIds(new Set());
      setCustomGradeIds(new Set());
      setSelectedSubjectIds(new Set());
      setResult(null);
    }
  }, [open]);

  const rangeGradeIds = useMemo(() => {
    const ids: number[] = [];
    for (const range of GRADE_RANGES) {
      if (!selectedRangeIds.has(range.id)) continue;
      for (const level of range.levels) {
        const match = gradeLevels.find((g) => g.level === level);
        if (match) ids.push(match.id);
      }
    }
    return ids;
  }, [gradeLevels, selectedRangeIds]);

  const selectedGradeIds = useMemo(() => {
    const set = new Set<number>(rangeGradeIds);
    customGradeIds.forEach((id) => set.add(id));
    return Array.from(set);
  }, [rangeGradeIds, customGradeIds]);

  const selectedGrades = useMemo(
    () => gradeLevels.filter((g) => selectedGradeIds.includes(g.id)),
    [gradeLevels, selectedGradeIds],
  );

  const handleGenerate = () => {
    if (selectedGradeIds.length === 0 || selectedSubjectIds.size === 0) return;
    generate.mutate(
      {
        programId,
        data: {
          gradeLevelIds: selectedGradeIds,
          subjectIds: Array.from(selectedSubjectIds),
        },
      },
      { onSuccess: (res) => setResult(res) },
    );
  };

  const toggleGrade = (id: number) => {
    setCustomGradeIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSubject = (id: number) => {
    setSelectedSubjectIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>Создать структуру программы</DialogTitle>
      <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Typography variant="body2" color="text.secondary">
          Программа: <strong>{programTitle}</strong>
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Будут созданы назначения «класс × предмет» и учебные планы для каждого сочетания.
          Уже существующие сочетания будут пропущены.
        </Typography>

        <Divider />

        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          1. Классы
        </Typography>
        <Stack spacing={0.5}>
          {GRADE_RANGES.map((range) => (
            <FormControlLabel
              key={range.id}
              control={
                <Checkbox
                  size="small"
                  checked={selectedRangeIds.has(range.id)}
                  onChange={() => {
                    setSelectedRangeIds((prev) => {
                      const next = new Set(prev);
                      if (next.has(range.id)) next.delete(range.id);
                      else next.add(range.id);
                      return next;
                    });
                  }}
                />
              }
              label={range.label}
            />
          ))}
        </Stack>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          {gradeLevels.map((g) => (
            <Chip
              key={g.id}
              label={`${g.name}${g.level != null ? ` (${g.level})` : ''}`}
              size="small"
              color={selectedGradeIds.includes(g.id) ? 'primary' : 'default'}
              variant={selectedGradeIds.includes(g.id) ? 'filled' : 'outlined'}
              onClick={() => toggleGrade(g.id)}
            />
          ))}
        </Box>

        <Divider />

        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          2. Предметы
        </Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          {subjects.map((s) => (
            <Chip
              key={s.id}
              label={s.name}
              size="small"
              color={selectedSubjectIds.has(s.id) ? 'primary' : 'default'}
              variant={selectedSubjectIds.has(s.id) ? 'filled' : 'outlined'}
              onClick={() => toggleSubject(s.id)}
            />
          ))}
        </Box>

        {selectedGrades.length > 0 && (
          <Alert severity="info" sx={{ borderRadius: 1.5 }}>
            Выбрано классов: {selectedGrades.length}, предметов: {selectedSubjectIds.size}
          </Alert>
        )}

        {result && (
          <Alert severity="success" sx={{ borderRadius: 1.5 }}>
            Создано назначений: {result.createdGradeSubjects}, учебных планов: {result.createdCurricula}.
            Пропущено уже существующих: {result.skippedExisting}.
          </Alert>
        )}

        {generate.isError && (
          <Alert severity="error" sx={{ borderRadius: 1.5 }}>
            Не удалось создать структуру. Попробуйте ещё раз.
          </Alert>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Закрыть</Button>
        <Button
          variant="contained"
          onClick={handleGenerate}
          disabled={selectedGradeIds.length === 0 || selectedSubjectIds.size === 0 || generate.isPending}
          startIcon={generate.isPending ? <CircularProgress size={16} color="inherit" /> : undefined}
        >
          {generate.isPending ? 'Создание...' : 'Создать структуру'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
