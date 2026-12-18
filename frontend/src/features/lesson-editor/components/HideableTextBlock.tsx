import { useCallback, useState } from 'react';
import type { ReactNode } from 'react';
import { Box, Button, IconButton, Tooltip } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import {
  UnfoldLess as CollapseIcon,
  Visibility as ShowIcon,
  VisibilityOff as HideIcon,
} from '@mui/icons-material';
import type { TextHideMode } from '../model/types';
import { resolveTextHideMode, type ResolvedTextHideMode } from '../model/textHide';

export interface HideableTextBlockProps {
  children: ReactNode;
  /** Configured hide style; missing/'none' falls back to blur for the quick action. */
  hideMode?: TextHideMode;
  /** Initial local hidden state (never written back to the document). */
  hiddenByDefault?: boolean;
}

const QUICK_ACTION_CLASS = 'text-hide-quick-action';

/**
 * Read-only viewer wrapper for TEXT blocks with a temporary, local-only hide
 * state. Used by LessonDocumentRenderer (preview/lesson surface):
 *  - the hide state lives in component state, seeded from `hiddenByDefault`;
 *  - hover/focus reveals a subtle quick action (hide with blur / collapse);
 *  - blur keeps the block's height and disables selection/links;
 *  - collapse folds the content into a compact bar;
 *  - `@media print` always restores unblurred, fully expanded readable text.
 */
export function HideableTextBlock({
  children,
  hideMode = 'none',
  hiddenByDefault = false,
}: HideableTextBlockProps): React.JSX.Element {
  const theme = useTheme();
  const [hidden, setHidden] = useState(hiddenByDefault === true);
  const mode: ResolvedTextHideMode = resolveTextHideMode(hideMode);
  const isCollapseMode = mode === 'collapse';
  const isCollapsed = hidden && isCollapseMode;

  const hide = useCallback((): void => setHidden(true), []);
  const show = useCallback((): void => setHidden(false), []);

  const hideActionLabel = isCollapseMode ? 'Свернуть' : 'Скрыть (блюр)';
  const hideActionTitle = isCollapseMode ? 'Свернуть текст' : 'Скрыть текст (блюр)';

  return (
    <Box
      data-text-hide-root=""
      data-hide-mode={mode}
      data-hidden={hidden ? 'true' : 'false'}
      sx={{
        position: 'relative',
        minWidth: 0,
        borderRadius: 1,
        '&:hover .text-hide-quick-action, &:focus-within .text-hide-quick-action': {
          opacity: 1,
          pointerEvents: 'auto',
        },
        '@media (hover: none)': {
          '& .text-hide-quick-action': {
            opacity: 1,
            pointerEvents: 'auto',
          },
        },
      }}
    >
      {!hidden && (
        <Box
          className={QUICK_ACTION_CLASS}
          data-testid="text-hide-quick-action-wrapper"
          sx={{
            position: 'absolute',
            top: 2,
            right: 2,
            zIndex: 4,
            opacity: 0,
            pointerEvents: 'none',
            transition: 'opacity 150ms ease',
            '@media print': { display: 'none !important' },
          }}
        >
          <Tooltip title={hideActionTitle}>
            <IconButton
              size="small"
              aria-label={hideActionLabel}
              data-testid="text-hide-quick-action"
              onMouseDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                hide();
              }}
              sx={{
                p: 0.5,
                borderRadius: '50%',
                bgcolor: alpha(theme.palette.background.paper, 0.92),
                border: '1px solid',
                borderColor: 'divider',
                boxShadow: 1,
                color: 'text.secondary',
                '&:hover': {
                  color: 'primary.main',
                  bgcolor: alpha(theme.palette.primary.main, 0.12),
                },
                '&:focus-visible': {
                  outline: '2px solid',
                  outlineColor: 'primary.main',
                  outlineOffset: 1,
                },
              }}
            >
              {isCollapseMode ? <CollapseIcon fontSize="small" /> : <HideIcon fontSize="small" />}
            </IconButton>
          </Tooltip>
        </Box>
      )}

      <Box
        data-text-hide-content=""
        data-collapsed={isCollapsed ? 'true' : 'false'}
        aria-hidden={hidden ? true : undefined}
        onClickCapture={
          hidden
            ? (event) => {
                // Even without CSS pointer-events support (keyboard/AT/synthetic
                // activation), hidden content must not follow links or trigger
                // inline controls.
                event.preventDefault();
                event.stopPropagation();
              }
            : undefined
        }
        sx={{
          display: isCollapseMode ? 'grid' : 'block',
          gridTemplateRows: isCollapseMode ? (hidden ? '0fr' : '1fr') : undefined,
          transition: isCollapseMode
            ? 'grid-template-rows 0.25s ease, opacity 0.25s ease'
            : 'filter 0.25s ease',
          ...(isCollapseMode
            ? {
                opacity: hidden ? 0 : 1,
                '& > [data-text-hide-content-inner]': {
                  overflow: 'hidden',
                  minHeight: 0,
                },
              }
            : {
                filter: hidden ? 'blur(10px)' : 'none',
              }),
          userSelect: hidden ? 'none' : 'text',
          pointerEvents: hidden ? 'none' : 'auto',
          '& a': { pointerEvents: hidden ? 'none' : 'auto' },
          '@media print': {
            filter: 'none !important',
            userSelect: 'text !important',
            pointerEvents: 'auto !important',
            opacity: '1 !important',
            display: 'block !important',
            gridTemplateRows: '1fr !important',
            '& > [data-text-hide-content-inner]': {
              overflow: 'visible !important',
              display: 'block !important',
            },
          },
        }}
      >
        {isCollapseMode ? <Box data-text-hide-content-inner="">{children}</Box> : children}
      </Box>

      {isCollapseMode && hidden && (
        <Button
          type="button"
          variant="outlined"
          size="small"
          fullWidth
          data-testid="text-collapsed-bar"
          onClick={show}
          startIcon={<ShowIcon sx={{ fontSize: 18 }} />}
          sx={{
            mt: 0.25,
            justifyContent: 'flex-start',
            textAlign: 'left',
            textTransform: 'none',
            whiteSpace: 'normal',
            overflowWrap: 'anywhere',
            flexWrap: 'wrap',
            gap: 0.5,
            py: 0.75,
            px: 1.25,
            borderRadius: 1.5,
            borderColor: 'divider',
            bgcolor: 'action.hover',
            color: 'text.primary',
            fontSize: '0.875rem',
            lineHeight: 1.3,
            '&:hover': {
              borderColor: 'primary.main',
              bgcolor: alpha(theme.palette.primary.main, 0.08),
            },
            '@media print': { display: 'none !important' },
          }}
        >
          Текст свёрнут • Нажмите, чтобы развернуть
        </Button>
      )}

      {!isCollapseMode && hidden && (
        <Box
          data-testid="text-blur-overlay"
          sx={{
            position: 'absolute',
            inset: 0,
            zIndex: 2,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            px: 1,
            pointerEvents: 'none',
            '@media print': { display: 'none !important' },
          }}
        >
          <Button
            type="button"
            variant="outlined"
            size="small"
            onClick={show}
            startIcon={<ShowIcon sx={{ fontSize: 18 }} />}
            sx={{
              pointerEvents: 'auto',
              textTransform: 'none',
              whiteSpace: 'normal',
              overflowWrap: 'anywhere',
              maxWidth: '100%',
              flexWrap: 'wrap',
              gap: 0.5,
              py: 0.75,
              px: 1.5,
              borderRadius: 2,
              bgcolor: alpha(theme.palette.background.paper, 0.94),
              borderColor: 'divider',
              color: 'text.primary',
              fontSize: '0.875rem',
              fontWeight: 600,
              lineHeight: 1.3,
              boxShadow: 2,
              backdropFilter: 'blur(2px)',
              '&:hover': {
                borderColor: 'primary.main',
                bgcolor: alpha(theme.palette.primary.main, 0.1),
              },
              '&:focus-visible': {
                outline: '2px solid',
                outlineColor: 'primary.main',
                outlineOffset: 2,
              },
            }}
          >
            Текст скрыт • Показать
          </Button>
        </Box>
      )}
    </Box>
  );
}
