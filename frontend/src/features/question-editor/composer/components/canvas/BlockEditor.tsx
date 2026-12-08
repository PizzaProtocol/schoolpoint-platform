/**
 * BlockEditor - Individual content block editor component.
 * Extracted from the monolithic QuestionComposer component.
 */

import {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  forwardRef,
  useImperativeHandle,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import {
  Box,
  TextField,
  Typography,
  IconButton,
  Button,
  Tooltip,
  Collapse,
  MenuItem,
} from '@mui/material';
import {
  Delete as DeleteIcon,
  CheckBoxOutlineBlank as PlaceholderIcon,
} from '@mui/icons-material';
import { EquationPreview } from '@/features/lesson-editor/blocks/math/MathBlock';
import { autocompleteMathCommands, detectCommandToken, replaceCommandToken } from '@/features/lesson-editor/blocks/math/mathCommands';
import { MathAutocomplete } from '@/features/lesson-editor/blocks/math/MathAutocomplete';
import { parseSystemLatex } from '@/features/lesson-editor/blocks/math/systemEquations';
import { useMathStepEvaluation } from '@/features/lesson-editor/blocks/math/useMathStepEvaluation';
import { getFractionHintPart } from '../../utils/validation';
import type { BlockEditorProps, MathBlockHandle, MathSuggestion } from '../../types';
import { S, MATH_ACTION_TOOLS, MATH_COMPARISON_TOOLS, MATH_EXTRA_TOOLS, MATH_OTHER_SYMBOLS, MATH_OTHER_TOGGLE_LABEL, MATH_OTHER_TOGGLE_DISPLAY, FRACTION_HINT_TEXT } from '../../constants';

/* ── Math Tool Button ─────────────────────────────────────────────────── */

interface MathToolButtonProps {
  symbol: string;
  label: string;
  display?: string;
  onInsert: (symbol: string) => void;
  disabled?: boolean;
  tooltipDisabled?: string;
}

const MathToolButton = ({
  symbol,
  label,
  display,
  onInsert,
  disabled = false,
  tooltipDisabled,
}: MathToolButtonProps) => (
  <Tooltip 
    title={disabled && tooltipDisabled ? tooltipDisabled : label} 
    arrow placement="top"
    disabled={disabled && !tooltipDisabled}
  >
    <Button
      size="small"
      onClick={() => !disabled && onInsert(symbol)}
      onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
      aria-label={label}
      disabled={disabled}
      sx={{
        minWidth: 34,
        px: 0.75,
        py: 0.4,
        fontSize: '0.85rem',
        textTransform: 'none',
        justifyContent: 'center',
        border: `1px solid ${disabled ? 'rgba(255,255,255,0.08)' : S.border}`,
        borderRadius: `${S.radius.sm}px`,
        color: disabled ? 'rgba(255,255,255,0.25)' : S.textPrimary,
        fontFamily: 'monospace',
        fontWeight: 700,
        bgcolor: disabled ? 'rgba(255,255,255,0.02)' : S.bgPrimary,
        '&:hover': { 
          borderColor: disabled ? 'rgba(255,255,255,0.08)' : S.accent, 
          color: disabled ? 'rgba(255,255,255,0.25)' : S.accent, 
          bgcolor: disabled ? 'rgba(255,255,255,0.02)' : S.accentSoft 
        },
        '&:focus-visible': { borderColor: S.accent, outline: `1px solid ${S.accent}` },
      }}
    >
      {display ?? symbol}
    </Button>
  </Tooltip>
);

/* ── Math Category Caption ────────────────────────────────────────────── */

const MathCategoryCaption = ({ children }: { children: React.ReactNode }) => (
  <Typography
    variant="caption"
    sx={{
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      display: 'block',
      color: S.textMuted,
      fontWeight: 600,
      fontSize: '0.65rem',
    }}
  >
    {children}
  </Typography>
);

/* ── Math Toolbar Inline ──────────────────────────────────────────────── */

interface MathToolbarInlineProps {
  onInsertSymbol: (symbol: string) => void;
  onOpenSystemBuilder?: () => void;
  /** Question type is NOT used to restrict tools anymore — toolbar is fully available.
   *  The correctAnswer format is validated separately when "Use as answer" is pressed. */
  // questionType?: string; // intentionally removed to avoid restricting the condition editor
}

const MathToolbarInline = ({ onInsertSymbol, onOpenSystemBuilder }: MathToolbarInlineProps) => {
  const [otherExpanded, setOtherExpanded] = useState(false);
  
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, py: 0.75 }}>
      <Box>
        <MathCategoryCaption>Действия</MathCategoryCaption>
        <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.5 }}>
          {MATH_ACTION_TOOLS.map((tool) => (
            <MathToolButton
              key={tool.symbol}
              symbol={tool.symbol}
              display={tool.display}
              label={tool.label}
              onInsert={onInsertSymbol}
            />
          ))}
        </Box>
      </Box>
      <Box>
        <MathCategoryCaption>Сравнение</MathCategoryCaption>
        <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.5 }}>
          {MATH_COMPARISON_TOOLS.map((tool) => (
            <MathToolButton
              key={tool.symbol}
              symbol={tool.symbol}
              display={tool.display}
              label={tool.label}
              onInsert={onInsertSymbol}
            />
          ))}
        </Box>
      </Box>
      <Box>
        <MathCategoryCaption>Дополнительно</MathCategoryCaption>
        <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.5 }}>
          {MATH_EXTRA_TOOLS.map((tool) => (
            <MathToolButton
              key={tool.symbol}
              symbol={tool.symbol}
              display={tool.display}
              label={tool.label}
              onInsert={onInsertSymbol}
            />
          ))}
          {onOpenSystemBuilder != null && (
            <Tooltip title="Система уравнений" arrow placement="top">
              <Button
                size="small"
                onClick={onOpenSystemBuilder}
                onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
                aria-label="Система уравнений"
                sx={{
                  minWidth: 28,
                  height: 28,
                  px: 0.75,
                  fontSize: '0.7rem',
                  fontWeight: 600,
                  border: '1px solid',
                  borderColor: 'divider',
                  borderRadius: 1,
                  color: 'text.secondary',
                  '&:hover': { color: 'text.primary', borderColor: 'text.secondary' },
                }}
              >
                {'{ }'}
              </Button>
            </Tooltip>
          )}
          <Tooltip title={MATH_OTHER_TOGGLE_LABEL} arrow placement="top">
            <Button
              size="small"
              onClick={() => setOtherExpanded((prev) => !prev)}
              onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
              aria-expanded={otherExpanded}
              aria-label={MATH_OTHER_TOGGLE_LABEL}
              sx={{
                minWidth: 34,
                px: 0.75,
                py: 0.4,
                fontSize: '0.85rem',
                fontFamily: 'monospace',
                fontWeight: 700,
                textTransform: 'none',
                border: `1px dashed ${S.borderStrong}`,
                borderRadius: `${S.radius.sm}px`,
                color: S.textPrimary,
                bgcolor: S.bgPrimary,
                '&:hover': { borderColor: S.accent, color: S.accent, bgcolor: S.accentSoft },
                '&:focus-visible': { borderColor: S.accent, outline: `1px solid ${S.accent}` },
              }}
            >
              {MATH_OTHER_TOGGLE_DISPLAY}
            </Button>
          </Tooltip>
        </Box>
        <Collapse in={otherExpanded}>
          <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.5 }}>
            {MATH_OTHER_SYMBOLS.map((sym) => (
              <Tooltip key={sym} title={sym} arrow placement="top">
                <Button
                  size="small"
                  onClick={() => onInsertSymbol(sym)}
                  onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
                  aria-label={sym}
                  sx={{
                    minWidth: 0,
                    px: 0.75,
                    py: 0.15,
                    fontSize: '0.75rem',
                    fontFamily: 'monospace',
                    textTransform: 'none',
                    border: `1px solid ${S.border}`,
                    borderRadius: `${S.radius.sm}px`,
                    color: S.textSecondary,
                    bgcolor: S.bgPrimary,
                    '&:hover': { borderColor: S.accent, color: S.accent, bgcolor: S.accentSoft },
                  }}
                >
                  {sym}
                </Button>
              </Tooltip>
            ))}
          </Box>
        </Collapse>
      </Box>
    </Box>
  );
};

/* ── Block Editor Component ───────────────────────────────────────────── */

const BlockEditor = forwardRef<MathBlockHandle, BlockEditorProps>(({
  block,
  index,
  total,
  questionType,
  onChange,
  onRemove,
  onMoveToTop,
  onMoveDown,
  isMathFocused,
  onFocusMathBlock,
  onBlurMathBlock,
  autocompletePortalContainer,
  focusedPlaceholderId,
  onFocusPlaceholder,
  readOnly,
  onTextSelection,
  placeholderIndex,
  onMathAnalysisChange,
  onMathEvaluationReset,
  onOpenSystemBuilder,
}, ref) => {
  const [mathInput, setMathInput] = useState(
    block.type === 'math' ? block.latex : '',
  );
  const mathInputRef = useRef<HTMLInputElement>(null);
  const mathBlurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autocompleteOpenAtBlurRef = useRef(false);
  const [mathCursor, setMathCursor] = useState<number | null>(null);

  const [suggestion, setSuggestion] = useState<MathSuggestion | null>(null);
  const [suggestionAnchor, setSuggestionAnchor] = useState<HTMLElement | null>(null);

  const blockLatex = block.type === 'math' ? block.latex : undefined;

  useEffect(() => {
    if (block.type !== 'math' || blockLatex === undefined || blockLatex === mathInput) return;
    setMathInput(blockLatex);
    setMathCursor(null);
    setSuggestion(null);
    setSuggestionAnchor(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [block.id, block.type, blockLatex]);

  useEffect(() => {
    if (isMathFocused && mathInputRef.current) {
      const el = mathInputRef.current;
      requestAnimationFrame(() => {
        el.focus();
        if (el.value !== undefined) {
          const len = el.value.length;
          el.selectionStart = el.selectionEnd = len;
          setMathCursor(len);
        }
      });
    }
  }, [isMathFocused]);

  const syncMathCursor = useCallback(() => {
    const el = mathInputRef.current;
    if (el && el.value !== undefined) setMathCursor(el.selectionStart ?? el.value.length);
  }, []);

  const fractionHint = useMemo(
    () => (block.type === 'math' ? getFractionHintPart(mathInput, mathCursor) : null),
    [block.type, mathInput, mathCursor],
  );

  const handleMathEvaluationReset = useCallback(() => {
    if (block.type === 'math') onMathEvaluationReset?.(block.id);
  }, [block.id, block.type, onMathEvaluationReset]);

  const mathStep = useMathStepEvaluation(
    block.type === 'math' ? mathInput : '',
    { onEvaluationReset: handleMathEvaluationReset },
  );

  const mathAnalysis = block.type === 'math' ? mathStep.analysis : null;

  useEffect(() => {
    if (block.type !== 'math' || mathAnalysis === null) return;
    onMathAnalysisChange?.(block.id, { analysis: mathAnalysis, anchored: mathStep.anchored });
    return () => {
      onMathAnalysisChange?.(block.id, null);
    };
  }, [block.id, block.type, mathAnalysis, mathStep.anchored, onMathAnalysisChange]);

  const suppressAutocompleteRef = useRef(false);

  const closeSuggestion = useCallback(() => {
    setSuggestion(null);
    setSuggestionAnchor(null);
  }, []);
  const handleAutocompleteClose = useCallback(
    () => closeSuggestion(),
    [closeSuggestion],
  );

  const syncAutocomplete = useCallback((explicitEl?: HTMLInputElement | HTMLTextAreaElement | null) => {
    const el = explicitEl ?? mathInputRef.current;
    if (el == null || el.value === undefined) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (suppressAutocompleteRef.current) {
      suppressAutocompleteRef.current = false;
      setSuggestion(null);
      return;
    }
    if (start !== end) {
      setSuggestion(null);
      return;
    }
    const token = detectCommandToken(el.value, start);
    if (token == null) {
      setSuggestion(null);
      return;
    }
    const items = autocompleteMathCommands(token.query);
    if (items.length === 0) {
      setSuggestion(null);
      return;
    }
    setSuggestionAnchor(el);
    setSuggestion((prev) => {
      return prev != null && prev.query === token.query && prev.tokenStart === token.tokenStart
        ? prev
        : { ...token, items, selected: 0 };
    });
  }, []);

  const syncMathCaret = useCallback(() => {
    syncMathCursor();
    syncAutocomplete();
  }, [syncMathCursor, syncAutocomplete]);

  const handleMathKeyUp = useCallback((e: ReactKeyboardEvent) => {
    if (['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(e.key)) {
      return;
    }
    syncMathCaret();
  }, [syncMathCaret]);

  const acceptSuggestion = useCallback((idx: number) => {
    const el = mathInputRef.current;
    if (el == null) return;
    if (suggestion == null) return;
    if (el.value === undefined) return;

    const item = suggestion.items[idx];
    if (item == null) return;

    if (item.opensSystemBuilder === true) {
      const { text: next, caret } = replaceCommandToken(
        el.value,
        suggestion.tokenStart,
        suggestion.tokenEnd,
        '',
        0,
      );
      setSuggestion(null);
      setSuggestionAnchor(null);
      suppressAutocompleteRef.current = true;
      setMathInput(next);
      onChange(block.id, { ...block, type: 'math', latex: next } as import('@/features/content-studio/questions/types/Question').ContentBlock);
      setMathCursor(caret);
      onOpenSystemBuilder?.();
      return;
    }
    const insertion = item.insertion ?? item.command;
    const caretInInsertion = item.insertionPlaceholders?.[0] ?? insertion.length;
    const { text: next, caret } = replaceCommandToken(
      el.value,
      suggestion.tokenStart,
      suggestion.tokenEnd,
      insertion,
      caretInInsertion,
    );

    setSuggestion(null);
    setSuggestionAnchor(null);
    suppressAutocompleteRef.current = true;
    setMathInput(next);
    onChange(block.id, { ...block, type: 'math', latex: next } as import('@/features/content-studio/questions/types/Question').ContentBlock);
    setMathCursor(caret);
  }, [suggestion, onChange, block.id, onOpenSystemBuilder]);

  const navigateSuggestion = useCallback((direction: -1 | 1) => {
    if (suggestion == null) return;
    setSuggestion((prev) => {
      if (!prev) return null;
      const next = prev.selected + direction;
      if (next < 0 || next >= prev.items.length) return prev;
      return { ...prev, selected: next };
    });
  }, [suggestion]);

  const handleKeyDown = useCallback((e: ReactKeyboardEvent) => {
    if (suggestion != null) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        navigateSuggestion(1);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        navigateSuggestion(-1);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        acceptSuggestion(suggestion.selected);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSuggestion(null);
        setSuggestionAnchor(null);
        return;
      }
    }
    // Block-level navigation (handled by parent)
  }, [suggestion, navigateSuggestion, acceptSuggestion]);

  // Render block based on type
  if (block.type === 'text') {
    return (
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          gap: 0.5,
          width: '100%',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.25 }}>
          <Typography variant="caption" sx={{ color: S.textMuted, fontWeight: 600, fontSize: '0.75rem' }}>
            Текст
          </Typography>
          {!readOnly && (
            <IconButton
              size="small"
              onClick={() => onRemove(block.id)}
              sx={{ ml: 'auto', p: 0.25, color: S.textMuted, '&:hover': { color: '#EF4444' } }}
            >
              <DeleteIcon fontSize="small" />
            </IconButton>
          )}
        </Box>
        <TextField
          value={block.value}
          onChange={(e) => onChange(block.id, { ...block, value: e.target.value })}
          placeholder="Введите текст..."
          fullWidth
          size="small"
          multiline
          rows={3}
          disabled={readOnly}
          sx={{
            '& .MuiInputBase-root': { bgcolor: S.bgPrimary, borderRadius: `${S.radius.sm}px` },
            '& textarea': { color: S.textPrimary, fontFamily: 'inherit' },
          }}
        />
      </Box>
    );
  }

  if (block.type === 'math') {
    return (
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          gap: 0.5,
          width: '100%',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.25 }}>
          {!readOnly && (
            <>
              <IconButton
                size="small"
                onClick={() => onRemove(block.id)}
                sx={{ ml: 'auto', p: 0.25, color: S.textMuted, '&:hover': { color: '#EF4444' } }}
              >
                <DeleteIcon fontSize="small" />
              </IconButton>
            </>
          )}
        </Box>

        <Box sx={{ position: 'relative' }}>
          <TextField
            inputRef={mathInputRef}
            value={mathInput}
            onChange={(e) => {
              const next = e.target.value;
              setMathInput(next);
              onChange(block.id, { ...block, type: 'math', latex: next } as import('@/features/content-studio/questions/types/Question').ContentBlock);
              syncAutocomplete(e.target);
            }}
            onFocus={() => onFocusMathBlock(block.id)}
            onBlur={(event) => {
              // Keep the autocomplete session alive when focus moves to the portal
              if (suggestion != null) return;
              onBlurMathBlock();
            }}
            inputProps={{
              onKeyDown: handleKeyDown,
              onKeyUp: handleMathKeyUp,
              onClick: syncMathCaret,
              onSelect: syncMathCaret,
              'aria-label': 'Математическое выражение (LaTeX)',
            }}
            placeholder='Введите LaTeX-формулу...'
            fullWidth
            size="small"
            disabled={readOnly}
            sx={{
              '& .MuiInputBase-root': { bgcolor: S.bgPrimary, borderRadius: `${S.radius.sm}px` },
              '& input': { color: S.textPrimary, fontFamily: 'monospace', cursor: 'text' },
            }}
          />
          
          {/* Fraction hint */}
          {fractionHint && (
            <Typography variant="caption" sx={{ position: 'absolute', bottom: -18, left: 0, color: S.accent, fontSize: '0.65rem', whiteSpace: 'nowrap' }}>
              {FRACTION_HINT_TEXT[fractionHint]}
            </Typography>
          )}
        </Box>

        {/* KaTeX Preview */}
        {mathInput.trim() && (
          <Box sx={{ mt: 0.5, p: 1, bgcolor: S.bgElevated, borderRadius: `${S.radius.sm}px`, border: `1px solid ${S.border}` }}>
            <Typography variant="caption" sx={{ color: S.textMuted, fontWeight: 600, display: 'block', mb: 0.5 }}>
              Предпросмотр:
            </Typography>
            <EquationPreview latex={mathInput} displayMode={false} />
          </Box>
        )}

        {/* Autocomplete Portal */}
        {suggestion != null && suggestionAnchor != null && (
          <MathAutocomplete
            open={true}
            items={suggestion.items}
            selectedIndex={suggestion.selected}
            anchorEl={suggestionAnchor}
            portalContainer={autocompletePortalContainer}
            onPick={acceptSuggestion}
            onClose={handleAutocompleteClose}
          />
        )}
      </Box>
    );
  }

  if (block.type === 'answer_placeholder') {
    return (
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          gap: 0.5,
          width: '100%',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.25 }}>
          <Typography variant="caption" sx={{ color: S.textMuted, fontWeight: 600, fontSize: '0.75rem' }}>
            Ответ #{placeholderIndex ?? index + 1}
          </Typography>
          {!readOnly && (
            <IconButton
              size="small"
              onClick={() => onRemove(block.id)}
              sx={{ ml: 'auto', p: 0.25, color: S.textMuted, '&:hover': { color: '#EF4444' } }}
            >
              <DeleteIcon fontSize="small" />
            </IconButton>
          )}
        </Box>
        <Box
          ref={(el: HTMLDivElement | null) => {
            if (!gapCardRefs) return;
            if (el) gapCardRefs.current.set(block.id, el);
            else gapCardRefs.current.delete(block.id);
          }}
          onMouseDown={(e: React.MouseEvent) => {
            if ((e.target as HTMLElement).closest('input, button, textarea, [role="button"]')) return;
            onFocusPlaceholder(block.id);
          }}
          style={{
            borderRadius: '6px',
            transformOrigin: 'center center',
            cursor: 'pointer',
            transition: 'border-color 0.15s ease, background-color 0.15s ease',
            border: `1px solid ${focusedPlaceholderId === block.id ? '#10B981' : 'rgba(255,255,255,0.15)'}`,
            backgroundColor: focusedPlaceholderId === block.id ? 'rgba(16,185,129,0.1)' : '#16181D',
          }}
        >
          <Box sx={{ p: 1, borderRadius: '6px' }}>
            <Typography variant="body2" sx={{ color: S.textPrimary }}>
              Тип: {block.expectedType}
            </Typography>
          </Box>
        </Box>
      </Box>
    );
  }

  if (block.type === 'image') {
    return (
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          gap: 0.5,
          width: '100%',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.25 }}>
          <Typography variant="caption" sx={{ color: S.textMuted, fontWeight: 600, fontSize: '0.75rem' }}>
            Изображение
          </Typography>
          {!readOnly && (
            <IconButton
              size="small"
              onClick={() => onRemove(block.id)}
              sx={{ ml: 'auto', p: 0.25, color: S.textMuted, '&:hover': { color: '#EF4444' } }}
            >
              <DeleteIcon fontSize="small" />
            </IconButton>
          )}
        </Box>
        <TextField
          value={block.url}
          onChange={(e) => onChange(block.id, { ...block, url: e.target.value })}
          placeholder="URL изображения"
          fullWidth
          size="small"
          disabled={readOnly}
          sx={{
            '& .MuiInputBase-root': { bgcolor: S.bgPrimary, borderRadius: `${S.radius.sm}px` },
            '& input': { color: S.textPrimary },
          }}
        />
        {block.caption && (
          <TextField
            value={block.caption}
            onChange={(e) => onChange(block.id, { ...block, caption: e.target.value })}
            placeholder="Подпись (опционально)"
            fullWidth
            size="small"
            disabled={readOnly}
            sx={{
              '& .MuiInputBase-root': { bgcolor: S.bgPrimary, borderRadius: `${S.radius.sm}px` },
              '& input': { color: S.textPrimary },
            }}
          />
        )}
      </Box>
    );
  }

  return (
    <Box sx={{ p: 1, border: `1px dashed ${S.border}`, borderRadius: `${S.radius.sm}px`, textAlign: 'center' }}>
      <Typography variant="body2" sx={{ color: S.textMuted }}>
        Неизвестный тип блока: {block.type}
      </Typography>
    </Box>
  );
});

BlockEditor.displayName = 'BlockEditor';

export { BlockEditor, MathToolbarInline };
