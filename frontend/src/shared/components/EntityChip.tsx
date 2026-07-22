import React from 'react';
import { Chip, type ChipProps } from '@mui/material';
import { MaterialSymbol } from '../design-system/components/MaterialSymbol';
import type { MaterialSymbolName } from '../design-system/components/MaterialSymbol';

export interface EntityChipProps extends Omit<ChipProps, 'icon' | 'color'> {
  icon?: MaterialSymbolName;
  chipColor?: string;
  label: string;
  variant?: 'filled' | 'outlined';
  size?: 'small' | 'medium';
}

export const EntityChip: React.FC<EntityChipProps> = ({
  icon,
  chipColor,
  label,
  variant = 'filled',
  size = 'small',
  sx,
  ...rest
}) => {
  return (
    <Chip
      size={size}
      label={label}
      icon={icon ? <MaterialSymbol name={icon} size={size === 'small' ? 14 : 18} /> : undefined}
      sx={{
        backgroundColor: chipColor ? `${chipColor}1A` : undefined,
        color: chipColor ?? undefined,
        fontWeight: 500,
        border: chipColor && variant === 'outlined' ? `1px solid ${chipColor}33` : undefined,
        '& .MuiChip-icon': {
          color: chipColor ?? undefined,
          marginLeft: '4px',
        },
        ...sx,
      }}
      {...rest}
    />
  );
};
