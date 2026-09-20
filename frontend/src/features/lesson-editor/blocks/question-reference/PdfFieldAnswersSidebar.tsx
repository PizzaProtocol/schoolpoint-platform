import { useState } from 'react';
import { Box, Button, Checkbox, Collapse, Divider, FormControlLabel, IconButton, TextField, Typography } from '@mui/material';
import { Close as CloseIcon, DeleteOutline as DeleteIcon, ExpandMore as ExpandMoreIcon, ExpandLess as ExpandLessIcon } from '@mui/icons-material';
import type { PdfExerciseField } from '../../../pdf-form/model/types';

interface PdfFieldAnswersSidebarProps {
  field: PdfExerciseField | null;
  fieldIndex: number;
  onClose: () => void;
  onDeleteField: (fieldId: string) => void;
  onAnswersChange: (fieldId: string, answers: string[]) => void;
  onSettingsChange: (fieldId: string, patch: { caseSensitive?: boolean; exactMatch?: boolean }) => void;
}

export function PdfFieldAnswersSidebar({
  field,
  fieldIndex,
  onClose,
  onDeleteField,
  onAnswersChange,
  onSettingsChange,
}: PdfFieldAnswersSidebarProps): React.ReactNode {
  const [settingsOpen, setSettingsOpen] = useState(false);

  if (!field) return null;

  const answers = field.correctAnswers ?? [];
  const caseSensitive = field.caseSensitive ?? false;
  const exactMatch = field.exactMatch ?? false;

  const updateAnswers = (next: string[]) => {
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
      {/* Header — dark compact */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 2, py: 1.5, bgcolor: '#0f172a', color: '#fff' }}>
        <Box>
          <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.7)', letterSpacing: 0.8, fontWeight: 600, lineHeight: 1 }}>
            ОТВЕТ И ОБЪЯСНЕНИЕ
          </Typography>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, mt: 0.25, color: '#fff', lineHeight: 1.2 }}>
            ПРАВИЛЬНЫЕ ОТВЕТЫ ПО ПОЛЯМ
          </Typography>
        </Box>
        <IconButton size="small" onClick={onClose} aria-label="Закрыть панель" sx={{ color: 'rgba(255,255,255,0.8)', '&:hover': { color: '#fff', bgcolor: 'rgba(255,255,255,0.1)' } }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>

      <Box sx={{ flex: 1, overflowY: 'auto', p: 2 }}>
        {/* Active field card header */}
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
            #{fieldIndex + 1} {field.name ? field.name : 'Поле'}
          </Typography>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <IconButton size="small" onClick={() => onDeleteField(field.id)} aria-label="Удалить поле" sx={{ color: 'text.secondary', '&:hover': { color: 'error.main', bgcolor: 'error.lighter' } }}>
              <DeleteIcon fontSize="small" />
            </IconButton>
            <IconButton size="small" onClick={onClose} aria-label="Снять выделение">
              <CloseIcon fontSize="small" />
            </IconButton>
          </Box>
        </Box>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
          {answers.length === 0 && (
            <Typography variant="body2" color="text.secondary">
              Нет вариантов ответа. Добавьте хотя бы один.
            </Typography>
          )}
          {answers.map((value, i) => (
            <Box key={i} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography variant="body2" sx={{ minWidth: 20, color: 'text.secondary' }}>
                {i + 1}.
              </Typography>
              <TextField
                size="small"
                fullWidth
                value={value}
                placeholder="Введите правильный ответ"
                onChange={(e) => {
                  const next = [...answers];
                  next[i] = e.target.value;
                  updateAnswers(next);
                }}
                sx={{ flex: 1 }}
                inputProps={{ 'aria-label': `Вариант ${i + 1}` }}
              />
              <IconButton
                size="small"
                onClick={() => {
                  const next = answers.filter((_, idx) => idx !== i);
                  updateAnswers(next);
                }}
                aria-label={`Удалить вариант ${i + 1}`}
              >
                <CloseIcon fontSize="inherit" />
              </IconButton>
            </Box>
          ))}
        </Box>

        <Button variant="text" size="small" onClick={() => updateAnswers([...answers, ''])} sx={{ mt: 1.5, textTransform: 'none' }}>
          + Добавить вариант ответа
        </Button>

        <Divider sx={{ my: 2 }} />

        <Box
          onClick={() => setSettingsOpen((v) => !v)}
          sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', py: 0.5 }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSettingsOpen((v) => !v); } }}
          aria-expanded={settingsOpen}
        >
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
            Настройки
          </Typography>
          {settingsOpen ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
        </Box>
        <Collapse in={settingsOpen}>
          <Box sx={{ pt: 1, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
            <FormControlLabel
              control={<Checkbox checked={caseSensitive} onChange={(e) => onSettingsChange(field.id, { caseSensitive: e.target.checked })} size="small" />}
              label={<Typography variant="body2">Учитывать регистр</Typography>}
            />
            <FormControlLabel
              control={<Checkbox checked={exactMatch} onChange={(e) => onSettingsChange(field.id, { exactMatch: e.target.checked })} size="small" />}
              label={<Typography variant="body2">Точное совпадение</Typography>}
            />
          </Box>
        </Collapse>
      </Box>
    </Box>
  );
}
