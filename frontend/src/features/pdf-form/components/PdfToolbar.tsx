import React from 'react';
import { Box, Button, Divider, IconButton, Menu, MenuItem, Select, Tooltip, Typography, ListItemIcon } from '@mui/material';
import {
  AutoFixHigh as AutoFixIcon,
  Brush as BrushIcon,
  CleaningServices as EraserIcon,
  Contrast as ContrastIcon,
  DarkMode as DarkModeIcon,
  DeleteOutline as DeletePageIcon,
  Edit as PencilIcon,
  LightMode as LightModeIcon,
  MoreHoriz as MoreHorizIcon,
  NoteAdd as AddPagesIcon,
  PanTool as SelectIcon,
  Redo as RedoIcon,
  SaveAlt as SaveIcon,
  SettingsBrightness as SystemThemeIcon,
  Undo as UndoIcon,
  Visibility as VisibilityIcon,
  PictureAsPdf as PdfIcon,
  ZoomIn as ZoomInIcon,
  ZoomOut as ZoomOutIcon,
} from '@mui/icons-material';
import { useOptionalThemeMode } from '../../../app/providers/ThemeProvider';
import type { EditorMode } from '../model/types';
import type { AnnotationStyle, AnnotationTool } from '../model/annotationTypes';
import type { PdfThemePreference } from '../model/pdfTheme';
import {
  ANNOTATION_COLORS,
  ANNOTATION_WIDTH_PRESETS,
  ERASER_SIZE_PRESETS,
} from '../model/annotationTypes';
import { TEXT_BOX_FONT_SIZE_OPTIONS } from '../model/textBoxLogic';
import { PdfQuickCreateTools } from './PdfQuickCreateTools';
import { PdfPageNavigation } from './PdfPageNavigation';

interface PdfToolbarProps {
  mode: EditorMode;
  onModeChange: (mode: EditorMode) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  /** Export actions (exercise persistence surface). Absent = the section is
   *  hidden (generic embedding, e.g. a lesson canvas node, has no PDF export).
   *  Optional for backward compatibility: existing exercise callers keep
   *  passing both handlers and see byte-identical UI. */
  onSaveFillable?: () => void;
  onSaveFlatten?: () => void;
  pageCount: number;
  currentPage: number;
  onPageChange: (page: number) => void;
  fieldsCount: number;
  isDetecting?: boolean;
  onDetectFields?: () => void;
  /** 1-click TEXT field placement tool (+ Поле). Optional for compatibility. */
  onFieldPlacementToggle?: () => void;
  fieldPlacementActive?: boolean;
  /** Show the 1-click Т text tool across VIEW/FILL/DESIGN (default true). */
  showTextTool?: boolean;
  /** Selected TEXT_BOX can be converted into an answer field. */
  canMakeFieldFromText?: boolean;
  onMakeFieldFromText?: () => void;
  /** A TEXT_BOX is selected (keeps text color/font controls available). */
  hasSelectedTextBox?: boolean;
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
  /** Active drawing tool (FILL mode). Defaults to SELECT; HIGHLIGHT is unsupported on PDF surfaces. */
  annotationTool?: AnnotationTool;
  onAnnotationToolChange?: (tool: AnnotationTool) => void;
  /** Per-tool stroke styles (PENCIL/BRUSH/TEXT_BOX width carries font size). Enables the color + S/M/L block. */
  annotationStyles?: { PENCIL: AnnotationStyle; BRUSH: AnnotationStyle; TEXT_BOX: AnnotationStyle };
  onAnnotationStyleChange?: (tool: Extract<AnnotationTool, 'PENCIL' | 'BRUSH' | 'TEXT_BOX'>, style: Partial<AnnotationStyle>) => void;
  /** Eraser radius in viewport px. Enables the eraser S/M/L block. */
  eraserRadiusPx?: number;
  onEraserSizeChange?: (radiusPx: number) => void;
  /** Effective TEXT_BOX font size in PDF points (selected box wins, else tool
   *  style). Enables the numeric pt input next to the text color block. */
  textBoxFontSize?: number | null;
  /** Applies a validated pt size (selected box + tool style for new boxes). */
  onTextBoxFontSizeChange?: (fontSize: number) => void;
  /** Effective TEXT_BOX color (selected box wins, else tool style). */
  textBoxColor?: string | null;
  /** Applies a color (selected box + tool style for new boxes). Falls back to
   *  the plain tool-style change when absent (backward compatible). */
  onTextBoxColorChange?: (color: string) => void;
  /**
   * PDF shell theme preference (`system` = follow the SchoolPoint app theme).
   * Both props are optional for backward compatibility: direct `PdfToolbar`
   * consumers that omit the handler see byte-identical UI (no switcher).
   * `PdfEditorCore` and the fullscreen editor always pass both.
   */
  pdfThemePreference?: PdfThemePreference;
  onPdfThemePreferenceChange?: (preference: PdfThemePreference) => void;
  /**
   * Page-content night mode (Phase 3, independent from the shell theme).
   * Optional for backward compatibility: rendered only when the handler is
   * provided. `PdfEditorCore` and the fullscreen editor always pass both.
   */
  pdfNightMode?: boolean;
  onPdfNightModeChange?: (enabled: boolean) => void;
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
  onFieldPlacementToggle, fieldPlacementActive = false, showTextTool = true,
  canMakeFieldFromText = false, onMakeFieldFromText, hasSelectedTextBox = false,
  sourcePageIndices, onDeletePage, onAddPages, isAddingPages, onPreview,
  zoom, onZoomIn, onZoomOut, onZoomReset,
  annotationTool = 'SELECT', onAnnotationToolChange,
  annotationStyles, onAnnotationStyleChange,
  eraserRadiusPx, onEraserSizeChange,
  textBoxFontSize, onTextBoxFontSizeChange,
  textBoxColor, onTextBoxColorChange,
  pdfThemePreference = 'system', onPdfThemePreferenceChange,
  pdfNightMode = false, onPdfNightModeChange,
}: PdfToolbarProps): React.JSX.Element {
  // Effective size: selected box wins, else the tool style (new boxes).
  const effectiveTextSize = textBoxFontSize ?? annotationStyles?.TEXT_BOX.width ?? null;
  const showSizeInOptions =
    effectiveTextSize != null && (TEXT_BOX_FONT_SIZE_OPTIONS as readonly number[]).includes(effectiveTextSize);
  const effectivePageCount = sourcePageIndices != null ? sourcePageIndices.length : pageCount;
  // CRITICAL: currentSourcePage must be sourcePageIndices[currentPageIndex], NOT sourcePageIndices[0]
  const currentSourcePage = sourcePageIndices != null
    ? sourcePageIndices[currentPage]
    : currentPage;
  const canDeletePage = effectivePageCount > 1 && Boolean(onDeletePage);
  const showExportActions = onSaveFillable != null || onSaveFlatten != null;

  // Строгое правило по вкладкам:
  // - Дизайн: режимы | история | создание (Выбор/Текст/Флажок) + рисование | зум | инфо.
  //   «Выбор» доступен как иконка SELECT в инструментах рисования (aria-label «Выбор»),
  //   Текст/Флажок — в сегменте полей. Логика создания PdfPage не трогаем.
  // - Заполнение/Просмотр: только навигация по страницам, зум и инфо (⋯).
  //   История и все инструменты создания/рисования полностью скрыты.
  // Разделители рендерятся только между видимыми секциями (без артефактов).
  const isDesign = mode === 'DESIGN';
  const [anchorEl, setAnchorEl] = React.useState<null | HTMLElement>(null);
  const menuOpen = Boolean(anchorEl);
  const handleMenuOpen = (e: React.MouseEvent<HTMLElement>) => setAnchorEl(e.currentTarget);
  const handleMenuClose = () => setAnchorEl(null);

  // App UI theme (data-sp-theme + MUI palette). Read from the app provider;
  // absent in isolated tests/standalone toolbars, in which case the control
  // is simply not rendered (no crash, no second theme source).
  const appTheme = useOptionalThemeMode();
  const uiThemeIsDark = appTheme?.mode === 'dark';
  const handleToggleUiTheme = React.useCallback(() => {
    if (!appTheme) return;
    appTheme.setPreference(uiThemeIsDark ? 'light' : 'dark');
  }, [appTheme, uiThemeIsDark]);

  // PDF shell theme switcher (display-only; never touches runtime state).
  const [themeAnchorEl, setThemeAnchorEl] = React.useState<null | HTMLElement>(null);
  const themeMenuOpen = Boolean(themeAnchorEl);
  const handleThemeMenuOpen = (e: React.MouseEvent<HTMLElement>) => setThemeAnchorEl(e.currentTarget);
  const handleThemeMenuClose = () => setThemeAnchorEl(null);
  const handleThemeSelect = (next: PdfThemePreference) => () => {
    handleThemeMenuClose();
    onPdfThemePreferenceChange?.(next);
  };
  const ThemePreferenceIcon = pdfThemePreference === 'light' ? LightModeIcon : pdfThemePreference === 'dark' ? DarkModeIcon : SystemThemeIcon;

  // Закрыть меню после действия
  const withClose = (fn?: () => void) => () => {
    handleMenuClose();
    fn?.();
  };

  return (
    <Box
      data-testid="pdf-toolbar"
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

      {/* ── Prominent autodetect (FILL / DESIGN only; hidden in VIEW) ── */}
      {onDetectFields && mode !== 'VIEW' && (
        <Button
          size="small"
          variant="outlined"
          onClick={onDetectFields}
          disabled={isDetecting}
          aria-label="Найти поля"
          startIcon={<AutoFixIcon fontSize="small" />}
          sx={{
            px: 1.25,
            py: 0.4,
            minWidth: 0,
            borderRadius: 1,
            fontWeight: 600,
            fontSize: '0.78rem',
            textTransform: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          {isDetecting ? 'Поиск…' : 'Найти поля'}
        </Button>
      )}

      {/* ── Undo / Redo (только Дизайн) ─────────────────── */}
      {isDesign && (
        <>
          <Tooltip title="Отменить (Ctrl+Z)" placement="bottom">
            <span>
              <IconButton size="small" onClick={onUndo} disabled={!canUndo} aria-label="Отменить">
                <UndoIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title="Повторить (Ctrl+Shift+Z)" placement="bottom">
            <span>
              <IconButton size="small" onClick={onRedo} disabled={!canRedo} aria-label="Повторить">
                <RedoIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>

          <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
        </>
      )}

      {/* ── Drawing tools (DESIGN): конструктор — рисование и текстовые блоки ── */}
      {isDesign && onAnnotationToolChange && (
        <>
          <Box
            data-testid="pdf-annotation-tools"
            sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}
            role="toolbar"
            aria-label="Инструменты рисования"
          >
            {(
              [
                { tool: 'SELECT' as AnnotationTool, title: 'Выбор', Icon: SelectIcon },
                { tool: 'PENCIL' as AnnotationTool, title: 'Карандаш', Icon: PencilIcon },
                { tool: 'BRUSH' as AnnotationTool, title: 'Кисть', Icon: BrushIcon },
                { tool: 'ERASER' as AnnotationTool, title: 'Ластик', Icon: EraserIcon },
              ]
            ).map(({ tool, title, Icon }) => {
              const active = annotationTool === tool;
              return (
                <Tooltip key={tool} title={title} placement="bottom">
                  <span>
                    <IconButton
                      size="small"
                      onClick={() => onAnnotationToolChange(tool)}
                      aria-label={title}
                      aria-pressed={active}
                      color={active ? 'primary' : 'default'}
                      sx={active ? { bgcolor: 'action.selected' } : undefined}
                    >
                      <Icon fontSize="small" />
                    </IconButton>
                  </span>
                </Tooltip>
              );
            })}
          </Box>

          {/* ── Stroke color + S/M/L (PENCIL/BRUSH): mirrors InteractiveImageCard ── */}
          {(annotationTool === 'PENCIL' || annotationTool === 'BRUSH') && annotationStyles && onAnnotationStyleChange && (
            <>
              <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
              <Box
                data-testid="pdf-stroke-colors"
                sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}
                role="toolbar"
                aria-label="Цвет штриха"
              >
                {ANNOTATION_COLORS.map((c) => {
                  const isSelected = annotationStyles[annotationTool]?.color?.toLowerCase() === c.value.toLowerCase();
                  return (
                    <Tooltip key={c.value} title={c.label} placement="bottom">
                      <span>
                        <IconButton
                          size="small"
                          aria-label={`Color ${c.label}`}
                          aria-pressed={isSelected}
                          onClick={() => onAnnotationStyleChange(annotationTool, { color: c.value })}
                          sx={{ width: 18, height: 18, p: 0, bgcolor: c.value, border: isSelected ? '2px solid' : '1px solid', borderColor: isSelected ? 'primary.main' : c.value === '#000000' || c.value === '#FFFFFF' ? 'rgba(255,255,255,0.35)' : 'divider', '&:hover': { bgcolor: c.value, opacity: 0.85 } }}
                        />
                      </span>
                    </Tooltip>
                  );
                })}
              </Box>
              <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
              <Box
                data-testid="pdf-stroke-sizes"
                sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}
                role="toolbar"
                aria-label="Размер штриха"
              >
                {(Object.entries(ANNOTATION_WIDTH_PRESETS[annotationTool]) as [string, number][]).map(([key, val]) => {
                  const isActive = annotationStyles[annotationTool]?.width === val;
                  return (
                    <Button
                      key={key}
                      size="small"
                      variant={isActive ? 'contained' : 'text'}
                      onClick={() => onAnnotationStyleChange(annotationTool, { width: val })}
                      aria-label={`Размер ${key === 'SMALL' ? 'S' : key === 'MEDIUM' ? 'M' : 'L'}`}
                      aria-pressed={isActive}
                      sx={{ minWidth: 28, px: 0.25, py: 0.15, fontSize: '0.7rem' }}
                    >
                      {key === 'SMALL' ? 'S' : key === 'MEDIUM' ? 'M' : 'L'}
                    </Button>
                  );
                })}
              </Box>
            </>
          )}

          {/* ── Eraser S/M/L: mirrors InteractiveImageCard ── */}
          {annotationTool === 'ERASER' && eraserRadiusPx != null && onEraserSizeChange && (
            <>
              <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
              <Box
                data-testid="pdf-eraser-sizes"
                sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}
                role="toolbar"
                aria-label="Размер ластика"
              >
                {(Object.entries(ERASER_SIZE_PRESETS) as [string, number][]).map(([key, val]) => (
                  <Button
                    key={key}
                    size="small"
                    variant={eraserRadiusPx === val ? 'contained' : 'text'}
                    onClick={() => onEraserSizeChange(val)}
                    aria-label={`Размер ластика ${key === 'SMALL' ? 'S' : key === 'MEDIUM' ? 'M' : 'L'}`}
                    aria-pressed={eraserRadiusPx === val}
                    sx={{ minWidth: 28, px: 0.25, py: 0.15, fontSize: '0.7rem' }}
                  >
                    {key === 'SMALL' ? 'S' : key === 'MEDIUM' ? 'M' : 'L'}
                  </Button>
                ))}
              </Box>
            </>
          )}

          <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
        </>
      )}

      {/* ── Quick text / field creation (VIEW: Т only; FILL/DESIGN: all) ── */}
      {((showTextTool && onAnnotationToolChange)
        || (mode !== 'VIEW' && onFieldPlacementToggle)
        || (mode !== 'VIEW' && canMakeFieldFromText && onMakeFieldFromText)) && (
        <>
          <PdfQuickCreateTools
            mode={mode}
            annotationTool={annotationTool}
            onAnnotationToolChange={onAnnotationToolChange}
            showTextTool={showTextTool}
            onFieldPlacementToggle={onFieldPlacementToggle}
            fieldPlacementActive={fieldPlacementActive}
          >
            {mode !== 'VIEW' && canMakeFieldFromText && onMakeFieldFromText && (
              <Button
                size="small"
                variant="outlined"
                onClick={onMakeFieldFromText}
                sx={{
                  px: 1, py: 0.25, minWidth: 0, borderRadius: 0.75,
                  fontWeight: 500, fontSize: '0.78rem', textTransform: 'none',
                  whiteSpace: 'nowrap',
                }}
              >
                Сделать полем ответа
              </Button>
            )}
            {isDesign && (
              <Tooltip title="Флажок — Не поддерживается для PDF" placement="bottom">
                <span>
                  <Button
                    size="small"
                    variant="text"
                    disabled
                    aria-label="Флажок"
                    aria-disabled
                    sx={{ px: 1, py: 0.25, minWidth: 48, borderRadius: 0.75, fontWeight: 500, fontSize: '0.78rem', textTransform: 'none', color: 'text.secondary' }}
                  >
                    Флажок
                  </Button>
                </span>
              </Tooltip>
            )}
          </PdfQuickCreateTools>

          <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
        </>
      )}

      {(annotationTool === 'TEXT_BOX' || hasSelectedTextBox) && annotationStyles && onAnnotationStyleChange && (
        <>
          {/* ── Text color + font-size select (TEXT_BOX): width carries font size ── */}
          {(annotationTool === 'TEXT_BOX' || hasSelectedTextBox) && annotationStyles && onAnnotationStyleChange && (
            <>
              <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
              <Box
                data-testid="pdf-text-colors"
                sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}
                role="toolbar"
                aria-label="Цвет текста"
              >
                {ANNOTATION_COLORS.map((c) => {
                  const effectiveColor = textBoxColor ?? annotationStyles.TEXT_BOX?.color ?? null;
                  const isSelected = effectiveColor?.toLowerCase() === c.value.toLowerCase();
                  return (
                    <Tooltip key={c.value} title={c.label} placement="bottom">
                      <span>
                        <IconButton
                          size="small"
                          aria-label={`Color ${c.label}`}
                          aria-pressed={isSelected}
                          onClick={() => {
                            if (onTextBoxColorChange) onTextBoxColorChange(c.value);
                            else onAnnotationStyleChange('TEXT_BOX', { color: c.value });
                          }}
                          sx={{ width: 18, height: 18, p: 0, bgcolor: c.value, border: isSelected ? '2px solid' : '1px solid', borderColor: isSelected ? 'primary.main' : c.value === '#000000' || c.value === '#FFFFFF' ? 'rgba(255,255,255,0.35)' : 'divider', '&:hover': { bgcolor: c.value, opacity: 0.85 } }}
                        />
                      </span>
                    </Tooltip>
                  );
                })}
              </Box>
              <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
              {onTextBoxFontSizeChange != null && effectiveTextSize != null && (
                <Box
                  data-testid="pdf-text-size-input"
                  sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}
                  role="toolbar"
                  aria-label="Размер шрифта"
                >
                  <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem' }}>
                    Размер:
                  </Typography>
                  <Select
                    native
                    size="small"
                    value={effectiveTextSize}
                    aria-label="Размер шрифта в пунктах"
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      if (Number.isFinite(next) && next !== effectiveTextSize) {
                        onTextBoxFontSizeChange(next);
                      }
                    }}
                    sx={{ fontSize: '0.78rem', '& .MuiNativeSelect-select': { py: 0.25, pr: 3 } }}
                  >
                    {TEXT_BOX_FONT_SIZE_OPTIONS.map((size) => (
                      <option key={size} value={size}>
                        {`${size} pt`}
                      </option>
                    ))}
                    {!showSizeInOptions && (
                      <option value={effectiveTextSize}>
                        {`${effectiveTextSize} pt`}
                      </option>
                    )}
                  </Select>
                </Box>
              )}
            </>
          )}
        </>
      )}

      {/* ── Page navigation: ‹ 1 / 2 › ──────────────── */}
      <PdfPageNavigation
        pageCount={effectivePageCount}
        currentPage={currentPage}
        onPageChange={onPageChange}
      />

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

      {/* ── PDF shell theme (display-only) ─────────── */}
      {onPdfThemePreferenceChange && (
        <>
          <Tooltip title="Тема PDF" placement="bottom">
            <IconButton
              size="small"
              onClick={handleThemeMenuOpen}
              aria-label="Тема PDF"
              aria-haspopup="true"
              aria-expanded={themeMenuOpen ? 'true' : undefined}
              data-testid="pdf-theme-switcher"
            >
              <ThemePreferenceIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Menu
            anchorEl={themeAnchorEl}
            open={themeMenuOpen}
            onClose={handleThemeMenuClose}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          >
            {(
              [
                { key: 'system', label: 'Как в системе', Icon: SystemThemeIcon },
                { key: 'light', label: 'Светлая', Icon: LightModeIcon },
                { key: 'dark', label: 'Тёмная', Icon: DarkModeIcon },
              ] as const
            ).map(({ key, label, Icon }) => (
              <MenuItem
                key={key}
                selected={pdfThemePreference === key}
                onClick={handleThemeSelect(key)}
                aria-label={label}
              >
                <ListItemIcon><Icon fontSize="small" /></ListItemIcon>
                {label}
              </MenuItem>
            ))}
          </Menu>
        </>
      )}

      {/* ── App UI theme toggle (moon/sun): actually switches data-sp-theme ── */}
      {appTheme && (
        <Tooltip title={uiThemeIsDark ? 'Светлая тема' : 'Тёмная тема'} placement="bottom">
          <IconButton
            size="small"
            onClick={handleToggleUiTheme}
            aria-label={uiThemeIsDark ? 'Включить светлую тему' : 'Включить тёмную тему'}
            aria-pressed={uiThemeIsDark}
            data-testid="ui-theme-toggle"
          >
            {uiThemeIsDark
              ? <LightModeIcon fontSize="small" />
              : <DarkModeIcon fontSize="small" />}
          </IconButton>
        </Tooltip>
      )}

      {/* ── Page night mode (explicit PDF-only preference, independent from UI theme) ── */}
      {onPdfNightModeChange && (
        <Tooltip title="Ночной режим страниц" placement="bottom">
          <IconButton
            size="small"
            onClick={() => onPdfNightModeChange(!pdfNightMode)}
            aria-label="Ночной режим страниц"
            aria-pressed={pdfNightMode}
            color={pdfNightMode ? 'primary' : 'default'}
            sx={pdfNightMode ? { bgcolor: 'action.selected' } : undefined}
            data-testid="pdf-night-mode-toggle"
          >
            <ContrastIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      )}

      {/* ── More (⋯) ───────────────────────────────── */}
      <Tooltip title="Дополнительные действия" placement="bottom">
        <IconButton size="small" onClick={handleMenuOpen} aria-label="Дополнительные действия" aria-haspopup="true" aria-expanded={menuOpen ? 'true' : undefined}>
          <MoreHorizIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      <Menu anchorEl={anchorEl} open={menuOpen} onClose={handleMenuClose} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
        {onDetectFields && mode !== 'VIEW' && (
          <MenuItem onClick={withClose(onDetectFields)} disabled={isDetecting} aria-disabled={isDetecting}>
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

        {showExportActions && <Divider />}

        {onSaveFillable && (
          <MenuItem onClick={withClose(onSaveFillable)}>
            <ListItemIcon><SaveIcon fontSize="small" /></ListItemIcon>
            Сохранить заполняемый
          </MenuItem>
        )}
        {onSaveFlatten && (
          <MenuItem onClick={withClose(onSaveFlatten)}>
            <ListItemIcon><SaveIcon fontSize="small" color="warning" /></ListItemIcon>
            Отправить (сгладить)
          </MenuItem>
        )}
      </Menu>
    </Box>
  );
}
