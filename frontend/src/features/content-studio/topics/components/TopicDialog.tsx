import {
  Alert, Box, Button, Dialog, DialogTitle, DialogContent, DialogActions, TextField, FormHelperText,
} from '@mui/material';

interface TopicDialogProps {
  open: boolean;
  title: string;
  titleValue: string;
  descriptionValue: string;
  sortOrderValue: string;
  estimatedHoursValue: string;
  targetLessonsCountValue: string;
  isPending: boolean;
  sortOrderError?: string | null;
  targetLessonsCountError?: string | null;
  formError?: string | null;
  onTitleChange: (v: string) => void;
  onDescriptionChange: (v: string) => void;
  onSortOrderChange: (v: string) => void;
  onEstimatedHoursChange: (v: string) => void;
  onTargetLessonsCountChange: (v: string) => void;
  onResetTargetLessonsCount: () => void;
  onSave: () => void;
  onClose: () => void;
}

/**
 * Модальное окно создания/редактирования темы. Переиспользуется на
 * Topics List и Topic Details — форма, никакой бизнес-логики.
 */
export const TopicDialog: React.FC<TopicDialogProps> = ({
  open, title, titleValue, descriptionValue,
  sortOrderValue, estimatedHoursValue, targetLessonsCountValue, isPending,
  sortOrderError, targetLessonsCountError, formError,
  onTitleChange, onDescriptionChange,
  onSortOrderChange, onEstimatedHoursChange,
  onTargetLessonsCountChange, onResetTargetLessonsCount,
  onSave, onClose,
}) => (
  <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
    <DialogTitle sx={{ fontWeight: 600 }}>{title}</DialogTitle>
    <DialogContent>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
        {formError && (
          <Alert severity="error">{formError}</Alert>
        )}
        <TextField label="Название" value={titleValue} onChange={(e) => onTitleChange(e.target.value)} fullWidth required />
        <TextField label="Описание" value={descriptionValue} onChange={(e) => onDescriptionChange(e.target.value)} fullWidth multiline rows={3} />
        <Box>
          <TextField
            label="Порядок сортировки"
            type="text"
            inputMode="numeric"
            value={sortOrderValue}
            onChange={(e) => onSortOrderChange(e.target.value)}
            fullWidth
            error={!!sortOrderError}
            inputProps={{ pattern: "[0-9]*" }}
            sx={sortOrderError ? { '& .MuiOutlinedInput-notchedOutline': { borderColor: 'error.main' } } : undefined}
          />
          {sortOrderError && (
            <FormHelperText error sx={{ ml: 1.5 }}>{sortOrderError}</FormHelperText>
          )}
        </Box>
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
            <TextField
              label="Целевое количество уроков"
              type="text"
              inputMode="numeric"
              value={targetLessonsCountValue}
              onChange={(e) => onTargetLessonsCountChange(e.target.value)}
              fullWidth
              error={!!targetLessonsCountError}
              helperText={
                targetLessonsCountError
                ?? 'От 1 до 50. Пустое значение — по умолчанию.'
              }
              inputProps={{ 'data-testid': 'topic-target-lessons-count-input' }}
            />
            <Button
              variant="outlined"
              size="small"
              onClick={onResetTargetLessonsCount}
              disabled={isPending}
              sx={{ mt: 1, whiteSpace: 'nowrap' }}
            >
              Сбросить
            </Button>
          </Box>
        </Box>
        <TextField
          label="Оценочное время (часы)"
          type="text"
          inputMode="numeric"
          value={estimatedHoursValue}
          onChange={(e) => onEstimatedHoursChange(e.target.value)}
          fullWidth
          inputProps={{ min: 0, step: 1, pattern: "[0-9]*" }}
        />
      </Box>
    </DialogContent>
    <DialogActions sx={{ px: 3, pb: 2 }}>
      <Button onClick={onClose} disabled={isPending}>Отмена</Button>
      <Button variant="contained" onClick={onSave} disabled={isPending || !titleValue}>
        Сохранить
      </Button>
    </DialogActions>
  </Dialog>
);

export default TopicDialog;
