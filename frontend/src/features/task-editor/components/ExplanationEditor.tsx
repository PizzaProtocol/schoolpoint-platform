import { memo, useCallback, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Box,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import {
  Edit as EditIcon,
  Visibility as PreviewIcon,
} from '@mui/icons-material';
import { parseExplanation } from './parseExplanation';

interface ExplanationEditorProps {
  value: string;
  onChange: (text: string) => void;
  readOnly?: boolean;
}

function ExplanationPreview({ value }: { value: string }): ReactNode {
  const segments = useMemo(() => parseExplanation(value), [value]);

  if (segments.length === 0) {
    return (
      <Box sx={{ py: 2, textAlign: 'center' }}>
        <Typography variant="body2" color="text.disabled" fontStyle="italic">
          Нет содержимого для предпросмотра
        </Typography>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        py: 1.5,
        px: 1,
        fontSize: '0.9375rem',
        lineHeight: 1.7,
        '& .katex-display': { my: 1, overflowX: 'auto' },
        '& .katex': { fontSize: '1em' },
        '& p': { m: 0 },
        wordBreak: 'break-word',
      }}
    >
      {segments.map((seg, i) => {
        if (seg.type === 'text') {
          // Render each line as a separate paragraph to preserve line breaks
          const lines = seg.content.split('\n');
          return lines.map((line, j) => (
            <Box key={`${i}-${j}`} component="span">
              {j > 0 && <br />}
              {line}
            </Box>
          ));
        }
        return (
          <Box
            key={i}
            dangerouslySetInnerHTML={{ __html: seg.html }}
            sx={{
              display: 'block',
              textAlign: 'center',
              my: 0.5,
            }}
          />
        );
      })}
    </Box>
  );
}

export const ExplanationEditor = memo(function ExplanationEditor({
  value,
  onChange,
  readOnly = false,
}: ExplanationEditorProps): ReactNode {
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [localValue, setLocalValue] = useState(value);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const debouncedOnChange = useCallback(
    (text: string) => {
      onChange(text);
    },
    [onChange],
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const next = e.target.value;
      setLocalValue(next);
      debouncedOnChange(next);
    },
    [debouncedOnChange],
  );

  // Sync external value changes (e.g. undo/redo)
  if (value !== localValue && value !== undefined) {
    setLocalValue(value);
  }

  const handleTabChange = useCallback(
    (_: React.SyntheticEvent, newValue: number) => {
      setMode(newValue === 0 ? 'edit' : 'preview');
    },
    [],
  );

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Tabs
        value={mode === 'edit' ? 0 : 1}
        onChange={handleTabChange}
        sx={{
          minHeight: 36,
          borderBottom: '1px solid',
          borderColor: 'divider',
          '& .MuiTab-root': { minHeight: 36, py: 0, fontSize: '0.8rem', fontWeight: 500 },
        }}
      >
        <Tab
          icon={<EditIcon sx={{ fontSize: 14 }} />}
          iconPosition="start"
          label="Редактор"
        />
        <Tab
          icon={<PreviewIcon sx={{ fontSize: 14 }} />}
          iconPosition="start"
          label="Предпросмотр"
        />
      </Tabs>

      <Box sx={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
        {mode === 'edit' ? (
          <TextField
            inputRef={textareaRef}
            value={localValue}
            onChange={handleChange}
            multiline
            fullWidth
            disabled={readOnly}
            placeholder={'Пошаговое решение:\n2x + 5 = 17\n2x = 12\nx = 6'}
            sx={{
              height: '100%',
              '& .MuiInputBase-root': {
                height: '100%',
                alignItems: 'flex-start',
                p: 1,
              },
              '& textarea': {
                height: '100% !important',
                minHeight: 200,
                fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
                fontSize: '0.85rem',
                lineHeight: 1.6,
                resize: 'none',
              },
            }}
            slotProps={{
              input: {
                disableUnderline: true,
              },
            }}
          />
        ) : (
          <Box sx={{ px: 1 }}>
            <ExplanationPreview value={localValue} />
          </Box>
        )}
      </Box>

      <Box
        sx={{
          px: 1,
          py: 0.75,
          borderTop: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem' }}>
          {'Поддерживаются формулы: $x^2$, $\\frac{a}{b}$, $\\sqrt{x}$, $\\alpha$, $\\le$'}
        </Typography>
      </Box>
    </Box>
  );
});
