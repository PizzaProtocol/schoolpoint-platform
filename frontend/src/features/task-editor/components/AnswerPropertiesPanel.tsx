import type { ReactNode } from 'react';
import {
  Box,
  Checkbox,
  FormControlLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useTaskEditorStore } from '../model/editorStore';
import type { InputType } from '../../content-studio/questions/types/Question';

const INPUT_TYPE_OPTIONS: { value: InputType; label: string }[] = [
  { value: 'TEXT', label: 'Текст' },
  { value: 'NUMBER', label: 'Число' },
  { value: 'DECIMAL', label: 'Десятичное число' },
];

export function AnswerPropertiesPanel(): ReactNode {
  const selectedAnswerId = useTaskEditorStore((s) => s.selectedAnswerId);
  const input = useTaskEditorStore((s) =>
    selectedAnswerId != null
      ? s.document.inputs.find((i) => i.id === selectedAnswerId)
      : undefined,
  );
  const updateInputDefinition = useTaskEditorStore((s) => s.updateInputDefinition);

  if (selectedAnswerId == null || input == null) {
    return null;
  }

  const correctAnswer = input.correctAnswers[0] ?? '';

  return (
    <Paper
      elevation={3}
      sx={{
        position: 'absolute',
        top: 16,
        right: 16,
        width: 260,
        zIndex: 10,
        p: 2,
        borderRadius: 2,
        bgcolor: 'background.paper',
        border: '1px solid',
        borderColor: 'divider',
      }}
    >
      <Stack spacing={2}>
        <Box sx={{ borderBottom: '1px solid', borderColor: 'divider', pb: 1 }}>
          <Typography variant="subtitle2" fontWeight={600}>
            Поле ответа
          </Typography>
          <Typography variant="caption" color="text.secondary">
            ID: {input.id}
          </Typography>
        </Box>

        <Box>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
            Тип ответа
          </Typography>
          <Select
            fullWidth
            size="small"
            value={input.inputType}
            onChange={(e) => {
              updateInputDefinition(input.id, {
                inputType: e.target.value as InputType,
              });
            }}
          >
            {INPUT_TYPE_OPTIONS.map((opt) => (
              <MenuItem key={opt.value} value={opt.value}>
                {opt.label}
              </MenuItem>
            ))}
          </Select>
        </Box>

        <TextField
          fullWidth
          size="small"
          label="Правильный ответ"
          value={correctAnswer}
          onChange={(e) => {
            updateInputDefinition(input.id, {
              correctAnswers: [e.target.value],
            });
          }}
          helperText="Через запятую"
        />

        <Box>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.8 }}>
            Длина поля (в символах)
          </Typography>
          <TextField
            type="number"
            size="small"
            fullWidth
            label="Длина поля (в символах)"
            inputProps={{ min: 2, max: 60 }}
            value={input.charWidth ?? 8}
            onChange={(event) => {
              const val = parseInt(event.target.value, 10);
              if (!isNaN(val) && val >= 1) {
                updateInputDefinition(input.id, {
                  charWidth: val,
                });
              }
            }}
          />
        </Box>

        {input.inputType === 'TEXT' && (
          <FormControlLabel
            control={
              <Checkbox
                checked={input.caseSensitive}
                onChange={(e) => {
                  updateInputDefinition(input.id, {
                    caseSensitive: e.target.checked,
                  });
                }}
                size="small"
              />
            }
            label={<Typography variant="caption">Учитывать регистр</Typography>}
          />
        )}
      </Stack>
    </Paper>
  );
}
