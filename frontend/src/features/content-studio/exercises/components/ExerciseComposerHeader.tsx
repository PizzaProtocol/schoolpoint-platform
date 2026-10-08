import type { ReactNode } from 'react';
import { AppBar, Toolbar, IconButton, Typography, Box } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';

export interface ExerciseComposerHeaderProps {
  /** Dialog title (truncated when long). */
  title: string;
  onClose: () => void;
  /** Right-side actions: detect / change file / save. Kept per-composer. */
  actions?: ReactNode;
  closeLabel?: string;
}

/**
 * Shared composer header (PDF + IMAGE exercise composers).
 *
 * Single source of truth for the AppBar frame: close button, title,
 * right-aligned actions. Surfaces differ only by `title` and `actions`,
 * so UX stays identical across file types.
 */
export function ExerciseComposerHeader({
  title,
  onClose,
  actions,
  closeLabel = 'Закрыть',
}: ExerciseComposerHeaderProps): React.JSX.Element {
  return (
    <AppBar position="static" color="default" elevation={0} sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
      <Toolbar sx={{ gap: 0.5, minHeight: 56, px: { xs: 1, md: 1.5 } }}>
        <IconButton edge="start" onClick={onClose} aria-label={closeLabel} size="small">
          <CloseIcon fontSize="small" />
        </IconButton>
        <Box sx={{ minWidth: 0, flex: '1 1 auto', pr: 1 }}>
          <Typography noWrap variant="subtitle1" sx={{ fontWeight: 600, fontSize: '1rem', lineHeight: 1.3 }}>
            {title}
          </Typography>
        </Box>
        {actions && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            {actions}
          </Box>
        )}
      </Toolbar>
    </AppBar>
  );
}
