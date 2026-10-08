import React from 'react';
import { Box, Button, Divider, IconButton, Tooltip } from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import BrushIcon from '@mui/icons-material/Brush';
import HighlightIcon from '@mui/icons-material/Highlight';
import CleaningServicesIcon from '@mui/icons-material/CleaningServices';
import TextFieldsIcon from '@mui/icons-material/TextFields';
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';

/**
 * DESIGN toolbar for Interactive Image (Phase 9 M3.5).
 * Presentational: single active tool, mutually exclusive by construction
 * (the parent owns one `activeTool` state). Mirrors the Interactive PDF
 * toolbar UX (segmented field tools + icon annotation tools).
 */
export type ImageDesignTool =
  | 'SELECT'
  | 'TEXT'
  | 'CHECKBOX'
  | 'PENCIL'
  | 'BRUSH'
  | 'HIGHLIGHT'
  | 'ERASER'
  | 'TEXT_BOX';

interface ImageDesignToolbarProps {
  activeTool: ImageDesignTool;
  onToolChange: (tool: ImageDesignTool) => void;
  onDetect: () => void;
  detecting?: boolean;
  disabled?: boolean;
  /** Hide Pencil/Brush/Highlight/Eraser/Text. Used by the composer, which has no annotation persistence. */
  showAnnotationTools?: boolean;
  /** Hide the Выбор/Текст/Флажок section (e.g. PDF FILL mode has no field tools). */
  showFieldTools?: boolean;
  /** Hide the auto-detect button (composer exposes detection in its own AppBar). */
  showDetect?: boolean;
  /**
   * Tools rendered disabled (e.g. CHECKBOX for PDF surfaces whose creation
   * path only supports TEXT). Disabled tools never fire onToolChange.
   */
  disabledTools?: ImageDesignTool[];
  /** Tooltip suffix for disabled tools. */
  disabledReason?: string;
  /**
   * Tools not rendered at all (e.g. HIGHLIGHT for PDF surfaces whose
   * annotation path does not support it). Defaults to rendering everything.
   */
  hiddenTools?: ImageDesignTool[];
}

const FIELD_TOOLS: ReadonlyArray<{ tool: ImageDesignTool; label: string }> = [
  { tool: 'SELECT', label: 'Выбор' },
  { tool: 'TEXT', label: 'Текст' },
  { tool: 'CHECKBOX', label: 'Флажок' },
];

export function ImageDesignToolbar({
  activeTool,
  onToolChange,
  onDetect,
  detecting = false,
  disabled = false,
  showAnnotationTools = true,
  showFieldTools = true,
  showDetect = true,
  disabledTools = [],
  disabledReason,
  hiddenTools = [],
}: ImageDesignToolbarProps): React.JSX.Element {
  const isToolDisabled = (tool: ImageDesignTool): boolean =>
    disabled || disabledTools.includes(tool);
  const isToolHidden = (tool: ImageDesignTool): boolean => hiddenTools.includes(tool);

  const annotationBtn = (
    tool: ImageDesignTool,
    title: string,
    Icon: typeof EditIcon,
  ): React.JSX.Element | null => {
    if (isToolHidden(tool)) return null;
    const active = activeTool === tool;
    const toolDisabled = isToolDisabled(tool);
    return (
      <Tooltip title={toolDisabled && disabledReason ? `${title} — ${disabledReason}` : title} placement="bottom">
        <span>
          <IconButton
            size="small"
            onClick={() => onToolChange(tool)}
            aria-label={title}
            aria-pressed={active}
            aria-disabled={toolDisabled || undefined}
            disabled={toolDisabled}
            color={active ? 'primary' : 'default'}
            sx={active ? { bgcolor: 'action.selected' } : undefined}
          >
            <Icon fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
    );
  };

  return (
    <Box data-testid="image-design-toolbar" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
      {showFieldTools && (
      <Box sx={{ display: 'flex', gap: 0.25, border: '1px solid', borderColor: 'divider', borderRadius: 1, p: 0.25, bgcolor: 'background.default' }}>
        {FIELD_TOOLS.map(({ tool, label }) => {
          if (isToolHidden(tool)) return null;
          const active = activeTool === tool;
          const toolDisabled = isToolDisabled(tool);
          return (
            <Button
              key={tool}
              size="small"
              variant={active ? 'contained' : 'text'}
              onClick={() => onToolChange(tool)}
              aria-label={label}
              aria-pressed={active}
              aria-disabled={toolDisabled || undefined}
              disabled={toolDisabled}
              sx={{ px: 1, py: 0.25, minWidth: 48, borderRadius: 0.75, fontWeight: 500, fontSize: '0.78rem', textTransform: 'none', ...(active ? { bgcolor: 'primary.main', color: 'primary.contrastText' } : { color: 'text.secondary' }) }}
            >
              {label}
            </Button>
          );
        })}
      </Box>
      )}
      {showAnnotationTools && (
        <>
          <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
          {annotationBtn('PENCIL', 'Карандаш', EditIcon)}
          {annotationBtn('BRUSH', 'Кисть', BrushIcon)}
          {annotationBtn('HIGHLIGHT', 'Выделение', HighlightIcon)}
          {annotationBtn('ERASER', 'Ластик', CleaningServicesIcon)}
          {annotationBtn('TEXT_BOX', 'Текстовый блок', TextFieldsIcon)}
        </>
      )}
      {showDetect && (
        <>
          <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
          <Tooltip title="Автоматически найти поля" placement="bottom">
            <span>
              <Button
                size="small"
                startIcon={<AutoFixHighIcon />}
                onClick={onDetect}
                disabled={disabled || detecting}
                aria-label="Автоматически найти поля"
                sx={{ textTransform: 'none', fontSize: '0.78rem' }}
              >
                {detecting ? 'Поиск...' : 'Найти поля'}
              </Button>
            </span>
          </Tooltip>
        </>
      )}
    </Box>
  );
}
