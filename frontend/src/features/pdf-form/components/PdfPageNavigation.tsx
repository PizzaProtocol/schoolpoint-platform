import { Box, IconButton, Tooltip, Typography } from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';

export interface PdfPageNavigationProps {
  pageCount: number;
  currentPage: number;
  onPageChange: (page: number) => void;
}

/**
 * Shared «‹ 1 / 3 ›» page switcher.
 *
 * Used by `PdfToolbar` (Exercise editor / Lesson PDF block / fullscreen editor)
 * and by `InteractivePdfCard` so the PDF card has the same pagination affordance
 * as the fullscreen Exercise editor. All clamping/disabled logic lives here.
 */
export function PdfPageNavigation({
  pageCount,
  currentPage,
  onPageChange,
}: PdfPageNavigationProps): React.JSX.Element {
  const safeCount = Math.max(0, pageCount);
  const safeCurrent = safeCount > 0 ? Math.max(0, Math.min(currentPage, safeCount - 1)) : 0;
  const canPrev = safeCount > 1 && safeCurrent > 0;
  const canNext = safeCount > 1 && safeCurrent < safeCount - 1;

  return (
    <Box
      data-testid="pdf-page-navigation"
      sx={{ display: 'flex', alignItems: 'center', gap: 0.25, flexShrink: 0 }}
    >
      <Tooltip title="Предыдущая страница" placement="bottom">
        <span>
          <IconButton
            size="small"
            onClick={() => onPageChange(Math.max(0, safeCurrent - 1))}
            disabled={!canPrev}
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
        {safeCount > 0 ? `${safeCurrent + 1} / ${safeCount}` : '—'}
      </Typography>
      <Tooltip title="Следующая страница" placement="bottom">
        <span>
          <IconButton
            size="small"
            onClick={() => onPageChange(Math.min(safeCount - 1, safeCurrent + 1))}
            disabled={!canNext}
            aria-label="Следующая страница"
          >
            <ChevronRightIcon fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
    </Box>
  );
}
