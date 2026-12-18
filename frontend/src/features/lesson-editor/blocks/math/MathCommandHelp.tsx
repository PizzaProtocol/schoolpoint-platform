import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Box, Button, IconButton, Popover, TextField, Tooltip, Typography } from '@mui/material';
import { HelpOutline as HelpIcon } from '@mui/icons-material';
import { searchMathCommands } from './mathCommands';
import type { MathCommandCategory } from './mathCommands';
import { renderLatex } from './renderLatex';

const MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace';

/**
 * Interactive command reference for the MATH block («?» button + Popover).
 *
 * The popover is documentation AND an input tool: every entry shows the
 * command, its KaTeX-rendered result and a «Вставить» button. Insertion
 * happens at the caret position captured in the formula field when the
 * popover opens (see `onCaptureSelection`) — never at the end of the line.
 *
 * Focus contract: the button's mousedown is prevented so the LaTeX field
 * never blurs on open (blur would end the canvas editing session), the
 * popover itself steals no focus, and `onClose` hands focus back to the
 * field. The parent gates its blur handling on `onOpenChange` while the
 * popover is open, because clicking the search box inside the portal moves
 * focus away from the field.
 */
export function MathCommandHelp({
  onCaptureSelection,
  onInsert,
  onClose,
  onOpenChange,
}: {
  /** Called right before the popover opens, while the formula field is still focused. */
  onCaptureSelection(): void;
  /** Insert a command into the formula field at the saved caret position. */
  onInsert(command: string): void;
  /** Called when the popover closes (outside click / Escape). */
  onClose(): void;
  /** Reports popover open state to the editor (gates the blur→end-session path). */
  onOpenChange(open: boolean): void;
}): ReactNode {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [query, setQuery] = useState('');
  const open = Boolean(anchorEl);

  const openHelp = (el: HTMLElement): void => {
    setQuery('');
    onCaptureSelection();
    setAnchorEl(el);
    onOpenChange(true);
  };

  const closeHelp = (): void => {
    setAnchorEl(null);
    onOpenChange(false);
    onClose();
  };

  const sections = useMemo(() => searchMathCommands(query), [query]);

  return (
    <>
      <Tooltip title="Справка по командам формул">
        <IconButton
          size="small"
          aria-label="Справка по командам формул"
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => openHelp(event.currentTarget)}
          sx={{
            alignSelf: 'flex-start',
            mt: 0.25,
            color: 'text.secondary',
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: 1,
            width: 30,
            height: 30,
            '&:hover': { color: 'text.primary' },
          }}
        >
          <HelpIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      <Popover
        open={open}
        anchorEl={anchorEl}
        onClose={closeHelp}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        // The reference is a tool over the formula field: it may take the
        // initial focus (autoFocus, search-first) but must never enforce it —
        // «Вставить» hands the caret back to the formula input and Escape
        // restores it via onClose, so the Modal focus trap must not fight.
        disableEnforceFocus
        disableRestoreFocus
        slotProps={{ paper: { sx: { width: 360, maxWidth: '90vw' } } }}
      >
        <Box sx={{ display: 'flex', flexDirection: 'column', maxHeight: 480 }}>
          <Box sx={{ p: 1.5, pb: 1, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
            <Typography variant="subtitle2">Команды для формул</Typography>
            <Typography variant="caption" color="text.secondary">
              Введите команду в поле формулы и получите математическое выражение.
            </Typography>
            <TextField
              size="small"
              placeholder="Поиск команды..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              slotProps={{ htmlInput: { 'aria-label': 'Поиск команды' } }}
            />
          </Box>
          <Box className="panel-scroll" sx={{ overflowY: 'auto', px: 1.5, pb: 1.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
            {sections.length === 0 ? (
              <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
                Ничего не найдено
              </Typography>
            ) : (
              sections.map((section) => <ReferenceSection key={section.category} section={section} onInsert={onInsert} />)
            )}
          </Box>
        </Box>
      </Popover>
    </>
  );
}

function ReferenceSection({ section, onInsert }: { section: MathCommandCategory; onInsert(command: string): void }): ReactNode {
  return (
    <Box>
      <Typography variant="overline" component="div" sx={{ color: 'text.secondary', lineHeight: 1.6 }}>
        {section.category}
      </Typography>
      {section.compact === true ? (
        <Box sx={{ display: 'flex', flexDirection: 'column' }}>
          {section.items.map((item) => (
            <Box key={item.command + item.name} sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 0.5, py: 0.25 }}>
              <Box component="code" sx={{ fontSize: 12, fontFamily: MONO, minWidth: 64, whiteSpace: 'nowrap' }}>
                {item.command}
              </Box>
              <Box sx={{ flex: 1 }}>
                <CommandPreview latex={item.preview} />
              </Box>
              <Button size="small" onClick={() => onInsert(item.command)} aria-label={`Вставить ${item.name}`}>
                Вставить
              </Button>
            </Box>
          ))}
        </Box>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
          {section.items.map((item) => (
            <Box
              key={item.command + item.name}
              sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, p: 1, bgcolor: 'background.paper' }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                <Typography variant="caption">{item.name}</Typography>
                <Button
                  size="small"
                  onClick={() => onInsert(item.command)}
                  aria-label={`${section.examples === true ? 'Вставить пример' : 'Вставить'} ${item.name}`}
                >
                  {section.examples === true ? 'Вставить пример' : 'Вставить'}
                </Button>
              </Box>
              <Box
                component="code"
                sx={{
                  display: 'block',
                  mt: 0.5,
                  px: 0.75,
                  py: 0.25,
                  fontSize: 12,
                  fontFamily: MONO,
                  bgcolor: 'action.hover',
                  borderRadius: 0.5,
                  overflowX: 'auto',
                  whiteSpace: 'nowrap',
                }}
              >
                {item.command}
              </Box>
              <Box sx={{ mt: 0.5 }}>
                <CommandPreview latex={item.preview} />
              </Box>
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}

/** Inline KaTeX preview of one reference entry, rendered by the real renderer. */
export function CommandPreview({ latex }: { latex: string }): ReactNode {
  const html = useMemo(() => renderLatex(latex, false), [latex]);
  if (html == null) return null;
  return (
    <Box
      dangerouslySetInnerHTML={{ __html: html }}
      sx={{
        '& .katex': { fontSize: '1.1em' },
        overflowX: 'auto',
        display: 'flex',
        alignItems: 'center',
        minHeight: 22,
      }}
    />
  );
}