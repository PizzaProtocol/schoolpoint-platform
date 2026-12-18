import { Box, Button, Checkbox, Divider, FormControlLabel, IconButton, MenuItem, TextField, Typography } from '@mui/material';
import { Close as CloseIcon, DeleteOutline as DeleteIcon } from '@mui/icons-material';
import type { PdfExerciseField, PdfExerciseFieldType } from '../../../pdf-form/model/types';
import { getPdfFieldTypeLabel } from '../../../pdf-form/model/pdfFieldDisplay';

interface PdfFieldAnswersSidebarProps {
  field: PdfExerciseField | null;
  fieldIndex: number;
  onClose: () => void;
  onDeleteField: (fieldId: string) => void;
  onAnswersChange: (fieldId: string, answers: string[]) => void;
  onSettingsChange: (fieldId: string, patch: { caseSensitive?: boolean; exactMatch?: boolean }) => void;
  /** Switch field variant (TEXT ⇄ CHECKBOX ⇄ TRUE_FALSE). Optional: surfaces without type editing omit it. */
  onTypeChange?: (fieldId: string, type: PdfExerciseFieldType) => void;
}

const FIELD_TYPE_OPTIONS: PdfExerciseFieldType[] = ['TEXT', 'CHECKBOX', 'TRUE_FALSE'];

export function PdfFieldAnswersSidebar({
  field,
  fieldIndex,
  onClose,
  onDeleteField,
  onAnswersChange,
  onSettingsChange,
  onTypeChange,
}: PdfFieldAnswersSidebarProps): React.ReactNode {
  if (!field) return null;

  const answers = field.correctAnswers ?? [];
  const correctAnswer = answers[0] ?? '';
  const acceptedAnswers = answers.slice(1);
  const caseSensitive = field.caseSensitive ?? false;

  const updateCorrectAnswer = (value: string) => {
    const next = [...answers];
    if (next.length === 0) next.push(value);
    else next[0] = value;
    onAnswersChange(field.id, next);
  };

  const updateAcceptedAt = (idx: number, value: string) => {
    const next = [...answers];
    if (next.length === 0) next.push('');
    // idx is for accepted list, actual index is idx+1
    next[idx + 1] = value;
    onAnswersChange(field.id, next);
  };

  const addAccepted = () => {
    if (acceptedAnswers.length > 0 && acceptedAnswers[acceptedAnswers.length - 1].trim() === '') return;
    const next = [...answers];
    if (next.length === 0) next.push('');
    next.push('');
    onAnswersChange(field.id, next);
  };

  const removeAcceptedAt = (idx: number) => {
    const next = answers.filter((_, i) => i !== idx + 1);
    onAnswersChange(field.id, next);
  };

  return (
    <Box
      data-testid="pdf-field-answers-sidebar"
      sx={{
        width: 380,
        minWidth: 380,
        maxWidth: 380,
        flexShrink: 0,
        height: '100%',
        bgcolor: 'background.paper',
        borderLeft: '1px solid',
        borderColor: 'divider',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 2, py: 1.5, bgcolor: '#0f172a', color: '#fff' }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#fff' }}>
          Настройки поля
        </Typography>
        <IconButton size="small" onClick={onClose} aria-label="Закрыть панель" sx={{ color: 'rgba(255,255,255,0.8)', '&:hover': { color: '#fff', bgcolor: 'rgba(255,255,255,0.1)' } }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>

      <Box className="panel-scroll" sx={{ flex: 1, overflowY: 'auto', p: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
            #{fieldIndex + 1} {field.name ? field.name : 'Поле'}
          </Typography>
          <IconButton size="small" onClick={() => onDeleteField(field.id)} aria-label="Удалить поле" sx={{ color: 'text.secondary', '&:hover': { color: 'error.main' } }}>
            <DeleteIcon fontSize="small" />
          </IconButton>
        </Box>

        <Box>
          <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 0.5 }}>
            Тип поля
          </Typography>
          {onTypeChange ? (
            <TextField
              size="small"
              fullWidth
              select
              value={field.type}
              onChange={(e) => onTypeChange(field.id, e.target.value as PdfExerciseFieldType)}
              inputProps={{ 'aria-label': 'Тип поля' }}
            >
              {FIELD_TYPE_OPTIONS.map((t) => (
                <MenuItem key={t} value={t}>{getPdfFieldTypeLabel(t)}</MenuItem>
              ))}
            </TextField>
          ) : (
            <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.85rem' }}>
              {getPdfFieldTypeLabel(field.type)}
            </Typography>
          )}
        </Box>

        <Box>
          <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 0.5 }}>
            Поле ответа
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.85rem' }}>
            {field.name}
          </Typography>
        </Box>

        <Box>
          <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 0.5 }}>
            Правильный ответ
          </Typography>
          <TextField
            size="small"
            fullWidth
            value={correctAnswer}
            placeholder="Введите правильный ответ"
            onChange={(e) => updateCorrectAnswer(e.target.value)}
            inputProps={{ 'aria-label': 'Правильный ответ' }}
          />
          {field.type === 'TRUE_FALSE' && (
            <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
              {(['T', 'F'] as const).map((v) => (
                <Button
                  key={v}
                  size="small"
                  variant={correctAnswer.trim().toUpperCase() === v ? 'contained' : 'outlined'}
                  onClick={() => updateCorrectAnswer(v)}
                  aria-label={`Эталон ${v}`}
                  sx={{
                    flex: 1,
                    fontWeight: 800,
                    textTransform: 'none',
                    ...(correctAnswer.trim().toUpperCase() !== v && {
                      color: v === 'T' ? '#16a34a' : '#ea580c',
                      borderColor: v === 'T' ? '#16a34a' : '#ea580c',
                    }),
                  }}
                >
                  {v === 'T' ? 'T — верно' : 'F — неверно'}
                </Button>
              ))}
            </Box>
          )}
        </Box>

        <Box>
          <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 0.5 }}>
            Допустимые варианты
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {acceptedAnswers.map((value, i) => (
              <Box key={i} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <TextField
                  size="small"
                  fullWidth
                  value={value}
                  placeholder="Вариант"
                  onChange={(e) => updateAcceptedAt(i, e.target.value)}
                  inputProps={{ 'aria-label': `Допустимый вариант ${i + 1}` }}
                />
                <IconButton size="small" onClick={() => removeAcceptedAt(i)} aria-label={`Удалить вариант ${i + 1}`}>
                  <CloseIcon fontSize="inherit" />
                </IconButton>
              </Box>
            ))}
            {acceptedAnswers.length === 0 && (
              <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.85rem' }}>
                Нет дополнительных вариантов
              </Typography>
            )}
          </Box>
          <Button variant="text" size="small" onClick={addAccepted} sx={{ mt: 1, textTransform: 'none' }}>
            + Добавить вариант
          </Button>
        </Box>

        <Divider />

        <FormControlLabel
          control={<Checkbox checked={caseSensitive} onChange={(e) => onSettingsChange(field.id, { caseSensitive: e.target.checked })} size="small" />}
          label={<Typography variant="body2">Учитывать регистр</Typography>}
        />

        <Button
          variant="outlined"
          color="error"
          onClick={() => onDeleteField(field.id)}
          startIcon={<DeleteIcon />}
          sx={{ mt: 'auto', textTransform: 'none' }}
        >
          Удалить поле
        </Button>
      </Box>
    </Box>
  );
}
