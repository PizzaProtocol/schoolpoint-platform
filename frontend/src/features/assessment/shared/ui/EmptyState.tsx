import React from 'react';
import { Box, Button, Typography } from '@mui/material';

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
  secondaryAction?: { label: string; onClick: () => void };
}

export const EmptyState: React.FC<EmptyStateProps> = ({ icon, title, description, action, secondaryAction }) => (
  <Box sx={{ textAlign: 'center', py: 8, px: 3, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1.5 }}>
    {icon && <Box sx={{ fontSize: 48, color: 'text.disabled', mb: 1 }}>{icon}</Box>}
    <Typography variant="h5" sx={{ fontWeight: 600, color: 'text.primary' }}>{title}</Typography>
    {description && <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 420 }}>{description}</Typography>}
    <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
      {action && <Button variant="contained" onClick={action.onClick}>{action.label}</Button>}
      {secondaryAction && <Button variant="text" onClick={secondaryAction.onClick}>{secondaryAction.label}</Button>}
    </Box>
  </Box>
);
