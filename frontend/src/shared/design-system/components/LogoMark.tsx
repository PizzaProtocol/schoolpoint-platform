import React from 'react';
import { Box, Typography } from '@mui/material';
import { tokens } from '../tokens';
import logoSrc from '../../../assets/Logo.png';

interface LogoMarkProps {
  size?: number;
  showWordmark?: boolean;
}

export const LogoMark: React.FC<LogoMarkProps> = ({ size = 36, showWordmark = true }) => {
  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: tokens.spacing.s2 }}>
      <Box
        aria-hidden
        component="img"
        src={logoSrc}
        alt=""
        sx={{
          width: size,
          height: size,
          objectFit: 'contain',
          borderRadius: tokens.radius.button,
          flexShrink: 0,
        }}
      />
      {showWordmark && (
        <Typography
          sx={{
            fontWeight: tokens.font.weightHeading,
            fontSize: tokens.font.h4,
            letterSpacing: '-0.01em',
            color: 'text.primary',
            lineHeight: 1,
          }}
        >
          SchoolPoint
        </Typography>
      )}
    </Box>
  );
};
