import { useState, useEffect } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, TextField, MenuItem, Box, CircularProgress, Chip, Stack, FormControl, InputLabel, Select,
} from '@mui/material';
import { subjectsApi } from '../api/subjects.api';
import { useAddProgramSubject } from '../hooks/useProgramSubjects';
import type { GradeOption } from '../api/grades.api';
import { gradesApi } from '../api/grades.api';

interface ProgramSubjectDialogProps {
  open: boolean;
  programId: number;
  gradeLevelIds: number[];
  onClose: () => void;
  onSuccess: () => void;
}

interface SubjectOption {
  id: number;
  name: string;
}

export const ProgramSubjectDialog: React.FC<ProgramSubjectDialogProps> = ({
  open, programId, gradeLevelIds, onClose, onSuccess,
}) => {
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState<number | ''>('');
  const [selectedGrades, setSelectedGrades] = useState<number[]>([]);
  const addSubject = useAddProgramSubject();

  useEffect(() => {
    if (open) {
      subjectsApi.listAll().then(setSubjects);
      setSelectedGrades(gradeLevelIds);
    }
  }, [open, gradeLevelIds]);

  const handleAdd = () => {
    if (!selectedSubjectId || selectedGrades.length === 0) return;
    addSubject.mutate(
      {
        programId,
        data: {
          subjectId: selectedSubjectId as number,
          gradeLevelIds: selectedGrades,
        },
      },
      { onSuccess },
    );
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>Добавить предмет</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
          <FormControl fullWidth>
            <InputLabel>Предмет</InputLabel>
            <Select
              value={selectedSubjectId}
              label="Предмет"
              onChange={(e) => setSelectedSubjectId(e.target.value as number)}
            >
              {subjects.map((s) => (
                <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <Stack spacing={1}>
            <InputLabel>Классы программы</InputLabel>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              {gradeLevelIds.map((id) => (
                <Chip
                  key={id}
                  label={`${id} класс`}
                  color={selectedGrades.includes(id) ? 'primary' : 'default'}
                  variant={selectedGrades.includes(id) ? 'filled' : 'outlined'}
                  onClick={() => {
                    setSelectedGrades((prev) =>
                      prev.includes(id) ? prev.filter((g) => g !== id) : [...prev, id],
                    );
                  }}
                />
              ))}
            </Box>
          </Stack>
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Отмена</Button>
        <Button
          variant="contained"
          onClick={handleAdd}
          disabled={!selectedSubjectId || selectedGrades.length === 0 || addSubject.isPending}
        >
          {addSubject.isPending ? <CircularProgress size={20} color="inherit" /> : 'Добавить'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
