import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Box, IconButton, Tooltip, Menu, MenuItem, ListItemIcon, ListItemText } from '@mui/material';
import { alpha } from '@mui/material/styles';
import {
  FormatBold as BoldIcon,
  FormatItalic as ItalicIcon,
  FormatUnderlined as UnderlineIcon,
  StrikethroughS as StrikeIcon,
  Code as CodeIcon,
  Functions as MathIcon,
  Link as LinkIcon,
  Input as InputIcon,
  Highlight as HighlightIcon,
} from '@mui/icons-material';
import type { InlineMark } from '../model/types';
import type { SelectionMarkState, LegacySelectionState } from '../model/textSelection';
import type { MathDetectionResult } from '../model/mathDetector';
import { CALLOUT_VARIANTS, CALLOUT_DEFINITIONS, type CalloutVariant } from '../model/calloutRegistry';
import type { InlineIconDefinition } from '../model/inlineIconRegistry';
import { TextColorPicker } from './TextColorPicker';
import { FontSizePicker } from './FontSizePicker';
import { InlineIconPicker } from './InlineIconPicker';

export interface TextFormattingToolbarProps {
  /** Live selection mark state from model/textSelection (never owned here). */
  marks: SelectionMarkState;
  onToggleLegacyMark(mark: InlineMark): void;
  onSetTextColor(color: string): void;
  onClearTextColor(): void;
  onSetFontSize(value: number): void;
  onClearFontSize(): void;
  onLinkClick(event: React.MouseEvent): void;
  /** Report whether any picker popover is open (parent keeps the toolbar mounted on blur). */
  onPickerOpenChange(open: boolean): void;
  /** Optional mousedown hook — the parent editor snapshots its live selection here. */
  onMouseDown?(event: React.MouseEvent<HTMLDivElement>): void;
  /**
   * Convert the current selection into a MATH block. Present only on TEXT
   * blocks on the canvas — QUOTE/CALLOUT/HEADING and the document editor do
   * not offer the operation.
   */
  onConvertToMath?(): void;
  /** Live math detection result — drives button tooltip and visual hint.
   *  Button is enabled whenever a valid selection exists (isMath controls the hint). */
  mathDetection?: MathDetectionResult;
  /**
   * Insert an inline answer placeholder at the cursor position.
   * Present only in the Task Editor for INPUT question types.
   */
  onInsertInlineAnswer?(): void;
  /** Insert an inline blank (Cloze) at cursor — Lesson Editor TEXT blocks. */
  onInsertInlineBlank?(): void;
  /**
   * Insert an inline highlight at the cursor position.
   * Present in the Lesson Editor for TEXT/QUOTE/CALLOUT blocks.
   */
  onInsertHighlight?(variant: CalloutVariant): void;
  /**
   * Insert an inline icon at the cursor position.
   * Present in the Lesson Editor for TEXT/QUOTE/CALLOUT blocks.
   */
  onInsertIcon?(iconId: InlineIconDefinition['id']): void;
}

const MARK_COMMANDS: ReadonlyArray<{ mark: InlineMark; icon: ReactNode; title: string }> = [
  { mark: 'bold', icon: <BoldIcon fontSize="small" />, title: 'Жирный' },
  { mark: 'italic', icon: <ItalicIcon fontSize="small" />, title: 'Курсив' },
  { mark: 'underline', icon: <UnderlineIcon fontSize="small" />, title: 'Подчёркнутый' },
  { mark: 'strikethrough', icon: <StrikeIcon fontSize="small" />, title: 'Зачёркнутый' },
  { mark: 'inlineCode', icon: <CodeIcon fontSize="small" />, title: 'Код' },
];

function pressedState(state: LegacySelectionState): 'true' | 'false' | 'mixed' {
  return state === 'active' ? 'true' : state === 'mixed' ? 'mixed' : 'false';
}

/** Compact fixed 32×32 square used by every toolbar button (marks, color, link). */
const BUTTON_SX = { width: 32, height: 32, minWidth: 32, p: 0.5 };

function LegacyMarkButton({
  icon,
  ariaLabel,
  state,
  onClick,
}: {
  icon: ReactNode;
  ariaLabel: string;
  state: LegacySelectionState;
  onClick(): void;
}): React.JSX.Element {
  return (
    <Tooltip title={ariaLabel}>
      <IconButton
        size="small"
        aria-label={ariaLabel}
        aria-pressed={pressedState(state)}
        data-state={state}
        onClick={onClick}
        sx={{
          ...BUTTON_SX,
          ...(state === 'active' && {
            bgcolor: 'primary.main',
            color: 'primary.contrastText',
            '&:hover': { bgcolor: 'primary.dark', color: 'primary.contrastText' },
          }),
          ...(state === 'mixed' && {
            bgcolor: (theme) => alpha(theme.palette.primary.main, 0.14),
            color: 'primary.main',
            '&:hover': { bgcolor: (theme) => alpha(theme.palette.primary.main, 0.22) },
          }),
        }}
      >
        {icon}
      </IconButton>
    </Tooltip>
  );
}

/** 1px vertical divider between control groups. String width on purpose: a
 *  numeric sx width (e.g. `width: 1`) resolves to 100% via the MUI sizing
 *  transform and forces the flex row to wrap. */
function ToolbarDivider(): React.JSX.Element {
  return <Box sx={{ width: '1px', height: 20, bgcolor: 'divider', mx: 0.75, flexShrink: 0 }} />;
}

/** Σ convert-to-math control — variant A: `preventDefault()` on the span's
 *  onMouseDown mirrors what the Toolbar Box does for every other button.
 *  Without it the browser's default mousedown action moves focus to the
 *  IconButton, the contentEditable blurs, the toolbar unmounts and the click
 *  is lost. `stopPropagation` prevents ReactFlow drag. `.nodrag/.nopan`
 *  additionally excludes from XYDrag filter. */
function MathControl({
  isMath,
  onConvertToMath,
}: {
  isMath: boolean;
  onConvertToMath(): void;
}): React.JSX.Element {
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  return (
    <Tooltip title={isMath ? 'Похоже на математическое выражение' : 'Преобразовать в формулу'} disableInteractive>
      <span
        className="nodrag nopan"
        onMouseDown={(event) => {
          event.stopPropagation();
          event.preventDefault();
        }}
        onClick={(event) => {
          event.stopPropagation();
          onConvertToMath();
        }}
      >
        <IconButton
          ref={buttonRef}
          className="nodrag nopan"
          size="small"
          aria-label={isMath ? 'Преобразовать математическое выражение' : 'Преобразовать в формулу'}
          tabIndex={-1}
          sx={{
            ...BUTTON_SX,
            ...(isMath && {
              bgcolor: (theme) => alpha(theme.palette.primary.main, 0.14),
              color: 'primary.main',
              '&:hover': { bgcolor: (theme) => alpha(theme.palette.primary.main, 0.22) },
            }),
          }}
        >
          <MathIcon fontSize="small" />
        </IconButton>
      </span>
    </Tooltip>
  );
}

/**
 * Formatting bar for the editable rich-text surface — a single source of
 * truth for the toolbar: the selection mark state computed by
 * model/textSelection via getSelectionMarks(range, root). Legacy marks,
 * textColor, fontSize and the link action all live here; the component never
 * owns formatting state and never mutates the DOM — it only forwards
 * callbacks to the selection engine.
 */
export function TextFormattingToolbar({
  marks,
  onToggleLegacyMark,
  onSetTextColor,
  onClearTextColor,
  onSetFontSize,
  onClearFontSize,
  onLinkClick,
  onPickerOpenChange,
  onMouseDown,
  onConvertToMath,
  onInsertInlineAnswer,
  onInsertInlineBlank,
  onInsertHighlight,
  onInsertIcon,
  mathDetection = { isMath: false, confidence: 0 },
}: TextFormattingToolbarProps): React.JSX.Element {
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [fontSizePickerOpen, setFontSizePickerOpen] = useState(false);
  const [highlightMenuAnchor, setHighlightMenuAnchor] = useState<HTMLElement | null>(null);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);

  useEffect(() => {
    onPickerOpenChange(colorPickerOpen || fontSizePickerOpen || highlightMenuAnchor != null || iconPickerOpen);
  }, [colorPickerOpen, fontSizePickerOpen, highlightMenuAnchor, iconPickerOpen, onPickerOpenChange]);

  return (
    <Box
      data-formatting-toolbar
      className="nodrag nopan"
      sx={{
        // One horizontal row inside the shared editor shell — never its own
        // card: no background/border/radius/shadow here, only the divider
        // line that separates the controls from the editing surface below.
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'nowrap',
        gap: 0.25,
        width: '100%',
        boxSizing: 'border-box',
        height: 44,
        px: 1,
        py: 0.5,
        borderBottom: '1px solid',
        borderColor: 'divider',
        // Narrow blocks: the bar itself may scroll horizontally, the canvas
        // and the surrounding layout never wrap or grow.
        overflowX: 'auto',
        overflowY: 'hidden',
        scrollbarWidth: 'none',
        '&::-webkit-scrollbar': { display: 'none' },
      }}
      onMouseDown={(event) => {
        event.preventDefault();
        onMouseDown?.(event);
      }}
    >
      {MARK_COMMANDS.map(({ mark, title, icon }) => (
        <LegacyMarkButton
          key={mark}
          ariaLabel={title}
          icon={icon}
          state={marks[mark]}
          onClick={() => onToggleLegacyMark(mark)}
        />
      ))}
      <ToolbarDivider />
      <TextColorPicker
        color={marks.textColor}
        onChange={onSetTextColor}
        onClear={onClearTextColor}
        onOpenChange={setColorPickerOpen}
      />
      <FontSizePicker
        size={marks.fontSize}
        onChange={onSetFontSize}
        onClear={onClearFontSize}
        onOpenChange={setFontSizePickerOpen}
      />
      <ToolbarDivider />
      {onConvertToMath != null && (
        <>
          <MathControl isMath={mathDetection.isMath} onConvertToMath={onConvertToMath} />
          <ToolbarDivider />
        </>
      )}
      {onInsertInlineAnswer != null && (
        <>
          <Tooltip title="Вставить поле ответа">
            <IconButton
              size="small"
              aria-label="Вставить поле ответа"
              onClick={onInsertInlineAnswer}
              sx={BUTTON_SX}
            >
              <InputIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <ToolbarDivider />
        </>
      )}
      {onInsertInlineBlank != null && (
        <>
          <Tooltip title="Вставить пропуск">
            <IconButton
              size="small"
              aria-label="Вставить пропуск"
              onClick={onInsertInlineBlank}
              sx={BUTTON_SX}
            >
              <InputIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <ToolbarDivider />
        </>
      )}
      {onInsertHighlight != null && (
        <>
          <Tooltip title="Выделение">
            <IconButton
              size="small"
              aria-label="Выделение"
              aria-haspopup="menu"
              onClick={(e) => setHighlightMenuAnchor(e.currentTarget)}
              sx={BUTTON_SX}
            >
              <HighlightIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Menu
            anchorEl={highlightMenuAnchor}
            open={highlightMenuAnchor != null}
            onClose={() => setHighlightMenuAnchor(null)}
            slotProps={{ paper: { sx: { minWidth: 180 } } }}
          >
            {CALLOUT_VARIANTS.map((variant) => {
              const def = CALLOUT_DEFINITIONS[variant];
              return (
                <MenuItem
                  key={variant}
                  onClick={() => {
                    onInsertHighlight(variant);
                    setHighlightMenuAnchor(null);
                  }}
                >
                  <ListItemIcon sx={{ minWidth: 28 }}>
                    <Box
                      component="img"
                      src={def.asset}
                      alt=""
                      aria-hidden="true"
                      sx={{ width: 20, height: 20 }}
                    />
                  </ListItemIcon>
                  <ListItemText primary={def.label} />
                </MenuItem>
              );
            })}
          </Menu>
          <ToolbarDivider />
        </>
      )}
      {onInsertIcon != null && (
        <InlineIconPicker onSelect={onInsertIcon} onOpenChange={setIconPickerOpen} />
      )}
      <Tooltip title="Ссылка">
        <IconButton size="small" aria-label="Ссылка" onClick={onLinkClick} sx={BUTTON_SX}>
          <LinkIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    </Box>
  );
}
