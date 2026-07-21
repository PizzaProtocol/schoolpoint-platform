import React from 'react';
import { Box } from '@mui/material';

const buildPattern = (): string => {
  const c = encodeURIComponent('white');
  return `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000">
      <circle cx="120" cy="140" r="0.7" fill="${c}" opacity="0.02"/>
      <circle cx="380" cy="200" r="0.7" fill="${c}" opacity="0.02"/>
      <circle cx="650" cy="100" r="0.7" fill="${c}" opacity="0.02"/>
      <circle cx="200" cy="500" r="0.7" fill="${c}" opacity="0.02"/>
      <circle cx="500" cy="450" r="0.7" fill="${c}" opacity="0.02"/>
      <circle cx="820" cy="550" r="0.7" fill="${c}" opacity="0.02"/>
      <circle cx="100" cy="850" r="0.7" fill="${c}" opacity="0.02"/>
      <circle cx="450" cy="800" r="0.7" fill="${c}" opacity="0.02"/>
      <circle cx="780" cy="900" r="0.7" fill="${c}" opacity="0.02"/>
    </svg>`,
  )}`;
};

export const BackgroundPattern: React.FC = () => {
  const pattern = buildPattern();

  return (
    <>
      <Box
        aria-hidden
        sx={{
          position: 'fixed',
          inset: 0,
          pointerEvents: 'none',
          background: 'linear-gradient(135deg, #0E1015 0%, #111827 100%)',
          zIndex: 0,
        }}
      />
      <Box
        aria-hidden
        sx={{
          position: 'fixed',
          inset: 0,
          pointerEvents: 'none',
          backgroundImage: `url("${pattern}")`,
          backgroundRepeat: 'repeat',
          backgroundSize: '1000px 1000px',
          zIndex: 1,
        }}
      />
      <Box
        aria-hidden
        sx={{
          position: 'fixed',
          top: '50%',
          right: '30%',
          width: 500,
          height: 500,
          transform: 'translate(50%, -50%)',
          pointerEvents: 'none',
          background: 'radial-gradient(circle, rgba(74,222,128,0.025) 0%, transparent 70%)',
          zIndex: 1,
        }}
      />
    </>
  );
};
