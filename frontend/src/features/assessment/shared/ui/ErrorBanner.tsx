import React from 'react';
import { Alert, Button } from '@mui/material';

interface ErrorBannerProps {
  message?: string;
  onRetry?: () => void;
}

export const ErrorBanner: React.FC<ErrorBannerProps> = ({ message = 'Something went wrong.', onRetry }) => (
  <Alert
    severity="error"
    action={onRetry ? <Button color="inherit" size="small" onClick={onRetry}>Retry</Button> : undefined}
    sx={{ borderRadius: 1, m: 2 }}
  >
    {message}
  </Alert>
);
