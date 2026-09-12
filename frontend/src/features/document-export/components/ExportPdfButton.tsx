import { useState, useCallback, type ReactNode } from 'react';
import {
  Button,
  ButtonGroup,
  Menu,
  MenuItem,
  ListItemText,
  Divider,
  Tooltip,
  CircularProgress,
} from '@mui/material';
import {
  PictureAsPdf as PdfIcon,
  ArrowDropDown as ArrowDropDownIcon,
  School as SchoolIcon,
  Grading as GradingIcon,
} from '@mui/icons-material';
import type { ExportAudience } from '../types/ExportDocument';

export type ExportScope = 'all' | 'selected';

interface ExportPdfButtonProps {
  onExport: (audience: ExportAudience, scope: ExportScope) => void | Promise<void>;
  isExporting: boolean;
  disabled?: boolean;
  /** When true, "Selected questions" option is available */
  hasSelection?: boolean;
  /** Number of selected questions — shown in menu label */
  selectedCount?: number;
}

export function ExportPdfButton({
  onExport,
  isExporting,
  disabled = false,
  hasSelection = false,
  selectedCount = 0,
}: ExportPdfButtonProps): ReactNode {
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const menuOpen = menuAnchor != null;

  const handleMainClick = useCallback(() => {
    if (isExporting || disabled) return;
    void onExport('STUDENT', 'all');
  }, [onExport, isExporting, disabled]);

  const handleMenuOpen = useCallback((e: React.MouseEvent<HTMLElement>) => {
    e.stopPropagation();
    setMenuAnchor(e.currentTarget);
  }, []);

  const handleMenuClose = useCallback(() => {
    setMenuAnchor(null);
  }, []);

  const handleSelectOption = useCallback(
    (audience: ExportAudience, scope: ExportScope) => {
      handleMenuClose();
      if (isExporting || disabled) return;
      if (scope === 'selected' && !hasSelection) return;
      void onExport(audience, scope);
    },
    [onExport, isExporting, disabled, hasSelection, handleMenuClose],
  );

  const isDisabled = isExporting || disabled;

  return (
    <>
      <Tooltip title={isExporting ? 'Генерация PDF…' : 'Скачать PDF'}>
        <span>
          <ButtonGroup size="small" variant="outlined" disabled={isDisabled} sx={{ flexShrink: 0 }}>
            <Button
              startIcon={isExporting ? <CircularProgress size={14} /> : <PdfIcon />}
              onClick={handleMainClick}
              aria-label="Экспорт PDF для учеников"
            >
              {isExporting ? 'Генерация…' : 'Экспорт PDF'}
            </Button>
            <Button
              size="small"
              aria-label="Параметры экспорта"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={handleMenuOpen}
              sx={{ minWidth: 0, px: 0.75 }}
            >
              <ArrowDropDownIcon />
            </Button>
          </ButtonGroup>
        </span>
      </Tooltip>

      <Menu
        anchorEl={menuAnchor}
        open={menuOpen}
        onClose={handleMenuClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
      >
        {/* Scope: All questions — Student */}
        <MenuItem onClick={() => handleSelectOption('STUDENT', 'all')}>
          <ListItemText primary="Все вопросы" secondary="Для учеников" />
          <SchoolIcon fontSize="small" sx={{ ml: 1, opacity: 0.6 }} />
        </MenuItem>

        {/* Scope: All questions — Teacher */}
        <MenuItem onClick={() => handleSelectOption('TEACHER', 'all')}>
          <ListItemText primary="Все вопросы" secondary="С ответами" />
          <GradingIcon fontSize="small" sx={{ ml: 1, opacity: 0.6 }} />
        </MenuItem>

        <Divider sx={{ my: 0.5 }} />

        {/* Scope: Selected questions — Student */}
        <MenuItem
          onClick={() => handleSelectOption('STUDENT', 'selected')}
          disabled={!hasSelection}
        >
          <ListItemText
            primary={`Выбранные вопросы${hasSelection && selectedCount > 0 ? ` (${selectedCount})` : ''}`}
            secondary="Для учеников"
          />
          <SchoolIcon fontSize="small" sx={{ ml: 1, opacity: 0.6 }} />
        </MenuItem>

        {/* Scope: Selected questions — Teacher */}
        <MenuItem
          onClick={() => handleSelectOption('TEACHER', 'selected')}
          disabled={!hasSelection}
        >
          <ListItemText
            primary={`Выбранные вопросы${hasSelection && selectedCount > 0 ? ` (${selectedCount})` : ''}`}
            secondary="С ответами"
          />
          <GradingIcon fontSize="small" sx={{ ml: 1, opacity: 0.6 }} />
        </MenuItem>
      </Menu>
    </>
  );
}
