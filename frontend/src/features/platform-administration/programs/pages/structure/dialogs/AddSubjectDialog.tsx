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
  console.log('[AddSubjectDialog] render', {
    open,
    gradeLevel: grade?.gradeLevel,
    allSubjectsCount: allSubjects.length,
  });

  const [selectedSubject, setSelectedSubject] = useState<SubjectOption | null>(null);

  useEffect(() => {
    if (open) {
      console.log('[AddSubjectDialog] opened', {
        grade: grade
          ? {
              gradeLevelId: grade.gradeLevelId,
              gradeLevel: grade.gradeLevel,
              subjectsCount: grade.subjects.length,
            }
          : null,
      });
      setSelectedSubject(null);
    }
  }, [open, grade]);

  console.group('[AddSubjectDialog] Catalog');
  console.log('referenceSubjects:', allSubjects);
  console.log(
    allSubjects.map((s) => ({
      id: s.id,
      name: s.name,
      active: (s as SubjectOption & { active?: boolean }).active,
    })),
  );
  console.groupEnd();

  console.group('[AddSubjectDialog] Selected grade');
  console.log('selectedGrade:', grade);
  console.log(
    grade ? grade.subjects.map((s) => ({ id: s.subjectId, name: s.subjectName })) : null,
  );
  console.groupEnd();

  const availableSubjects = useMemo(() => {
    if (!grade) return [];
    const existing = new Set(grade.subjects.map((s) => s.subjectId));
    return allSubjects.filter((s) => !existing.has(s.id));
  }, [allSubjects, grade]);

  console.group('[AddSubjectDialog] Available');
  console.log('availableSubjects:', availableSubjects.map((s) => ({ id: s.id, name: s.name })));
  console.groupEnd();

  if (availableSubjects.length === 0 && grade) {
    console.group('[AddSubjectDialog] Exclusion reasons (empty list)');
    const existingIds = new Set(grade.subjects.map((s) => s.subjectId));
    allSubjects.forEach((subject) => {
      console.log({
        subject: subject.name,
        active: (subject as SubjectOption & { active?: boolean }).active,
        alreadyAdded: existingIds.has(subject.id),
      });
    });
    console.groupEnd();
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
