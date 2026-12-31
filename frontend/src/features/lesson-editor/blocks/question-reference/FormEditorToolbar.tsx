import type { ReactNode } from 'react';
import { Box, Button, Divider, IconButton, Tooltip, Typography } from '@mui/material';
import UndoIcon from '@mui/icons-material/Undo';
import RedoIcon from '@mui/icons-material/Redo';
import ZoomInIcon from '@mui/icons-material/ZoomIn';
import ZoomOutIcon from '@mui/icons-material/ZoomOut';
import type { EditorMode } from '../../../pdf-form/model/types';
import { ImageDesignToolbar, type ImageDesignTool } from './ImageDesignToolbar';

export interface FormEditorToolbarProps {
  /** Current editor mode. */
  mode: EditorMode;
  onModeChange: (mode: EditorMode) => void;
  /** Hide the Просмотр/Заполнить/Дизайн switch (e.g. composers are always DESIGN). */
  showModes?: boolean;
  /** Disable the Дизайн button (e.g. non-manager preview role). */
  designDisabled?: boolean;
  designDisabledReason?: string;
  /** Undo/Redo state + actions (shared editor history). */
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  /** Hide the history buttons. Defaults to visible. */
  showHistory?: boolean;
  /**
   * Single active tool across field + annotation tools (parents own the
   * mutual exclusion). `null` hides the whole tools section.
   */
  activeTool: ImageDesignTool | null;
  onToolChange: (tool: ImageDesignTool) => void;
  /** Hide the Выбор/Текст/Флажок section (default visible when tools are shown). */
  showFieldTools?: boolean;
  /** Hide the Pencil/Brush/Highlight/Eraser section (default visible when tools are shown). */
  showAnnotationTools?: boolean;
  /** Tools rendered disabled (e.g. CHECKBOX where creation supports TEXT only). */
  disabledTools?: ImageDesignTool[];
  disabledReason?: string;
  /** Tools not rendered at all (e.g. HIGHLIGHT where unsupported). */
  hiddenTools?: ImageDesignTool[];
  /** Hide the auto-detect button. Defaults to hidden (opt-in per surface). */
  showDetect?: boolean;
  onDetect?: () => void;
  detecting?: boolean;
  /** Zoom controls (rendered when onZoomIn is provided). */
  zoom?: number;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onZoomReset?: () => void;
  /** Trailing status content (counters, selection badge, hints). */
  meta?: ReactNode;
  /** Extra action buttons (save, change file, …). */
  actions?: ReactNode;
  disabled?: boolean;
}

const MODES: ReadonlyArray<{ mode: EditorMode; label: string }> = [
  { mode: 'VIEW', label: 'Просмотр' },
  { mode: 'FILL', label: 'Заполнить' },
  { mode: 'DESIGN', label: 'Дизайн' },
];

/**
 * Unified toolbar for form editors (PDF + IMAGE, cards + composers).
 *
 * Row order is fixed everywhere: modes | history | field+annotation tools |
 * detect | zoom | meta | actions. Surfaces opt sections in/out via props but
 * never reorder them, so muscle memory transfers between file types.
 *
 * Authoring sections (history, field/annotation tools, detect) live ONLY in
 * FILL. DESIGN and VIEW render navigation/zoom only: DESIGN must not contain
 * field editing or text creation, and VIEW is read-only.
 *
 * The tools section reuses {@link ImageDesignToolbar} 1:1 (labels, aria,
 * behavior); this component only adds the shared frame around it.
 */
export function FormEditorToolbar({
  mode,
  onModeChange,
  showModes = true,
  designDisabled = false,
  designDisabledReason,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  showHistory = true,
  activeTool,
  onToolChange,
  showFieldTools = true,
  showAnnotationTools = true,
  disabledTools = [],
  disabledReason,
  hiddenTools = [],
  showDetect = false,
  onDetect,
  detecting = false,
  zoom,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  meta,
  actions,
  disabled = false,
}: FormEditorToolbarProps): ReactNode {
  // Строгое правило по вкладкам (композеры Image/PDF):
  // - Заполнить: режимы | история | инструменты создания (Выбор/Текст/Флажок) +
  //   рисование + detect | зум | инфо.
  // - Дизайн: только навигация (режимы), зум и инфо — БЕЗ работы с полями,
  //   добавления текста и автопоиска.
  // - Просмотр: только навигация (режимы), зум и инфо.
  const isAuthoringMode = mode === 'FILL';
  const showModesSection = showModes;
  const showHistorySection = showHistory && isAuthoringMode;
  const showToolsSection = activeTool != null && isAuthoringMode;
  const showZoomSection = zoom != null && onZoomIn && onZoomOut;
  const hasLeadingSection = showModesSection || showHistorySection || showToolsSection;
  return (
    <Box
      data-testid="form-editor-toolbar"
      sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap' }}
    >
      {showModesSection && (
        <>
          <Box sx={{ display: 'flex', gap: 0.25, border: '1px solid', borderColor: 'divider', borderRadius: 1, p: 0.25, bgcolor: 'background.default' }}>
            {MODES.map(({ mode: m, label }) => {
              const active = mode === m;
              const isDisabled = disabled || (m === 'DESIGN' && designDisabled);
              const title = m === 'DESIGN' && designDisabled && designDisabledReason
                ? designDisabledReason
                : label;
              return (
                <Tooltip key={m} title={title} placement="bottom">
                  <span>
                    <Button
                      size="small"
                      disabled={isDisabled}
                      variant={active ? 'contained' : 'text'}
                      onClick={() => onModeChange(m)}
                      aria-label={label}
                      aria-pressed={active}
                      sx={{ px: 1, py: 0.25, minWidth: 48, borderRadius: 0.75, fontWeight: 500, fontSize: '0.78rem', textTransform: 'none', ...(active ? { bgcolor: 'primary.main', color: 'primary.contrastText' } : { color: 'text.secondary' }) }}
                    >
                      {label}
                    </Button>
                  </span>
                </Tooltip>
              );
            })}
          </Box>
          {(showHistorySection || showToolsSection || showZoomSection) && (
            <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
          )}
        </>
      )}
      {showHistorySection && (
        <>
          <Tooltip title="Отменить (Ctrl+Z)" placement="bottom">
            <span>
              <IconButton
                size="small"
                onClick={onUndo}
                disabled={disabled || !canUndo}
                aria-label="Отменить"
              >
                <UndoIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title="Повторить (Ctrl+Shift+Z)" placement="bottom">
            <span>
              <IconButton
                size="small"
                onClick={onRedo}
                disabled={disabled || !canRedo}
                aria-label="Повторить"
              >
                <RedoIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
          {(showToolsSection || showZoomSection) && (
            <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
          )}
        </>
      )}
      {showToolsSection && (
        <ImageDesignToolbar
          activeTool={activeTool}
          onToolChange={onToolChange}
          onDetect={onDetect ?? (() => {})}
          detecting={detecting}
          disabled={disabled}
          disabledTools={disabledTools}
          disabledReason={disabledReason}
          hiddenTools={hiddenTools}
          showDetect={showDetect}
          showFieldTools={showFieldTools}
          showAnnotationTools={showAnnotationTools}
        />
      )}
      {showZoomSection && (
        <>
          {hasLeadingSection && (
            <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
          )}
          <IconButton size="small" onClick={onZoomOut} disabled={disabled || zoom <= 0.5} aria-label="Уменьшить">
            <ZoomOutIcon fontSize="small" />
          </IconButton>
          <Typography
            variant="caption"
            sx={{ minWidth: 42, textAlign: 'center', cursor: 'pointer', userSelect: 'none' }}
            onClick={onZoomReset}
          >
            {Math.round(zoom * 100)}%
          </Typography>
          <IconButton size="small" onClick={onZoomIn} disabled={disabled || zoom >= 2} aria-label="Увеличить">
            <ZoomInIcon fontSize="small" />
          </IconButton>
        </>
      )}
      {meta}
      {actions}
    </Box>
  );
}
