import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  Box,
  Button,
  IconButton,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  Delete as DeleteIcon,
  ArrowUpward as ArrowUpIcon,
  ArrowDownward as ArrowDownIcon,
  Edit as EditIcon,
} from '@mui/icons-material';
import { EquationPreview } from '../../../lesson-editor/blocks/math/MathBlock';

const INPUT_FONT_SIZE = '0.9375rem';
const LATEX_FONT_SIZE = '0.95rem';

export interface ExplanationBlock {
  id: string;
  kind: 'text' | 'formula';
  text: string;
  display: boolean;
}

/** Shared header animation styles */
const HEADER_VISIBLE_SX = {
  opacity: 1,
  height: 'auto',
  minHeight: 36,
  padding: '0.5rem 1rem',
  borderBottom: '1px solid rgba(255,255,255,0.04)',
  pointerEvents: 'auto',
  transition: 'opacity 150ms ease, height 150ms ease, min-height 150ms ease, padding 150ms ease, border 150ms ease',
  '@media (prefers-reduced-motion: reduce)': {
    transition: 'none',
  },
} as const;

const HEADER_HIDDEN_SX = {
  opacity: 0,
  height: 0,
  minHeight: 0,
  padding: '0 1rem',
  borderBottom: 'none',
  pointerEvents: 'none',
  overflow: 'hidden',
  transition: 'opacity 150ms ease, height 150ms ease, min-height 150ms ease, padding 150ms ease, border 150ms ease',
  '@media (prefers-reduced-motion: reduce)': {
    transition: 'none',
  },
} as const;

const HEADER_BASE_SX = {
  display: 'flex',
  alignItems: 'center',
  gap: 0.5,
  bgcolor: '#0D0E12',
} as const;

interface ExplanationTextBlockProps {
  block: ExplanationBlock;
  index: number;
  total: number;
  onUpdateText: (id: string, text: string) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, dir: -1 | 1) => void;
  readOnly?: boolean;
}

export const ExplanationTextBlock = forwardRef<HTMLDivElement, ExplanationTextBlockProps>(
  function ExplanationTextBlock({ block, index, total, onUpdateText, onRemove, onMove, readOnly = false }, ref) {
    const wrapperRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
    const [localValue, setLocalValue] = useState(block.text);
    const [isFocused, setIsFocused] = useState(false);

    // Expose methods via useImperativeHandle - merge with DOM element
    useImperativeHandle(ref, () => {
      const wrapper = wrapperRef.current;
      if (!wrapper) return {} as HTMLDivElement;
      
      // Add custom methods to the wrapper element
      const enhancedWrapper = wrapper as HTMLDivElement & {
        focus: () => void;
        getValue: () => string;
      };
      
      enhancedWrapper.focus = () => textareaRef.current?.focus();
      enhancedWrapper.getValue = () => localValue;
      
      return enhancedWrapper;
    }, [localValue]);

    // Auto-resize textarea
    useEffect(() => {
      if (textareaRef.current) {
        const ta = textareaRef.current;
        ta.style.height = 'auto';
        const newHeight = Math.max(48, Math.min(ta.scrollHeight, 300));
        ta.style.height = `${newHeight}px`;
      }
    }, [localValue]);

    // Sync local value with block.text when it changes externally
    useEffect(() => {
      if (localValue !== block.text) {
        setLocalValue(block.text);
      }
    }, [block.text, localValue]);

    const handleChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const value = e.target.value;
      setLocalValue(value);
      // Auto-resize
      if (textareaRef.current) {
        const ta = textareaRef.current;
        ta.style.height = 'auto';
        const newHeight = Math.max(48, Math.min(ta.scrollHeight, 300));
        ta.style.height = `${newHeight}px`;
      }
      onUpdateText(block.id, value);
    }, [block.id, onUpdateText]);

    // Track focus at wrapper level (focus-within) to keep header visible when interacting with header buttons
    const handleWrapperFocus = useCallback(() => {
      setIsFocused(true);
    }, []);

    const handleWrapperBlur = useCallback((e: React.FocusEvent<HTMLDivElement>) => {
      // Don't blur if focus moves within the wrapper (e.g., from textarea to header button)
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
        setIsFocused(false);
      }
    }, []);

    const isFirst = index === 0;
    const isLast = index === total - 1;

    const showHeader = isFocused && !readOnly;

    return (
      <Box
        ref={wrapperRef}
        tabIndex={-1}
        onFocus={handleWrapperFocus}
        onBlur={handleWrapperBlur}
        sx={{
          display: 'flex',
          flexDirection: 'column',
          gap: 0.5,
          border: '1px solid rgba(255,255,255,0.06)',
          borderRadius: 1,
          bgcolor: '#161B22',
          transition: 'border-color 150ms ease',
          '&:hover': { borderColor: 'rgba(255,255,255,0.12)' },
          '&:focus-within': { borderColor: 'rgba(74,222,128,0.5)' },
        }}
      >
        {/* Block header with controls - contextual visibility */}
        <Box
          sx={{
            ...HEADER_BASE_SX,
            ...(showHeader ? HEADER_VISIBLE_SX : HEADER_HIDDEN_SX),
          }}
        >
          <Typography variant="caption" sx={{ color: '#64748B', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Текст
          </Typography>
          <Box sx={{ flex: 1 }} />
          <Tooltip title="Переместить выше" arrow placement="top">
            <IconButton size="small" onClick={() => onMove(block.id, -1)} disabled={isFirst || readOnly} sx={{ p: 0.2, opacity: isFirst || readOnly ? 0.3 : 1 }}>
              <ArrowUpIcon sx={{ fontSize: 14 }} />
            </IconButton>
          </Tooltip>
          <Tooltip title="Переместить ниже" arrow placement="top">
            <IconButton size="small" onClick={() => onMove(block.id, 1)} disabled={isLast || readOnly} sx={{ p: 0.2, opacity: isLast || readOnly ? 0.3 : 1 }}>
              <ArrowDownIcon sx={{ fontSize: 14 }} />
            </IconButton>
          </Tooltip>
          <Tooltip title="Удалить" arrow placement="top">
            <IconButton size="small" onClick={() => onRemove(block.id)} disabled={readOnly} sx={{ p: 0.2, color: '#F87171' }}>
              <DeleteIcon sx={{ fontSize: 14 }} />
            </IconButton>
          </Tooltip>
        </Box>

        {/* Text area - always in edit mode for text blocks */}
        <TextField
          inputRef={textareaRef as React.Ref<HTMLInputElement | HTMLTextAreaElement>}
          value={localValue}
          onChange={handleChange}
          multiline
          minRows={1}
          maxRows={15}
          placeholder="Введите текст пояснения…"
          fullWidth
          variant="standard"
          disabled={readOnly}
          InputProps={{
            disableUnderline: true,
            sx: {
              px: 1,
              py: 0.75,
              fontSize: INPUT_FONT_SIZE,
              lineHeight: 1.6,
              '& .MuiInputBase-input': {
                color: '#F8FAFC',
                '&::placeholder': { color: '#64748B', opacity: 1 },
                minHeight: 32,
              },
            },
          }}
          sx={{
            '& .MuiInputBase-root': {
              bgcolor: 'transparent',
            },
          }}
        />
      </Box>
    );
  }
);

interface ExplanationMathBlockProps {
  block: ExplanationBlock;
  index: number;
  total: number;
  onUpdateText: (id: string, text: string) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onStartEdit?: () => void;
  readOnly?: boolean;
}

export const ExplanationMathBlock = forwardRef<HTMLDivElement, ExplanationMathBlockProps>(
  function ExplanationMathBlock({ block, index, total, onUpdateText, onRemove, onMove, onStartEdit, readOnly = false }, ref) {
    const wrapperRef = useRef<HTMLDivElement>(null);
    const [isEditing, setIsEditing] = useState(false);
    const [isHovered, setIsHovered] = useState(false);
    const [draft, setDraft] = useState(block.text);

    useImperativeHandle(ref, () => {
      const wrapper = wrapperRef.current;
      if (!wrapper) return {} as HTMLDivElement;
      
      const enhancedWrapper = wrapper as HTMLDivElement & {
        commit: () => void;
        cancel: () => void;
      };
      
      enhancedWrapper.commit = () => {
        if (isEditing) {
          onUpdateText(block.id, draft);
          setIsEditing(false);
        }
      };
      enhancedWrapper.cancel = () => {
        if (isEditing) {
          setDraft(block.text);
          setIsEditing(false);
        }
      };
      
      return enhancedWrapper;
    }, [isEditing, draft, block.id, block.text, onUpdateText]);

    const handleStartEdit = useCallback(() => {
      if (readOnly) return;
      setIsEditing(true);
      setDraft(block.text);
      onStartEdit?.();
    }, [readOnly, block.text, onStartEdit]);

    const handleCommit = useCallback(() => {
      onUpdateText(block.id, draft);
      setIsEditing(false);
    }, [block.id, draft, onUpdateText]);

    const handleCancel = useCallback(() => {
      setDraft(block.text);
      setIsEditing(false);
    }, [block.text]);

    const isFirst = index === 0;
    const isLast = index === total - 1;

    // Show header when editing, or when hovered/focused in view mode
    const showHeader = (isEditing || isHovered) && !readOnly;

    const handleMouseEnter = useCallback(() => {
      setIsHovered(true);
    }, []);

    const handleMouseLeave = useCallback(() => {
      setIsHovered(false);
    }, []);

    // Touch support: show header on touch start (tap) for touch devices
    const handleTouchStart = useCallback(() => {
      setIsHovered(true);
    }, []);

    return (
      <Box
        ref={wrapperRef}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onTouchStart={handleTouchStart}
        sx={{
          display: 'flex',
          flexDirection: 'column',
          gap: 0.5,
          border: '1px solid rgba(255,255,255,0.06)',
          borderRadius: 1,
          bgcolor: '#161B22',
          transition: 'border-color 150ms ease',
          '&:hover': { borderColor: 'rgba(255,255,255,0.12)' },
          '&:focus-within': { borderColor: 'rgba(74,222,128,0.5)' },
        }}
      >
        {/* Block header with controls - contextual visibility */}
        <Box
          sx={{
            ...HEADER_BASE_SX,
            ...(showHeader ? HEADER_VISIBLE_SX : HEADER_HIDDEN_SX),
          }}
        >
          <Typography variant="caption" sx={{ color: '#64748B', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Формула
          </Typography>
          <Box sx={{ flex: 1 }} />
          <Tooltip title="Переместить выше" arrow placement="top">
            <IconButton size="small" onClick={() => onMove(block.id, -1)} disabled={isFirst || readOnly} sx={{ p: 0.2, opacity: isFirst || readOnly ? 0.3 : 1 }}>
              <ArrowUpIcon sx={{ fontSize: 14 }} />
            </IconButton>
          </Tooltip>
          <Tooltip title="Переместить ниже" arrow placement="top">
            <IconButton size="small" onClick={() => onMove(block.id, 1)} disabled={isLast || readOnly} sx={{ p: 0.2, opacity: isLast || readOnly ? 0.3 : 1 }}>
              <ArrowDownIcon sx={{ fontSize: 14 }} />
            </IconButton>
          </Tooltip>
          <Tooltip title="Удалить" arrow placement="top">
            <IconButton size="small" onClick={() => onRemove(block.id)} disabled={readOnly} sx={{ p: 0.2, color: '#F87171' }}>
              <DeleteIcon sx={{ fontSize: 14 }} />
            </IconButton>
          </Tooltip>
        </Box>

        {isEditing ? (
          <Box sx={{ px: 1, py: 0.75, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
            <TextField
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              fullWidth
              size="small"
              placeholder="LaTeX, например: \\frac{20}{2}"
              inputProps={{ spellCheck: false, 'aria-label': 'LaTeX формулы' }}
              InputProps={{
                sx: {
                  '& .MuiInputBase-root': { 
                    bgcolor: 'background.paper', 
                    fontFamily: "'JetBrains Mono', monospace", 
                    fontSize: LATEX_FONT_SIZE 
                  },
                },
              }}
            />
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 0.5 }}>
              <EquationPreview latex={draft} displayMode={block.display} />
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.5 }}>
              <Button size="small" onClick={handleCancel} disabled={readOnly}>
                Отмена
              </Button>
              <Button size="small" variant="contained" onClick={handleCommit} disabled={readOnly} sx={{ bgcolor: '#4ADE80', color: '#0F172A' }}>
                Сохранить
              </Button>
            </Box>
          </Box>
        ) : (
          <Box
            onClick={handleStartEdit}
            sx={{
              px: 1,
              py: 1,
              display: 'flex',
              justifyContent: 'flex-start',
              width: '100%',
              minWidth: 0,
              overflowX: 'auto',
              cursor: readOnly ? 'default' : 'pointer',
              '&:hover': { bgcolor: 'rgba(255,255,255,0.02)' },
            }}
          >
            <EquationPreview latex={block.text} displayMode={block.display} />
            {!readOnly && (
              <Tooltip title="Редактировать формулу" arrow placement="top">
                <IconButton size="small" onClick={(e) => { e.stopPropagation(); handleStartEdit(); }} sx={{ ml: 1 }}>
                  <EditIcon sx={{ fontSize: 16, color: '#64748B' }} />
                </IconButton>
              </Tooltip>
            )}
          </Box>
        )}
      </Box>
    );
  }
);

/** Render the appropriate block component based on kind */
export function renderExplanationBlock(props: ExplanationTextBlockProps | ExplanationMathBlockProps) {
  if (props.block.kind === 'text') {
    return <ExplanationTextBlock {...props} />;
  }
  return <ExplanationMathBlock {...props} />;
}