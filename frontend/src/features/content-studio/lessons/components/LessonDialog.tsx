import {
  Box, Button, Dialog, DialogTitle, DialogContent, DialogActions, TextField,
} from '@mui/material';

interface LessonDialogProps {
  open: boolean;
  title: string;
  titleValue: string;
  descriptionValue: string;
  minutesValue: string;
  isPending: boolean;
  onTitleChange: (v: string) => void;
  onDescriptionChange: (v: string) => void;
  onMinutesChange: (v: string) => void;
  onSave: () => void;
  onClose: () => void;
}

/**
 * Модальное окно редактирования метаданных урока (Title/Description/Minutes).
 * Создание уроков через эту форму не выполняется — Draft-first создание живёт
 * в LessonSection (POST без тела → редактор). code/sortOrder/status управляются
 * backend'ом и здесь не редактируются.
 */
export const LessonDialog: React.FC<LessonDialogProps> = ({
  open, title, titleValue, descriptionValue, minutesValue, isPending,
  onTitleChange, onDescriptionChange, onMinutesChange, onSave, onClose,
}) => (
  <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
    <DialogTitle sx={{ fontWeight: 600 }}>{title}</DialogTitle>
    <DialogContent>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
        <TextField label="Название" value={titleValue} onChange={(e) => onTitleChange(e.target.value)} fullWidth />
        <TextField label="Описание" value={descriptionValue} onChange={(e) => onDescriptionChange(e.target.value)} fullWidth multiline rows={3} />
        <TextField label="Длительность (минуты)" type="number" value={minutesValue} onChange={(e) => onMinutesChange(e.target.value)} fullWidth />
      </Box>
    </DialogContent>
    <DialogActions sx={{ px: 3, pb: 2 }}>
      <Button onClick={onClose} disabled={isPending}>Отмена</Button>
      <Button variant="contained" onClick={onSave} disabled={isPending || !titleValue.trim()}>
        Сохранить
      </Button>
    </DialogActions>
  </Dialog>
);

export default LessonDialog;