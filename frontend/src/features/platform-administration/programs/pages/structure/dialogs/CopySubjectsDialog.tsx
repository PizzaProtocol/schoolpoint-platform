import { useState, useEffect } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button,
  TextField, MenuItem, Checkbox, FormControlLabel, Box, Typography, CircularProgress,
} from '@mui/material';
import type { ProgramGradeStructure } from '../../../types/Program';

interface CopySubjectsDialogProps {
  open: boolean;
  grades: ProgramGradeStructure[];
  isPending: boolean;
  onCopy: (sourceGradeLevelId: number, targetGradeLevelIds: number[]) => void;
  onClose: () => void;
}

export const CopySubjectsDialog: React.FC<CopySubjectsDialogProps> = ({
  open,
  grades,
  isPending,
  onCopy,
  onClose,
}) => {
  const [sourceId, setSourceId] = useState<number | ''>('');
  const [targets, setTargets] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (open) {
      setSourceId('');
      setTargets(new Set());
    }
  }, [open]);

  const targetGrades = sourceId !== ''
    ? grades.filter((g) => g.gradeLevelId !== sourceId)
    : [];

  const handleToggleTarget = (gradeLevelId: number) => {
    setTargets((prev) => {
      const next = new Set(prev);
      if (next.has(gradeLevelId)) {
        next.delete(gradeLevelId);
      } else {
        next.add(gradeLevelId);
      }
      return next;
    });
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>Копировать предметы</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
          <TextField
            select
            fullWidth
            size="small"
            label="Источник"
            value={sourceId}
            onChange={(e) => {
              setSourceId(Number(e.target.value));
              setTargets(new Set());
            }}
          >
            {grades.map((g) => (
              <MenuItem key={g.gradeLevelId} value={g.gradeLevelId}>
                {g.gradeLevel} класс — {g.gradeLevelName} ({g.subjects.length} предметов)
              </MenuItem>
            ))}
          </TextField>

          {sourceId !== '' && (
            <>
              <Typography variant="subtitle2" color="text.secondary">
                Получатели
              </Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, maxHeight: 240, overflow: 'auto' }}>
                {targetGrades.map((g) => (
                  <FormControlLabel
                    key={g.gradeLevelId}
                    control={
                      <Checkbox
                        checked={targets.has(g.gradeLevelId)}
                        onChange={() => handleToggleTarget(g.gradeLevelId)}
                        size="small"
                      />
                    }
                    label={`${g.gradeLevel} класс — ${g.gradeLevelName}`}
                    sx={{ mx: 0 }}
                  />
                ))}
              </Box>
            </>
          )}
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Отмена</Button>
        <Button
          variant="contained"
          disabled={sourceId === '' || targets.size === 0 || isPending}
          onClick={() => onCopy(sourceId as number, Array.from(targets))}
        >
          {isPending ? <CircularProgress size={20} /> : 'Копировать'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
