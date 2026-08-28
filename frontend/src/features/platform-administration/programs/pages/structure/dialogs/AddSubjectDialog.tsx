import { useState, useEffect, useMemo } from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, Autocomplete, TextField, Box } from '@mui/material';
import { Search as SearchIcon } from '@mui/icons-material';
import type { ProgramGradeStructure } from '../../../types/Program';

interface SubjectOption {
  id: number;
  name: string;
}

interface AddSubjectDialogProps {
  open: boolean;
  grade: ProgramGradeStructure | null;
  allSubjects: SubjectOption[];
  isPending: boolean;
  onAdd: (subjectId: number) => void;
  onClose: () => void;
}

export const AddSubjectDialog: React.FC<AddSubjectDialogProps> = ({
  open,
  grade,
  allSubjects,
  isPending,
  onAdd,
  onClose,
}) => {

  const [selectedSubject, setSelectedSubject] = useState<SubjectOption | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedSubject(null);
    }
  }, [open, grade]);



  const availableSubjects = useMemo(() => {
    if (!grade) return [];
    const existing = new Set(grade.subjects.map((s) => s.subjectId));
    return allSubjects.filter((s) => !existing.has(s.id));
  }, [allSubjects, grade]);


  if (availableSubjects.length === 0 && grade) {
    const existingIds = new Set(grade.subjects.map((s) => s.subjectId));
    allSubjects.forEach((subject) => {
    });
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>
        Добавить предмет — {grade?.gradeLevel} класс
      </DialogTitle>
      <DialogContent>
        <Autocomplete
          value={selectedSubject}
          onChange={(_, newValue) => setSelectedSubject(newValue)}
          options={availableSubjects}
          getOptionLabel={(option) => option.name}
          isOptionEqualToValue={(option, value) => option.id === value.id}
          renderInput={(params) => (
            <TextField
              {...params}
              size="small"
              label="Предмет"
              placeholder="Поиск предмета..."
              sx={{ mt: 1 }}
              slotProps={{
                input: {
                  ...params.InputProps,
                  startAdornment: (
                    <Box sx={{ color: 'text.disabled', mr: 0.5, display: 'flex', alignItems: 'center' }}>
                      <SearchIcon fontSize="small" />
                    </Box>
                  ),
                },
              }}
            />
          )}
          noOptionsText={availableSubjects.length === 0 ? 'Все предметы уже добавлены' : 'Ничего не найдено'}
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Отмена</Button>
        <Button
          variant="contained"
          disabled={!selectedSubject || isPending}
          onClick={() => {
            if (selectedSubject) onAdd(selectedSubject.id);
          }}
        >
          Добавить
        </Button>
      </DialogActions>
    </Dialog>
  );
};
