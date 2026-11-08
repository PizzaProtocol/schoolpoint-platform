import { forwardRef, type ReactNode, type Ref } from 'react';
import { IconButton, Tooltip, Typography, Box } from '@mui/material';
import { alpha } from '@mui/material/styles';
import type { SxProps, Theme } from '@mui/material/styles';

interface ToolbarToolButtonProps {
  label: string;
  hotkey?: string;
  active?: boolean;
  expanded?: boolean;
  icon: ReactNode;
  badge?: ReactNode;
  onClick: (e: React.MouseEvent<HTMLElement>) => void;
  sx?: SxProps<Theme>;
}

const BUTTON_SIZE = 36;

export const ToolbarToolButton = forwardRef<HTMLButtonElement, ToolbarToolButtonProps>(function ToolbarToolButton({
  label,
  hotkey,
  active = false,
  expanded,
  icon,
  badge,
  onClick,
  sx,
}, ref: Ref<HTMLButtonElement>) {
  return (
    <Tooltip
      title={
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography variant="body2">{label}</Typography>
          {hotkey != null && (
            <Box
              component="kbd"
              sx={{ fontSize: '0.7rem', bgcolor: 'action.hover', borderRadius: 0.5, px: 0.5 }}
            >
              {hotkey}
            </Box>
          )}
        </Box>
      }
      placement="right"
      arrow
    >
      <IconButton
        ref={ref}
        aria-label={label}
        aria-pressed={active}
        aria-expanded={expanded}
        onClick={(e) => onClick(e)}
        size="small"
        disableRipple={false}
        sx={{
          width: BUTTON_SIZE,
          height: BUTTON_SIZE,
          borderRadius: 1.5,
          color: active ? 'primary.main' : 'text.primary',
          bgcolor: (theme) => active ? alpha(theme.palette.primary.main, 0.12) : 'transparent',
          border: '1px solid',
          borderColor: (theme) => active ? alpha(theme.palette.primary.main, 0.35) : 'transparent',
          position: 'relative',
          '&:hover': (theme) => ({
            bgcolor: active ? alpha(theme.palette.primary.main, 0.18) : 'action.hover',
          }),
          transition: 'background-color 120ms ease, color 120ms ease, border-color 120ms ease',
          ...sx,
        }}
      >
        {icon}
        {badge}
      </IconButton>
    </Tooltip>
  );
});
