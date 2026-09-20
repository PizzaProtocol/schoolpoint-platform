/* eslint-disable react-hooks/exhaustive-deps */
import { useCallback, useState } from 'react';
import { Box, Button, Checkbox, Collapse, Divider, FormControlLabel, IconButton, TextField, Typography } from '@mui/material';
import { Close as CloseIcon, DeleteOutline as DeleteIcon, ExpandMore as ExpandMoreIcon, ExpandLess as ExpandLessIcon } from '@mui/icons-material';
import { useEditorStore, useSelectedInlineBlank, useEditorBlock } from '../model/editorStore';
import type { TextBlock } from '../model/types';

function getBlankIndex(block: TextBlock, blankId: string): number {
  const ids: string[] = [];
  for (const child of block.data.children) {
    if (child.type === 'paragraph') {
      for (const n of child.children) if (n.type === 'inline-answer') ids.push(n.id);
    } else if ((child as { type: string }).type === 'inline-answer') ids.push((child as { id: string }).id);
  }
  // Also include blanks that may not yet have node? Use blanks keys order fallback
  const idx = ids.indexOf(blankId);
  if (idx >= 0) return idx + 1;
  const keys = Object.keys(block.data.blanks ?? {});
  const kIdx = keys.indexOf(blankId);
  return kIdx >= 0 ? kIdx + 1 : 1;
}

export function InlineBlankSidebar(): React.ReactNode {
  const selected = useSelectedInlineBlank();
  const block = useEditorBlock(selected?.blockId ?? null) as TextBlock | undefined;
  const [settingsOpen, setSettingsOpen] = useState(false);

  const blankId = selected?.blankId ?? null;
  const blank = blankId != null ? (block?.data.blanks?.[blankId] as { answers: string[]; caseSensitive?: boolean } | undefined) : undefined;
  const answers = blank?.answers ?? [];
  const caseSensitive = blank?.caseSensitive ?? false;

  const index = block && blankId ? getBlankIndex(block, blankId) : 1;

  const close = useCallback(() => useEditorStore.getState().closeInlineBlank(), []);
  const handleDeleteBlank = useCallback(() => {
    if (selected) useEditorStore.getState().deleteBlank(selected.blockId, selected.blankId);
  }, [selected]);

  const updateAnswers = useCallback(
    (next: string[]) => {
      if (!selected) return;
      useEditorStore.getState().updateBlankAnswers(selected.blockId, selected.blankId, next, caseSensitive);
    },
    [selected, caseSensitive, blank],
  );

  const toggleCaseSensitive = useCallback(
    (value: boolean) => {
      if (!selected) return;
      useEditorStore.getState().updateBlankAnswers(selected.blockId, selected.blankId, answers, value);
    },
    [selected, blank],
  );

  if (!selected || !block) return null;

  const open = true;

  return (
    <Box
      sx={{
        position: 'absolute',
        top: 0,
        right: 0,
        width: { xs: 360, sm: 380 },
        maxWidth: '90vw',
        height: '100%',
        bgcolor: 'background.paper',
        borderLeft: '1px solid',
        borderColor: 'divider',
        boxShadow: 4,
        zIndex: 20,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        transform: open ? 'translateX(0)' : 'translateX(100%)',
        transition: 'transform 250ms ease',
        pointerEvents: open ? 'auto' : 'none',
      }}
      data-testid="inline-blank-sidebar"
    >
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 2, py: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Box>
          <Typography variant="caption" sx={{ color: 'text.secondary', letterSpacing: 0.8, fontWeight: 600 }}>
            ОТВЕТ И ОБЪЯСНЕНИЕ
          </Typography>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, mt: 0.25 }}>
            ПРАВИЛЬНЫЕ ОТВЕТЫ ПО ПОЛЯМ
          </Typography>
        </Box>
        <IconButton size="small" onClick={close} aria-label="Закрыть">
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>

      <Box sx={{ flex: 1, overflowY: 'auto', p: 2 }}>
        {/* Card header */}
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
            #{index} Пропуск
          </Typography>
          <IconButton size="small" onClick={handleDeleteBlank} aria-label="Удалить пропуск" sx={{ color: 'text.secondary' }}>
            <DeleteIcon fontSize="small" />
          </IconButton>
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

        <Button
          variant="text"
          size="small"
          onClick={() => updateAnswers([...answers, ''])}
          sx={{ mt: 1.5, textTransform: 'none' }}
        >
          + Добавить вариант ответа
        </Button>

        <Divider sx={{ my: 2 }} />

        <Box
          onClick={() => setSettingsOpen((v) => !v)}
          sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', py: 0.5 }}
        >
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
            Настройки
          </Typography>
          {settingsOpen ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
        </Box>
        <Collapse in={settingsOpen}>
          <Box sx={{ pt: 1 }}>
            <FormControlLabel
              control={<Checkbox checked={caseSensitive} onChange={(e) => toggleCaseSensitive(e.target.checked)} size="small" />}
              label={<Typography variant="body2">Учитывать регистр</Typography>}
            />
          </Box>
        </Collapse>
      </Box>
    </Box>
  );
}
