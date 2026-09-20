import React from 'react';
import { Box, Button, Divider, IconButton, Menu, MenuItem, Tooltip, Typography, ListItemIcon } from '@mui/material';
import {
  AutoFixHigh as AutoFixIcon,
  ChevronLeft as ChevronLeftIcon,
  ChevronRight as ChevronRightIcon,
  DeleteOutline as DeletePageIcon,
  MoreHoriz as MoreHorizIcon,
  NoteAdd as AddPagesIcon,
  Redo as RedoIcon,
  SaveAlt as SaveIcon,
  Undo as UndoIcon,
  Visibility as VisibilityIcon,
  PictureAsPdf as PdfIcon,
  ZoomIn as ZoomInIcon,
  ZoomOut as ZoomOutIcon,
} from '@mui/icons-material';
import type { EditorMode } from '../model/types';

interface PdfToolbarProps {
  mode: EditorMode;
  onModeChange: (mode: EditorMode) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSaveFillable: () => void;
  onSaveFlatten: () => void;
  pageCount: number;
  currentPage: number;
  onPageChange: (page: number) => void;
  fieldsCount: number;
  isDetecting?: boolean;
  onDetectFields?: () => void;
  /** Source page indices included in the exercise. null = all pages. */
  sourcePageIndices: number[] | null;
  /** Called when user wants to delete the current source page. */
  onDeletePage?: (sourcePageIndex: number) => void;
  /** Called when user wants to add pages from another PDF */
  onAddPages?: () => void;
  isAddingPages?: boolean;
  /** Preview flattened PDF */
  onPreview?: () => void;
  /** Zoom controls (fraction 0.5..2) */
  zoom?: number;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onZoomReset?: () => void;
}

const modes: { key: EditorMode; label: string; tooltip: string }[] = [
  { key: 'VIEW', label: 'Просмотр', tooltip: 'Просмотр документа без редактирования' },
  { key: 'FILL', label: 'Заполнить', tooltip: 'Режим заполнения — ввод ответов и проверка работы полей учеником' },
  { key: 'DESIGN', label: 'Дизайн', tooltip: 'Конструктор полей — добавление, перемещение и настройка интерактивных элементов' },
];

const tooltipSlotProps = {
  tooltip: {
    sx: {
      bgcolor: '#1e293b',
      color: '#f8fafc',
      fontSize: '0.75rem',
      fontWeight: 400,
      lineHeight: 1.4,
      px: 1.25,
      py: 0.75,
      borderRadius: '8px',
      maxWidth: 260,
      textAlign: 'center' as const,
      boxShadow: '0 8px 24px rgba(0,0,0,0.32)',
    },
  },
  arrow: {
    sx: { color: '#1e293b' },
  },
};

export function PdfToolbar({
  mode, onModeChange, canUndo, canRedo, onUndo, onRedo,
  onSaveFillable, onSaveFlatten, pageCount, currentPage,
  onPageChange, fieldsCount, isDetecting, onDetectFields,
  sourcePageIndices, onDeletePage, onAddPages, isAddingPages, onPreview,
  zoom, onZoomIn, onZoomOut, onZoomReset,
}: PdfToolbarProps): React.JSX.Element {
  const effectivePageCount = sourcePageIndices != null ? sourcePageIndices.length : pageCount;
  // CRITICAL: currentSourcePage must be sourcePageIndices[currentPageIndex], NOT sourcePageIndices[0]
  const currentSourcePage = sourcePageIndices != null
    ? sourcePageIndices[currentPage]
    : currentPage;
  const canDeletePage = effectivePageCount > 1 && Boolean(onDeletePage);

  const [anchorEl, setAnchorEl] = React.useState<null | HTMLElement>(null);
  const menuOpen = Boolean(anchorEl);
  const handleMenuOpen = (e: React.MouseEvent<HTMLElement>) => setAnchorEl(e.currentTarget);
  const handleMenuClose = () => setAnchorEl(null);

  // Закрыть меню после действия
  const withClose = (fn?: () => void) => () => {
    handleMenuClose();
    fn?.();
  };

  return (
    <Box
      sx={{
        display: 'flex', alignItems: 'center', gap: 0.5,
        px: 1.5, py: 0.75,
        borderBottom: '1px solid', borderColor: 'divider',
        bgcolor: 'background.paper', flexWrap: 'wrap',
      }}
    >
      {/* ── Mode selector ──────────────────────────── */}
      <Box sx={{
        display: 'flex', gap: 0.5,
        border: '1px solid', borderColor: 'divider',
        borderRadius: 1.5, p: 0.25,
        bgcolor: 'background.default',
      }}>
        {modes.map((m) => {
          const active = mode === m.key;
          return (
            <Tooltip
              key={m.key}
              title={m.tooltip}
              placement="bottom"
              arrow
              enterDelay={250}
              enterNextDelay={200}
              leaveDelay={0}
              slotProps={tooltipSlotProps}
            >
              <span style={{ display: 'inline-flex' }}>
                <Button
                  size="small"
                  variant={active ? 'contained' : 'text'}
                  onClick={() => onModeChange(m.key)}
                  aria-label={m.label}
                  sx={{
                    px: 1.5, py: 0.5,
                    minWidth: 48, borderRadius: 1,
                    fontWeight: 500, fontSize: '0.8rem', textTransform: 'none',
                    ...(active && { bgcolor: 'primary.main', color: 'primary.contrastText', '&:hover': { bgcolor: 'primary.dark' } }),
                    ...(!active && { color: 'text.secondary', '&:hover': { bgcolor: 'action.hover', color: 'primary.main' } }),
                  }}
                >
                  {m.label}
                </Button>
              </span>
            </Tooltip>
          );
        })}
      </Box>

      <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />

      {/* ── Undo / Redo ─────────────────────────────── */}
      <Tooltip title="Отменить" placement="bottom">
        <span>
          <IconButton size="small" onClick={onUndo} disabled={!canUndo} aria-label="Отменить">
            <UndoIcon fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
      <Tooltip title="Повторить" placement="bottom">
        <span>
          <IconButton size="small" onClick={onRedo} disabled={!canRedo} aria-label="Повторить">
            <RedoIcon fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>

      <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />

      {/* ── Page navigation: ‹ 1 / 2 › ──────────────── */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
        <Tooltip title="Предыдущая страница" placement="bottom">
          <span>
            <IconButton
              size="small"
              onClick={() => onPageChange(Math.max(0, currentPage - 1))}
              disabled={currentPage === 0 || effectivePageCount <= 1}
              aria-label="Предыдущая страница"
            >
              <ChevronLeftIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
        <Typography
          variant="body2"
          sx={{
            minWidth: 56,
            textAlign: 'center',
            fontVariantNumeric: 'tabular-nums',
            fontSize: '0.85rem',
            color: 'text.secondary',
            userSelect: 'none',
          }}
        >
          {effectivePageCount > 0 ? `${currentPage + 1} / ${effectivePageCount}` : '—'}
        </Typography>
        <Tooltip title="Следующая страница" placement="bottom">
          <span>
            <IconButton
              size="small"
              onClick={() => onPageChange(Math.min(effectivePageCount - 1, currentPage + 1))}
              disabled={currentPage >= effectivePageCount - 1 || effectivePageCount <= 1}
              aria-label="Следующая страница"
            >
              <ChevronRightIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
      </Box>

      {/* ── Zoom ─────────────────────────────────── */}
      {zoom != null && onZoomIn && onZoomOut && (
        <>
          <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
          <Tooltip title="Уменьшить масштаб" placement="bottom">
            <span>
              <IconButton size="small" onClick={onZoomOut} disabled={zoom <= 0.5} aria-label="Уменьшить масштаб">
                <ZoomOutIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title="Сбросить масштаб" placement="bottom">
            <Button
              size="small"
              onClick={onZoomReset}
              sx={{ minWidth: 48, px: 1, fontSize: '0.8rem', fontVariantNumeric: 'tabular-nums' }}
            >
              {Math.round(zoom * 100)}%
            </Button>
          </Tooltip>
          <Tooltip title="Увеличить масштаб" placement="bottom">
            <span>
              <IconButton size="small" onClick={onZoomIn} disabled={zoom >= 2} aria-label="Увеличить масштаб">
                <ZoomInIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
        </>
      )}

      <Box sx={{ flex: 1 }} />

      {/* ── More (⋯) ───────────────────────────────── */}
      <Tooltip title="Дополнительные действия" placement="bottom">
        <IconButton size="small" onClick={handleMenuOpen} aria-label="Дополнительные действия" aria-haspopup="true" aria-expanded={menuOpen ? 'true' : undefined}>
          <MoreHorizIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      <Menu anchorEl={anchorEl} open={menuOpen} onClose={handleMenuClose} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
        {onDetectFields && (
          <MenuItem onClick={withClose(onDetectFields)} disabled={isDetecting}>
            <ListItemIcon><AutoFixIcon fontSize="small" /></ListItemIcon>
            {isDetecting ? 'Поиск…' : 'Найти поля'}
          </MenuItem>
        )}
        <MenuItem disabled sx={{ opacity: 1, '&.Mui-disabled': { opacity: 1 } }}>
          <ListItemIcon><PdfIcon fontSize="small" color="disabled" /></ListItemIcon>
          <Typography variant="body2" color="text.secondary">{fieldsCount} полей</Typography>
        </MenuItem>

        {onPreview && (
          <MenuItem onClick={withClose(onPreview)}>
            <ListItemIcon><VisibilityIcon fontSize="small" /></ListItemIcon>
            Предпросмотр PDF
          </MenuItem>
        )}

        {/* MUST use currentPage+1 for display, and currentSourcePage for action */}
        <MenuItem
          onClick={withClose(() => onDeletePage?.(currentSourcePage))}
          disabled={!canDeletePage}
          sx={{ color: canDeletePage ? 'error.main' : undefined }}
        >
          <ListItemIcon><DeletePageIcon fontSize="small" color={canDeletePage ? 'error' : 'disabled'} /></ListItemIcon>
          Удалить страницу {currentPage + 1}
        </MenuItem>

        {onAddPages && (
          <MenuItem
            onClick={withClose(() => onAddPages?.())}
            disabled={!!isAddingPages}
          >
            <ListItemIcon><AddPagesIcon fontSize="small" /></ListItemIcon>
            {isAddingPages ? 'Добавление…' : 'Добавить страницы из PDF'}
          </MenuItem>
        )}

        <Divider />

        <MenuItem onClick={withClose(onSaveFillable)}>
          <ListItemIcon><SaveIcon fontSize="small" /></ListItemIcon>
          Сохранить заполняемый
        </MenuItem>
        <MenuItem onClick={withClose(onSaveFlatten)}>
          <ListItemIcon><SaveIcon fontSize="small" color="warning" /></ListItemIcon>
          Отправить (сгладить)
        </MenuItem>
      </Menu>
    </Box>
  );
}
