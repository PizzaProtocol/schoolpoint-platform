import React, { useState, useMemo } from 'react';
import { Box, Typography, TextField, Button, IconButton } from '@mui/material';
import {
  Delete as DeleteIcon,
  AutoFixHigh as SplitIcon,
  Add as AddIcon,
  Shuffle as ShuffleIcon,
} from '@mui/icons-material';
import { Reorder } from 'framer-motion';
import type { SentenceToken } from '@/entities/question/model/types';
import {
  normalizePresentationOrder,
  orderTokens,
  shuffleTokens,
  tokenizeSentence,
  validateSentenceTokens,
} from '../lib/sentenceBuilderUtils';

export interface SentenceBuilderEditorChange {
  /** Canonical answer — its order is what the student's sentence is checked against. */
  tokens: SentenceToken[];
  /**
   * Display order as token ids, or `null` while the question still uses the
   * legacy random presentation (no explicit order authored).
   */
  presentationOrder: string[] | null;
}

export interface SentenceBuilderEditorProps {
  tokens: SentenceToken[];
  presentationOrder?: string[] | null;
  onChange: (next: SentenceBuilderEditorChange) => void;
  readOnly?: boolean;
}

export const SentenceBuilderEditor: React.FC<SentenceBuilderEditorProps> = ({
  tokens,
  presentationOrder = null,
  onChange,
  readOnly = false,
}) => {
  const [inputText, setInputText] = useState('');
  const [singleWordInput, setSingleWordInput] = useState('');

  const validation = useMemo(() => validateSentenceTokens(tokens), [tokens]);
  const presentationTokens = useMemo(
    () => orderTokens(tokens, presentationOrder),
    [tokens, presentationOrder],
  );

  const handleSplit = () => {
    if (!inputText.trim()) return;
    const newTokens = tokenizeSentence(inputText);
    // A fresh split defines the answer (canonical) and starts with a shuffled
    // word bank: showing the words in the answer order would make the task trivial.
    onChange({
      tokens: newTokens,
      presentationOrder: shuffleTokens(newTokens).map((t) => t.id),
    });
    setInputText('');
  };

  const handleAddWord = () => {
    const word = singleWordInput.trim();
    if (!word) return;
    const newToken: SentenceToken = { id: crypto.randomUUID(), text: word };
    onChange({
      tokens: [...tokens, newToken],
      presentationOrder: presentationOrder == null
        ? null
        : [...normalizePresentationOrder(tokens, presentationOrder), newToken.id],
    });
    setSingleWordInput('');
  };

  const handleRemoveToken = (id: string) => {
    onChange({
      tokens: tokens.filter((t) => t.id !== id),
      presentationOrder: presentationOrder == null
        ? null
        : normalizePresentationOrder(tokens, presentationOrder).filter((tokenId) => tokenId !== id),
    });
  };

  const handleReorder = (reordered: SentenceToken[]) => {
    // Manual drag changes only the display order. `tokens` stays untouched.
    onChange({
      tokens,
      presentationOrder: reordered.map((t) => t.id),
    });
  };

  const handleShuffle = () => {
    const shuffled = shuffleTokens(presentationTokens);
    onChange({
      tokens,
      presentationOrder: shuffled.map((t) => t.id),
    });
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {!readOnly && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <TextField
              size="small"
              fullWidth
              placeholder="Введите предложение, например: I work every day"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSplit();
                }
              }}
              sx={{
                bgcolor: '#161B22',
                borderRadius: '8px',
                '& input': { color: '#F8FAFC', fontSize: '0.9rem' },
              }}
            />
            <Button
              variant="contained"
              startIcon={<SplitIcon />}
              onClick={handleSplit}
              disabled={!inputText.trim()}
              sx={{
                bgcolor: '#4ADE80',
                color: '#0F172A',
                fontWeight: 600,
                textTransform: 'none',
                whiteSpace: 'nowrap',
                '&:hover': { bgcolor: '#3BCC6B' },
              }}
            >
              Разбить на слова
            </Button>
          </Box>
        </Box>
      )}

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
          <Typography variant="caption" sx={{ color: '#94A3B8', fontWeight: 600, textTransform: 'uppercase' }}>
            Слова предложения (порядок предъявления):
          </Typography>
          {!readOnly && tokens.length > 1 && (
            <Button
              size="small"
              startIcon={<ShuffleIcon sx={{ fontSize: 16 }} />}
              onClick={handleShuffle}
              sx={{
                textTransform: 'none',
                color: '#4ADE80',
                whiteSpace: 'nowrap',
                '&:hover': { bgcolor: 'rgba(74, 222, 128, 0.1)' },
              }}
            >
              Перемешать
            </Button>
          )}
        </Box>

        {tokens.length === 0 ? (
          <Box sx={{ py: 3, textAlign: 'center', border: '1px dashed rgba(255,255,255,0.1)', borderRadius: '8px' }}>
            <Typography variant="body2" sx={{ color: '#64748B' }}>
              Введите предложение выше и нажмите «Разбить на слова»
            </Typography>
          </Box>
        ) : (
          <Reorder.Group
            axis="x"
            values={presentationTokens}
            onReorder={handleReorder}
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '8px',
              padding: 0,
              margin: 0,
              listStyle: 'none',
            }}
          >
            {presentationTokens.map((token) => (
              <Reorder.Item
                key={token.id}
                value={token}
                drag={!readOnly}
                style={{ listStyle: 'none' }}
                whileDrag={{ scale: 1.06, zIndex: 10, boxShadow: '0 8px 20px rgba(0,0,0,0.5)' }}
              >
                <Box
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.75,
                    px: 1.5,
                    py: 0.75,
                    bgcolor: '#1C2128',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '8px',
                    color: '#F8FAFC',
                    fontSize: '0.9rem',
                    fontWeight: 500,
                    cursor: readOnly ? 'default' : 'grab',
                    userSelect: 'none',
                    transition: 'border-color 0.2s',
                    '&:hover': !readOnly ? { borderColor: '#4ADE80' } : undefined,
                    '&:active': !readOnly ? { cursor: 'grabbing' } : undefined,
                  }}
                >
                  <span>{token.text}</span>
                  {!readOnly && (
                    <IconButton
                      size="small"
                      aria-label={`Удалить слово ${token.text}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveToken(token.id);
                      }}
                      sx={{
                        p: 0.25,
                        color: '#64748B',
                        '&:hover': { color: '#EF4444' },
                      }}
                    >
                      <DeleteIcon sx={{ fontSize: 14 }} />
                    </IconButton>
                  )}
                </Box>
              </Reorder.Item>
            ))}
          </Reorder.Group>
        )}

        <Typography variant="caption" sx={{ color: '#64748B', fontSize: '0.72rem' }}>
          Эталонный ответ задаётся исходным предложением после «Разбить на слова» и не меняется
          перетаскиванием. Перетаскивание и «Перемешать» задают только порядок показа ученику.
        </Typography>

        {presentationOrder == null && tokens.length > 1 && !readOnly && (
          <Typography variant="caption" sx={{ color: '#FBBF24', fontSize: '0.72rem' }}>
            Для этого вопроса порядок показа ещё не зафиксирован: ученику слова перемешиваются
            автоматически. Перетащите слово или нажмите «Перемешать», чтобы сохранить порядок.
          </Typography>
        )}
      </Box>

      {!readOnly && tokens.length > 0 && (
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mt: 1, flexWrap: 'wrap' }}>
          <TextField
            size="small"
            placeholder="Добавить отдельное слово..."
            value={singleWordInput}
            onChange={(e) => setSingleWordInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddWord();
              }
            }}
            sx={{
              maxWidth: 240,
              bgcolor: '#161B22',
              borderRadius: '8px',
              '& input': { color: '#F8FAFC', fontSize: '0.85rem' },
            }}
          />
          <Button
            size="small"
            startIcon={<AddIcon />}
            onClick={handleAddWord}
            disabled={!singleWordInput.trim()}
            sx={{ textTransform: 'none', color: '#4ADE80', '&:hover': { bgcolor: 'rgba(74, 222, 128, 0.1)' } }}
          >
            Добавить
          </Button>
        </Box>
      )}

      {!readOnly && !validation.isValid && tokens.length > 0 && (
        <Typography variant="caption" sx={{ color: '#FCA5A5', mt: 0.5 }}>
          {validation.errors.includes('MIN_TOKENS') && 'В предложении должно быть минимум 2 слова.'}
        </Typography>
      )}
    </Box>
  );
};

export default SentenceBuilderEditor;
