import { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  Add as AddIcon,
  ArrowDownward as ArrowDownIcon,
  ArrowUpward as ArrowUpIcon,
  Clear as ClearIcon,
  DeleteOutline as DeleteIcon,
} from '@mui/icons-material';
import { renderLatex } from './renderLatex';
import {
  SYSTEM_MIN_ROWS,
  addSystemRow,
  buildSystemLatex,
  clearSystemRow,
  moveSystemRow,
  parseSystemLatex,
  removeSystemRow,
} from './systemEquations';

/**
 * Constructor dialog for a system of linear equations.
 *
 * The system is ONE mathematical construct: rows are edited independently
 * here, but the emitted value is a single LaTeX `cases` string that every
 * math surface already knows how to store and render — no new block type,
 * no backend change.
 *
 * `initialLatex` is the current content of the target math field: when it
 * is already a `cases` system the rows are parsed back so a saved system
 * can be edited structurally again; anything else starts as two empty rows.
 */
export interface SystemEquationsBuilderProps {
  open: boolean;
  initialLatex: string;
  onCancel: () => void;
  onConfirm: (latex: string) => void;
}

type BuilderMode = 'edit' | 'preview';

export function SystemEquationsBuilder({
  open,
  initialLatex,
  onCancel,
  onConfirm,
}: SystemEquationsBuilderProps): React.JSX.Element {
  const [rows, setRows] = useState<string[]>(['', '']);
  const [mode, setMode] = useState<BuilderMode>('edit');

  // Re-initialize every time the dialog opens: parse an existing system
  // back into rows, otherwise start with the two empty initial rows.
  useEffect(() => {
    if (!open) return;
    const parsed = parseSystemLatex(initialLatex);
    setRows(parsed && parsed.length > 0 ? parsed : ['', '']);
    setMode('edit');
  }, [open, initialLatex]);

  const systemLatex = useMemo(() => buildSystemLatex(rows), [rows]);
  const previewHtml = useMemo(() => renderLatex(systemLatex, true), [systemLatex]);
  const allRowsEmpty = rows.every((row) => row.trim() === '');

  const updateRow = (index: number, value: string) => {
    setRows((prev) => prev.map((row, i) => (i === index ? value : row)));
  };

  return (
    <Dialog open={open} onClose={onCancel} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ pb: 1 }}>Система уравнений</DialogTitle>
      <DialogContent dividers>
        <Tabs
          value={mode}
          onChange={(_, next: BuilderMode) => setMode(next)}
          sx={{ mb: 1.5, minHeight: 36, '& .MuiTab-root': { minHeight: 36, py: 0.5, textTransform: 'none' } }}
        >
          <Tab value="edit" label="Редактирование" />
          <Tab value="preview" label="Предпросмотр" />
        </Tabs>

        {mode === 'edit' ? (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {rows.map((row, index) => (
              <Box key={index} sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                <Typography
                  variant="caption"
                  sx={{
                    minWidth: 22,
                    textAlign: 'center',
                    color: 'text.secondary',
                    fontWeight: 600,
                    userSelect: 'none',
                  }}
                >
                  {index + 1}
                </Typography>
                <TextField
                  value={row}
                  onChange={(e) => updateRow(index, e.target.value)}
                  fullWidth
                  size="small"
                  placeholder={`Уравнение ${index + 1}, например: 2x + y = 7`}
                  inputProps={{ spellCheck: false, 'aria-label': `Уравнение ${index + 1}` }}
                  sx={{ '& .MuiInputBase-root': { fontFamily: "'JetBrains Mono', monospace" } }}
                />
                <Tooltip title="Переместить вверх" arrow>
                  <span>
                    <IconButton
                      size="small"
                      aria-label={`Переместить уравнение ${index + 1} вверх`}
                      disabled={index === 0}
                      onClick={() => setRows((prev) => moveSystemRow(prev, index, -1))}
                    >
                      <ArrowUpIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  </span>
                </Tooltip>
                <Tooltip title="Переместить вниз" arrow>
                  <span>
                    <IconButton
                      size="small"
                      aria-label={`Переместить уравнение ${index + 1} вниз`}
                      disabled={index === rows.length - 1}
                      onClick={() => setRows((prev) => moveSystemRow(prev, index, 1))}
                    >
                      <ArrowDownIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  </span>
                </Tooltip>
                <Tooltip title="Очистить уравнение" arrow>
                  <span>
                    <IconButton
                      size="small"
                      aria-label={`Очистить уравнение ${index + 1}`}
                      disabled={row === ''}
                      onClick={() => setRows((prev) => clearSystemRow(prev, index))}
                    >
                      <ClearIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  </span>
                </Tooltip>
                <Tooltip title="Удалить уравнение" arrow>
                  <span>
                    <IconButton
                      size="small"
                      aria-label={`Удалить уравнение ${index + 1}`}
                      disabled={rows.length <= SYSTEM_MIN_ROWS}
                      onClick={() => setRows((prev) => removeSystemRow(prev, index))}
                    >
                      <DeleteIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  </span>
                </Tooltip>
              </Box>
            ))}
            <Button
              size="small"
              startIcon={<AddIcon sx={{ fontSize: 16 }} />}
              onClick={() => setRows((prev) => addSystemRow(prev))}
              sx={{ alignSelf: 'flex-start', textTransform: 'none' }}
            >
              Добавить уравнение
            </Button>
          </Box>
        ) : (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 2, minHeight: 80 }}>
            {previewHtml != null ? (
              <Box
                data-testid="system-equations-preview"
                sx={{ '& .katex': { fontSize: '1.15em' } }}
                dangerouslySetInnerHTML={{ __html: previewHtml }}
              />
            ) : (
              <Typography variant="body2" color="text.secondary">
                Не удалось отобразить систему — проверьте LaTeX в строках.
              </Typography>
            )}
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel} sx={{ textTransform: 'none' }}>
          Отмена
        </Button>
        <Button
          variant="contained"
          onClick={() => onConfirm(systemLatex)}
          disabled={allRowsEmpty}
          sx={{ textTransform: 'none' }}
        >
          Вставить
        </Button>
      </DialogActions>
    </Dialog>
  );
}
