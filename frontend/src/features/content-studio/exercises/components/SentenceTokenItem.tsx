import { useState, useEffect } from 'react';
import { Box, TextField, IconButton, Tooltip, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import type { SentenceToken } from '../../questions/types/Question';

export interface SentenceTokenItemProps {
  token: SentenceToken;
  index: number;
  total: number;
  onChangeText: (id: string, text: string) => void;
  onDelete: (id: string) => void;
  readOnly?: boolean;
}

export const SentenceTokenItem: React.FC<SentenceTokenItemProps> = ({
  token,
  index,
  total,
  onChangeText,
  onDelete,
  readOnly = false,
}) => {
  const [draft, setDraft] = useState(token.text);
  const [error, setError] = useState(false);

  useEffect(() => {
    setDraft(token.text);
    setError(token.text.trim().length === 0);
  }, [token.text]);

  const handleBlur = () => {
    const trimmed = draft.trim();
    if (trimmed.length === 0) {
      setError(true);
      onChangeText(token.id, trimmed);
      return;
    }
    setError(false);
    if (trimmed !== token.text) {
      onChangeText(token.id, trimmed);
    } else if (draft !== trimmed) {
      setDraft(trimmed);
    }
  };

  const handleChange = (value: string) => {
    setDraft(value);
    if (error && value.trim().length > 0) setError(false);
    onChangeText(token.id, value);
  };

  return (
    <Box
      data-testid={`sentence-token-${token.id}`}
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.5,
        px: 0.5,
        py: 0.25,
        borderRadius: 1.5,
        border: '1px solid',
        borderColor: error ? 'error.main' : 'divider',
        bgcolor: error ? 'error.light' : 'background.paper',
        minHeight: 36,
        transition: 'border-color 150ms, background 150ms',
        '&:focus-within': {
          borderColor: error ? 'error.main' : 'primary.main',
        },
      }}
    >
      {readOnly ? (
        <Typography
          variant="body2"
          sx={{ fontSize: '0.85rem', px: 1, py: 0.25, minWidth: 40, textAlign: 'center' }}
          aria-label={`Токен ${index + 1} из ${total}`}
        >
          {token.text}
        </Typography>
      ) : (
        <TextField
          value={draft}
          onChange={(e) => handleChange(e.target.value)}
          onBlur={handleBlur}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              (e.target as HTMLInputElement).blur();
            }
          }}
          variant="standard"
          placeholder="слово"
          aria-label={`Токен ${index + 1} из ${total}`}
          error={error}
          InputProps={{
            disableUnderline: true,
            sx: { fontSize: '0.85rem', px: 0.5 },
          }}
          inputProps={{
            'aria-invalid': error,
            style: {
              minWidth: 40,
              width: `${Math.max(40, draft.length * 9)}px`,
              maxWidth: 160,
              textAlign: 'center',
            },
          }}
          sx={{
            minWidth: 48,
            '& .MuiInputBase-input': {
              padding: '2px 4px',
            },
          }}
        />
      )}

      {!readOnly && (
        <Tooltip title="Удалить токен" arrow>
          <IconButton
            size="small"
            aria-label={`Удалить токен "${token.text}"`}
            onClick={() => onDelete(token.id)}
            sx={{ p: 0.25, color: 'text.secondary', '&:hover': { color: 'error.main' } }}
          >
            <CloseIcon sx={{ fontSize: 16 }} />
          </IconButton>
        </Tooltip>
      )}
    </Box>
  );
};

export default SentenceTokenItem;
