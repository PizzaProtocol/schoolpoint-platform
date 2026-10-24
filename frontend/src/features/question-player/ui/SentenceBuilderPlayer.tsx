import React, { useState, useEffect } from 'react';
import { Box, Typography, Button } from '@mui/material';
import { Reorder } from 'framer-motion';
import type { SentenceToken } from '@/entities/question/model/types';
import { shuffleTokens } from '@/features/question-editor/lib/sentenceBuilderUtils';

export interface SentenceBuilderPlayerProps {
  tokens: SentenceToken[];
  value?: { tokenIds: string[] };
  onChange?: (answer: { tokenIds: string[] }) => void;
  disabled?: boolean;
  shuffleKey?: number;
  /**
   * When `false`, the bank keeps the order of `tokens` (authored presentation
   * order). Default `true` preserves the legacy random order for students.
   */
  shuffle?: boolean;
}

export const SentenceBuilderPlayer: React.FC<SentenceBuilderPlayerProps> = ({
  tokens = [],
  value,
  onChange,
  disabled = false,
  shuffleKey = 0,
  shuffle = true,
}) => {
  const [bankTokens, setBankTokens] = useState<SentenceToken[]>([]);
  const [selectedTokens, setSelectedTokens] = useState<SentenceToken[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);

  useEffect(() => {
    if (!tokens || tokens.length === 0) return;
    if (value?.tokenIds && value.tokenIds.length > 0) {
      const tokenMap = new Map(tokens.map((t) => [t.id, t]));
      const selected = value.tokenIds.map((id) => tokenMap.get(id)).filter(Boolean) as SentenceToken[];
      const selectedIdSet = new Set(value.tokenIds);
      const remaining = tokens.filter((t) => !selectedIdSet.has(t.id));
      setSelectedTokens(selected);
      setBankTokens(remaining);
    } else {
      setBankTokens(shuffle ? shuffleTokens(tokens) : [...tokens]);
      setSelectedTokens([]);
    }
  }, [tokens, value?.tokenIds, shuffleKey, shuffle]);

  const emitChange = (newSelected: SentenceToken[]) => {
    setSelectedTokens(newSelected);
    onChange?.({ tokenIds: newSelected.map((t) => t.id) });
  };

  const handleSelectWord = (token: SentenceToken) => {
    if (disabled) return;
    setBankTokens((prev) => prev.filter((t) => t.id !== token.id));
    emitChange([...selectedTokens, token]);
  };

  const handleDeselectWord = (token: SentenceToken) => {
    if (disabled) return;
    const nextSelected = selectedTokens.filter((t) => t.id !== token.id);
    setBankTokens((prev) => [...prev, token]);
    emitChange(nextSelected);
  };

  const handleReset = () => {
    if (disabled) return;
    setBankTokens(shuffle ? shuffleTokens(tokens) : [...tokens]);
    emitChange([]);
  };

  // Design tokens — Invisible UI
  const chipBaseSx = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    px: '16px',
    py: '8px',
    bgcolor: 'rgba(255,255,255,0.06)',
    border: '1px solid rgba(255,255,255,0.12)',
    borderRadius: '6px',
    color: '#F3F4F6',
    fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
    fontWeight: 400,
    fontSize: '15px',
    lineHeight: '24px',
    cursor: disabled ? 'default' : 'grab',
    userSelect: 'none' as const,
    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
    '&:hover': disabled
      ? undefined
      : {
          borderColor: '#10B981',
          color: '#10B981',
          '& .drag-handle': { opacity: 0.6 },
        },
    '&:active': disabled ? undefined : { cursor: 'grabbing' },
  } as const;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
      {/* Блок "Слова для составления" */}
      <Box>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
          <Typography
            sx={{
              fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
              fontWeight: 500,
              fontSize: '14px',
              lineHeight: '20px',
              color: '#9CA3AF',
            }}
          >
            Слова для составления
          </Typography>
          {selectedTokens.length > 0 && !disabled && (
            <Button
              size="small"
              onClick={handleReset}
              sx={{
                fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
                fontSize: '13px',
                fontWeight: 500,
                color: '#9CA3AF',
                textTransform: 'none',
                minWidth: 0,
                p: 0,
                '&:hover': { color: '#F3F4F6', bgcolor: 'transparent' },
              }}
            >
              Сбросить
            </Button>
          )}
        </Box>
        <Box
          sx={{
            mt: '12px',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '8px',
            minHeight: 32,
            alignItems: 'center',
            // inner breathing room so chips never touch parent card edge (parent card already has 24px, this adds safety)
            py: '4px',
          }}
        >
          {bankTokens.length === 0 && selectedTokens.length > 0 ? (
            <Typography
              sx={{
                fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
                fontSize: '14px',
                color: '#6B7280',
                fontStyle: 'italic',
              }}
            >
              Все слова добавлены
            </Typography>
          ) : (
            bankTokens.map((token) => (
              <Box
                key={token.id}
                data-testid={`sentence-bank-token-${token.id}`}
                onClick={() => handleSelectWord(token)}
                sx={chipBaseSx}
              >
                {/* Optional drag handle — six dots, opacity 0.4, visible on hover */}
                <Box
                  className="drag-handle"
                  sx={{
                    display: 'inline-flex',
                    mr: '6px',
                    opacity: 0,
                    transition: 'opacity 0.2s',
                    color: '#9CA3AF',
                    fontSize: '10px',
                    lineHeight: 1,
                    letterSpacing: '-1px',
                  }}
                >
                  ⋮⋮
                </Box>
                {token.text}
              </Box>
            ))
          )}
        </Box>
      </Box>

      {/* 28px between word block and answer area */}
      <Box sx={{ mt: '28px' }}>
        <Typography
          sx={{
            fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
            fontWeight: 500,
            fontSize: '14px',
            lineHeight: '20px',
            color: '#9CA3AF',
          }}
        >
          Ваше предложение
        </Typography>
        <Box
          onDragEnter={() => !disabled && setIsDragOver(true)}
          onDragLeave={() => setIsDragOver(false)}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setIsDragOver(true);
          }}
          onDrop={() => setIsDragOver(false)}
          sx={{
            mt: '12px',
            minHeight: '120px',
            width: '100%',
            border: '1px dashed',
            borderColor: isDragOver ? '#10B981' : 'rgba(255,255,255,0.20)',
            borderRadius: '8px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-start',
            alignContent: 'flex-start',
            gap: '8px',
            p: '16px',
            transition: 'all 0.2s ease',
            bgcolor: isDragOver ? 'rgba(16, 185, 129, 0.05)' : 'transparent',
          }}
        >
          {selectedTokens.length === 0 ? (
            <Box
              sx={{
                width: '100%',
                height: '100%',
                minHeight: '88px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Typography
                sx={{
                  fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
                  fontWeight: 400,
                  fontSize: '15px',
                  lineHeight: '24px',
                  color: '#9CA3AF',
                  userSelect: 'none',
                }}
              >
                Нажмите на слова выше, чтобы собрать предложение
              </Typography>
            </Box>
          ) : (
            <Reorder.Group
              axis="x"
              values={selectedTokens}
              onReorder={(reordered) => {
                if (!disabled) emitChange(reordered);
                setIsDragOver(false);
              }}
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '8px',
                padding: 0,
                margin: 0,
                listStyle: 'none',
                width: '100%',
              }}
            >
              {selectedTokens.map((token) => (
                <Reorder.Item
                  key={token.id}
                  value={token}
                  drag={!disabled}
                  style={{ listStyle: 'none' }}
                  whileDrag={{
                    scale: 1.05,
                    zIndex: 50,
                    boxShadow: '0 12px 24px -8px rgba(0, 0, 0, 0.4)',
                  } as any}
                >
                  <Box
                    data-testid={`sentence-answer-token-${token.id}`}
                    onClick={() => handleDeselectWord(token)}
                    sx={{
                      ...chipBaseSx,
                      bgcolor: 'rgba(16,185,129,0.15)',
                      borderColor: '#10B981',
                      color: '#F3F4F6',
                      cursor: disabled ? 'default' : 'grab',
                      '&:hover': disabled
                        ? undefined
                        : {
                            borderColor: '#10B981',
                            color: '#10B981',
                          },
                    }}
                  >
                    {token.text}
                  </Box>
                </Reorder.Item>
              ))}
            </Reorder.Group>
          )}
        </Box>
      </Box>
    </Box>
  );
};

export default SentenceBuilderPlayer;
