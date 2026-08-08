import {
  Box, Button, Dialog, DialogTitle, DialogContent, DialogActions, TextField,
} from '@mui/material';

interface LessonDialogProps {
  open: boolean;
  title: string;
  codeValue: string;
  titleValue: string;
  descriptionValue: string;
  minutesValue: string;
  sortOrderValue: number;
  isPending: boolean;
  onTitleChange: (v: string) => void;
  onCodeChange: (v: string) => void;
  onDescriptionChange: (v: string) => void;
  onMinutesChange: (v: string) => void;
  onSortOrderChange: (v: number) => void;
  onSave: () => void;
  onClose: () => void;
}

/**
 * Модальное окно создания/редактирования урока. Чистая форма, без бизнес-логики.
 */
export const LessonDialog: React.FC<LessonDialogProps> = ({
  open, title, codeValue, titleValue, descriptionValue, minutesValue, sortOrderValue,
  isPending,
  onTitleChange, onCodeChange, onDescriptionChange, onMinutesChange, onSortOrderChange,
  onSave, onClose,
}) => (
  <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
    <DialogTitle sx={{ fontWeight: 600 }}>{title}</DialogTitle>
    <DialogContent>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
        <TextField label="Название" value={titleValue} onChange={(e) => onTitleChange(e.target.value)} fullWidth required />
        <TextField label="Код" value={codeValue} onChange={(e) => onCodeChange(e.target.value)} fullWidth required helperText="Уникальный код урока" />
        <TextField label="Описание" value={descriptionValue} onChange={(e) => onDescriptionChange(e.target.value)} fullWidth multiline rows={3} />
        <TextField label="Длительность (минуты)" type="number" value={minutesValue} onChange={(e) => onMinutesChange(e.target.value)} fullWidth />
        <TextField label="Порядок сортировки" type="number" value={sortOrderValue} onChange={(e) => onSortOrderChange(Number(e.target.value))} fullWidth />
      </Box>
    </DialogContent>
    <DialogActions sx={{ px: 3, pb: 2 }}>
      <Button onClick={onClose} disabled={isPending}>Отмена</Button>
      <Button variant="contained" onClick={onSave} disabled={isPending || !titleValue || !codeValue}>
        Сохранить
      </Button>
    </DialogActions>
  </Dialog>
);

export default LessonDialog;