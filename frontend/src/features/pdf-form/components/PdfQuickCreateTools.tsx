import type { ReactNode } from 'react';
import { Box, Button, Tooltip } from '@mui/material';
import type { EditorMode } from '../model/types';
import type { AnnotationTool } from '../model/annotationTypes';

export interface PdfQuickCreateToolsProps {
  mode: EditorMode;
  annotationTool?: AnnotationTool;
  /** Toggles the 1-click TEXT_BOX tool (Т). Omitted = Т hidden. */
  onAnnotationToolChange?: (tool: AnnotationTool) => void;
  /** Show the 1-click Т text tool across VIEW/FILL/DESIGN (default true). */
  showTextTool?: boolean;
  /** 1-click TEXT field placement tool (+ Поле). Omitted / VIEW = hidden. */
  onFieldPlacementToggle?: () => void;
  fieldPlacementActive?: boolean;
  disabled?: boolean;
  /** Additional quick actions rendered in the same compact group. */
  children?: ReactNode;
}

/**
 * Compact «Т» / «+ Поле» quick-create group shared by `PdfToolbar` (Exercise
 * editor, Lesson PDF block, fullscreen editor) and `InteractivePdfCard`.
 *
 * Unified authoring rule (same as IMG surfaces): creation tools are visible
 * ONLY in FILL. DESIGN must not contain field work/text creation (VIEW is
 * read-only), so both hide «Т», «+ Поле» and any extra authoring actions.
 *
 * Styling, aria labels and test ids intentionally match the Exercise toolbar
 * so both surfaces look and behave the same.
 */
export function PdfQuickCreateTools({
  mode,
  annotationTool = 'SELECT',
  onAnnotationToolChange,
  showTextTool = true,
  onFieldPlacementToggle,
  fieldPlacementActive = false,
  disabled = false,
  children,
}: PdfQuickCreateToolsProps): React.JSX.Element | null {
  if (mode !== 'FILL') return null;
  const showText = showTextTool && onAnnotationToolChange != null;
  const fieldPlacementHandler = onFieldPlacementToggle;
  if (!showText && !fieldPlacementHandler && children == null) return null;

  return (
    <Box
      data-testid="pdf-quick-create-tools"
      sx={{
        display: 'flex',
        gap: 0.25,
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 1,
        p: 0.25,
        bgcolor: 'background.default',
      }}
    >
      {showText && (
        <Tooltip title="Текстовый блок — клик по странице" placement="bottom">
          <span>
            <Button
              size="small"
              data-testid="pdf-text-tool-button"
              variant={annotationTool === 'TEXT_BOX' ? 'contained' : 'text'}
              aria-label="Текст"
              aria-pressed={annotationTool === 'TEXT_BOX'}
              onClick={() => onAnnotationToolChange?.('TEXT_BOX')}
              disabled={disabled}
              sx={{
                px: 1,
                py: 0.25,
                minWidth: 34,
                borderRadius: 0.75,
                fontWeight: 600,
                fontSize: '0.82rem',
                textTransform: 'none',
                ...(annotationTool === 'TEXT_BOX'
                  ? { bgcolor: 'primary.main', color: 'primary.contrastText' }
                  : { color: 'text.secondary' }),
              }}
            >
              Т
            </Button>
          </span>
        </Tooltip>
      )}
      {fieldPlacementHandler && (
        <Tooltip title="Добавить поле ответа кликом по странице" placement="bottom">
          <span>
            <Button
              size="small"
              variant={fieldPlacementActive ? 'contained' : 'text'}
              data-testid="pdf-add-field-tool"
              aria-label="+ Поле"
              aria-pressed={fieldPlacementActive}
              onClick={fieldPlacementHandler}
              disabled={disabled}
              sx={{
                px: 1,
                py: 0.25,
                minWidth: 48,
                borderRadius: 0.75,
                fontWeight: 500,
                fontSize: '0.78rem',
                textTransform: 'none',
                ...(fieldPlacementActive
                  ? { bgcolor: 'primary.main', color: 'primary.contrastText' }
                  : { color: 'text.secondary' }),
              }}
            >
              + Поле
            </Button>
          </span>
        </Tooltip>
      )}
      {children}
    </Box>
  );
}
