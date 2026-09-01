import { useState } from 'react';
import type { ReactNode } from 'react';
import { Box, IconButton, Tooltip, Menu, MenuItem, ListItemIcon, ListItemText } from '@mui/material';
import { KeyboardArrowDown as ArrowIcon } from '@mui/icons-material';
import { CALLOUT_VARIANTS, CALLOUT_DEFINITIONS, type CalloutVariant } from '../model/calloutRegistry';

interface CalloutVariantSelectorProps {
  value: CalloutVariant;
  onChange: (variant: CalloutVariant) => void;
}

/**
 * Dropdown selector for callout block variants. Renders as a compact button
 * showing the current variant icon + label; opens a menu with all variants.
 */
export function CalloutVariantSelector({ value, onChange }: CalloutVariantSelectorProps): ReactNode {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const current = CALLOUT_DEFINITIONS[value];

  return (
    <>
      <Tooltip title="Тип выделения">
        <IconButton
          size="small"
          onClick={(e) => setAnchorEl(e.currentTarget)}
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 0.5,
            px: 1,
            py: 0.25,
            borderRadius: 1,
            textTransform: 'none',
            fontSize: 13,
            color: 'text.secondary',
            '&:hover': { bgcolor: 'action.hover' },
          }}
        >
          <Box
            component="img"
            src={current.asset}
            alt=""
            aria-hidden="true"
            sx={{ width: 18, height: 18 }}
          />
          {current.label}
          <ArrowIcon sx={{ fontSize: 16 }} />
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={anchorEl}
        open={anchorEl != null}
        onClose={() => setAnchorEl(null)}
        slotProps={{ paper: { sx: { minWidth: 180 } } }}
      >
        {CALLOUT_VARIANTS.map((variant) => {
          const def = CALLOUT_DEFINITIONS[variant];
          return (
            <MenuItem
              key={variant}
              selected={variant === value}
              onClick={() => { onChange(variant); setAnchorEl(null); }}
            >
              <ListItemIcon sx={{ minWidth: 28 }}>
                <Box
                  component="img"
                  src={def.asset}
                  alt=""
                  aria-hidden="true"
                  sx={{ width: 20, height: 20 }}
                />
              </ListItemIcon>
              <ListItemText primary={def.label} />
            </MenuItem>
          );
        })}
      </Menu>
    </>
  );
}
