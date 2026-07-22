import React from 'react';
import { Typography } from '@mui/material';

interface StringRendererProps {
  details: Record<string, unknown>;
}

export const StringRenderer: React.FC<StringRendererProps> = ({ details }) => {
  const message = details.message as string | undefined;
  return (
    <Typography variant="body2">
      {message ?? JSON.stringify(details)}
    </Typography>
  );
};
