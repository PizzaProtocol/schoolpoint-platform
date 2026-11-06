import React, { memo, type MouseEvent } from 'react';
import { Box, Typography, TextField, IconButton, Button, Tooltip, Collapse, FormControlLabel, Checkbox } from '@mui/material';
import { ExpandMore as ExpandMoreIcon, ExpandLess as ExpandLessIcon, Delete as DeleteIcon, Add as AddIcon } from '@mui/icons-material';
import type { AnswerPlaceholderContentBlock, PlaceholderSettings } from '../../questions/types/Question';

interface GapCardProps {
  ph: AnswerPlaceholderContentBlock;
  idx: number;
  isFocused: boolean;
  isHighlighted: boolean;
  gapCardRefs: React.MutableRefObject<Map<string, HTMLDivElement>>;
  onSelectGap: (id: string) => void;
  onDeletePlaceholder: (id: string) => void;
  readOnly: boolean;
  answers: string[];
  correctAnswersByPlaceholder: Record<string, string[]>;
  onCorrectAnswersByPlaceholderChange: (value: Record<string, string[]>) => void;
  placeholderSettings: Record<string, PlaceholderSettings>;
  onPlaceholderSettingsChange: (value: Record<string, PlaceholderSettings>) => void;
  questionType: string;
  expandedSettings: Record<string, boolean>;
  onToggleSettings: (id: string) => void;
  prefersReducedMotion?: boolean;
}

export const GapCard = memo<GapCardProps>(({
  ph,
  idx,
  isFocused,
  gapCardRefs,
  onSelectGap,
  onDeletePlaceholder,
  readOnly,
  answers,
  correctAnswersByPlaceholder,
  onCorrectAnswersByPlaceholderChange,
  placeholderSettings,
  onPlaceholderSettingsChange,
  questionType,
  expandedSettings,
  onToggleSettings,
}) => {
  const handleMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('input, button, textarea, [role="button"]')) return;
    onSelectGap(ph.id);
  };

  return (
    <div
      ref={(el: HTMLDivElement | null) => {
        if (!gapCardRefs) return;
        if (el) gapCardRefs.current.set(ph.id, el);
        else gapCardRefs.current.delete(ph.id);
      }}
      onMouseDown={handleMouseDown}
      style={{
        borderRadius: '6px',
        transformOrigin: 'center center',
        cursor: 'pointer',
        transition: 'border-color 0.15s ease, background-color 0.15s ease',
        border: `1px solid ${isFocused ? '#10B981' : 'rgba(255,255,255,0.15)'}`,
        backgroundColor: isFocused ? 'rgba(16,185,129,0.1)' : '#16181D',
      }}
    >
      <Box
        sx={{
          p: 1,
          borderRadius: '6px',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.75 }}>
          <Typography variant="body2" sx={{ color: '#94A3B8', fontWeight: 600, fontSize: '0.8rem', cursor: 'pointer' }}>
            #{idx + 1} Пропуск
          </Typography>
          {!readOnly && onDeletePlaceholder && (
            <Tooltip title="Удалить пропуск" arrow placement="top">
              <IconButton
                size="small"
                aria-label="Удалить пропуск"
                onClick={(e) => { e.stopPropagation(); onDeletePlaceholder(ph.id); }}
                sx={{ ml: 'auto', p: 0.25, color: '#94A3B8', '&:hover': { color: '#EF4444' } }}
              >
                <DeleteIcon sx={{ fontSize: 14 }} />
              </IconButton>
            </Tooltip>
          )}
        </Box>
        {answers.map((ans, ansIdx) => (
          <Box key={ansIdx} sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
            <Typography variant="caption" sx={{ color: '#94A3B8', minWidth: 16, fontSize: '0.7rem' }}>
              {ansIdx + 1}.
            </Typography>
            <TextField
              value={ans}
              onChange={(e) => {
                const updated = { ...correctAnswersByPlaceholder };
                const arr = [...(updated[ph.id] ?? [])];
                arr[ansIdx] = e.target.value;
                updated[ph.id] = arr;
                onCorrectAnswersByPlaceholderChange(updated);
              }}
              placeholder={questionType === 'NUMBER' ? '42' : 'Введите ответ'}
              fullWidth
              size="small"
              disabled={readOnly}
              sx={{
                '& .MuiInputBase-root': { bgcolor: '#1F2937', borderRadius: '6px', height: 32 },
                '& input': { color: '#F8FAFC', fontFamily: 'monospace', fontSize: '0.8rem', cursor: 'text' },
              }}
            />
            {answers.length > 1 && !readOnly && (
              <IconButton
                size="small"
                color="error"
                onClick={(e) => {
                  e.stopPropagation();
                  const updated = { ...correctAnswersByPlaceholder };
                  const arr = (updated[ph.id] ?? []).filter((_, i) => i !== ansIdx);
                  updated[ph.id] = arr;
                  onCorrectAnswersByPlaceholderChange(updated);
                }}
                sx={{ opacity: 0.5, '&:hover': { opacity: 1 }, p: 0 }}
              >
                <DeleteIcon sx={{ fontSize: 14 }} />
              </IconButton>
            )}
          </Box>
        ))}
        {!readOnly && (
          <Button
            size="small"
            startIcon={<AddIcon sx={{ fontSize: 14 }} />}
            onClick={(e) => {
              e.stopPropagation();
              const updated = { ...correctAnswersByPlaceholder };
              const arr = [...(updated[ph.id] ?? []), ''];
              updated[ph.id] = arr;
              onCorrectAnswersByPlaceholderChange(updated);
            }}
            sx={{ mt: 0.5, textTransform: 'none', color: '#10B981', fontSize: '0.75rem', '&:hover': { bgcolor: 'rgba(16,185,129,0.1)' } }}
          >
            Добавить вариант ответа
          </Button>
        )}
        {questionType === 'FILL_GAPS' && (
          <Box sx={{ mt: 1, borderTop: `1px solid rgba(255,255,255,0.15)`, pt: 1 }}>
            <Button
              size="small"
              startIcon={expandedSettings[ph.id] ? <ExpandLessIcon sx={{ fontSize: 14 }} /> : <ExpandMoreIcon sx={{ fontSize: 14 }} />}
              onClick={(e) => { e.stopPropagation(); onToggleSettings(ph.id); }}
              sx={{ textTransform: 'none', color: '#94A3B8', fontSize: '0.75rem', p: 0, '&:hover': { bgcolor: 'transparent', color: '#F8FAFC' } }}
            >
              Настройки
            </Button>
            <Collapse in={expandedSettings[ph.id] ?? false}>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, mt: 0.75 }}>
                {[
                  { key: 'caseSensitive' as const, label: 'Учитывать регистр' },
                  { key: 'trimWhitespace' as const, label: 'Убирать пробелы по краям' },
                  { key: 'normalizeWhitespace' as const, label: 'Нормализовать пробелы' },
                  { key: 'normalizeYo' as const, label: 'Ё → Е' },
                ].map(({ key, label }) => {
                  const effective = placeholderSettings[ph.id] ?? { caseSensitive: false, trimWhitespace: true, normalizeWhitespace: true, normalizeYo: true };
                  return (
                    <FormControlLabel
                      key={key}
                      control={
                        <Checkbox
                          size="small"
                          checked={effective[key]}
                          onChange={(e) => {
                            const current = placeholderSettings[ph.id] ?? { caseSensitive: false, trimWhitespace: true, normalizeWhitespace: true, normalizeYo: true };
                            onPlaceholderSettingsChange({
                              ...placeholderSettings,
                              [ph.id]: { ...current, [key]: e.target.checked },
                            });
                          }}
                          disabled={readOnly}
                        />
                      }
                      label={<Typography variant="caption" sx={{ fontSize: '0.75rem' }}>{label}</Typography>}
                    />
                  );
                })}
              </Box>
            </Collapse>
          </Box>
        )}
      </Box>
    </div>
  );
});

GapCard.displayName = 'GapCard';
