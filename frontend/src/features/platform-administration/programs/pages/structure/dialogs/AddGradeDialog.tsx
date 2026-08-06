import { useState, useEffect } from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, MenuItem, TextField } from '@mui/material';
import type { GradeLevel } from '../../../../../reference/grade-levels/types/gradeLevel';

interface AddGradeDialogProps {
  open: boolean;
  availableGrades: GradeLevel[];
  isPending: boolean;
  onAdd: (gradeLevelId: number) => void;
  onClose: () => void;
}

export const AddGradeDialog: React.FC<AddGradeDialogProps> = ({
  open,
  availableGrades,
  isPending,
  onAdd,
  onClose,
}) => {
  const [selectedId, setSelectedId] = useState<number | ''>('');

  useEffect(() => {
    if (open) setSelectedId('');
  }, [open]);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>Добавить класс</DialogTitle>
      <DialogContent>
        <TextField
          select
          fullWidth
          size="small"
          label="Класс"
          value={selectedId}
          onChange={(e) => setSelectedId(Number(e.target.value))}
          sx={{ mt: 1 }}
        >
          {availableGrades.map((g) => (
            <MenuItem key={g.id} value={g.id}>
              {g.name}{g.level != null ? ` (${g.level})` : ''}
            </MenuItem>
          ))}
        </TextField>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Отмена</Button>
        <Button
          variant="contained"
          disabled={selectedId === '' || isPending}
          onClick={() => {
            if (selectedId !== '') onAdd(selectedId as number);
          }}
        >
          Добавить
        </Button>
      </DialogActions>
    </Dialog>
  );
};
