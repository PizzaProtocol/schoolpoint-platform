import React from 'react';
import { Box, useTheme } from '@mui/material';

export const BrandVisual: React.FC = () => {
  const theme = useTheme();
  const stroke = theme.palette.text.disabled;

  return (
    <Box
      role="img"
      aria-label="SchoolPoint learning growth visualization"
      sx={{
        width: '70%',
        maxWidth: 460,
        maxHeight: 250,
        mx: 'auto',
      }}
    >
      <svg
        viewBox="0 0 480 280"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{ width: '100%', height: '100%' }}
      >
        <path
          d="M60 220 C 100 200, 140 210, 180 160 S 240 100, 280 80 S 340 50, 380 60 S 420 40, 460 50"
          stroke={stroke}
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.55"
        />
        <path
          d="M60 240 C 120 220, 160 190, 200 150 S 260 110, 300 100 S 360 80, 400 90"
          stroke={stroke}
          strokeWidth="1.5"
          strokeLinecap="round"
          opacity="0.35"
        />
        <path
          d="M80 200 C 130 180, 150 150, 200 130 S 260 100, 320 80"
          stroke={stroke}
          strokeWidth="1"
          strokeLinecap="round"
          opacity="0.2"
        />
        <circle cx="60" cy="220" r="5" stroke={stroke} strokeWidth="2" opacity="0.65" />
        <circle cx="180" cy="160" r="5" stroke={stroke} strokeWidth="2" opacity="0.65" />
        <circle cx="280" cy="80" r="5" stroke={stroke} strokeWidth="2" opacity="0.65" />
        <circle cx="380" cy="60" r="5" stroke={stroke} strokeWidth="2" opacity="0.65" />
        <circle cx="460" cy="50" r="5" stroke={stroke} strokeWidth="2" opacity="0.65" />
        <circle cx="120" cy="195" r="3" stroke={stroke} strokeWidth="1.5" opacity="0.35" />
        <circle cx="220" cy="130" r="3" stroke={stroke} strokeWidth="1.5" opacity="0.35" />
        <circle cx="320" cy="70" r="3" stroke={stroke} strokeWidth="1.5" opacity="0.35" />
        <circle cx="340" cy="65" r="2.5" stroke={stroke} strokeWidth="1.5" opacity="0.35" />
        <circle cx="420" cy="55" r="2.5" stroke={stroke} strokeWidth="1.5" opacity="0.35" />
        <circle cx="100" cy="215" r="2" stroke={stroke} strokeWidth="1" opacity="0.2" />
        <circle cx="250" cy="105" r="2" stroke={stroke} strokeWidth="1" opacity="0.2" />
        <circle cx="400" cy="70" r="2" stroke={stroke} strokeWidth="1" opacity="0.2" />
        <line x1="60" y1="220" x2="120" y2="195" stroke={stroke} strokeWidth="1" opacity="0.2" />
        <line x1="180" y1="160" x2="220" y2="130" stroke={stroke} strokeWidth="1" opacity="0.2" />
        <line x1="280" y1="80" x2="320" y2="70" stroke={stroke} strokeWidth="1" opacity="0.2" />
        <line x1="380" y1="60" x2="400" y2="70" stroke={stroke} strokeWidth="1" opacity="0.2" />
        <line x1="180" y1="160" x2="250" y2="105" stroke={stroke} strokeWidth="0.75" opacity="0.15" />
        <line x1="280" y1="80" x2="340" y2="65" stroke={stroke} strokeWidth="0.75" opacity="0.15" />
        <path
          d="M240 80 L243 87 L250 88 L245 93 L246 100 L240 96 L234 100 L235 93 L230 88 L237 87 Z"
          stroke={stroke}
          strokeWidth="1.5"
          opacity="0.4"
        />
        <path
          d="M400 35 L402 40 L407 41 L403 44 L404 49 L400 46 L396 49 L397 44 L393 41 L398 40 Z"
          stroke={stroke}
          strokeWidth="1.5"
          opacity="0.4"
        />
        <rect x="30" y="200" width="10" height="30" rx="2" stroke={stroke} strokeWidth="1.5" opacity="0.3" />
        <rect x="48" y="185" width="10" height="45" rx="2" stroke={stroke} strokeWidth="1.5" opacity="0.3" />
        <rect x="66" y="170" width="10" height="60" rx="2" stroke={stroke} strokeWidth="1.5" opacity="0.3" />
      </svg>
    </Box>
  );
};
