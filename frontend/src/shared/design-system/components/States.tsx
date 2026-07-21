import React from 'react';
import { Box, CircularProgress, Typography } from '@mui/material';
import { motion } from 'framer-motion';
import { tokens } from '../tokens';

interface LoadingStateProps {
  label?: string;
  fullscreen?: boolean;
}

export const LoadingState: React.FC<LoadingStateProps> = ({
  label = '',
  fullscreen = false,
}) => (
  <Box
    sx={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: tokens.spacing.s2,
      py: fullscreen ? 0 : tokens.spacing.s7,
      minHeight: fullscreen ? '100vh' : 240,
    }}
  >
    <motion.div
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: tokens.motion.base / 1000, ease: 'easeOut' }}
    >
      <CircularProgress
        thickness={3}
        size={36}
        sx={{
          color: 'primary.main',
        }}
      />
    </motion.div>
    <Typography variant="body2" color="text.secondary">
      {label}
    </Typography>
  </Box>
);

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  action,
  icon,
}) => (
  <Box
    sx={{
      textAlign: 'center',
      py: tokens.spacing.s7,
      px: tokens.spacing.s4,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: tokens.spacing.s2,
    }}
  >
    {icon && (
      <Box
        sx={{
          width: 64,
          height: 64,
          borderRadius: '50%',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'text.secondary',
          backgroundColor: 'action.hover',
          '& .material-symbols-rounded': { fontSize: 32 },
          mb: tokens.spacing.s1,
        }}
      >
        {icon}
      </Box>
    )}
    <Typography variant="h4" sx={{ fontSize: tokens.font.h4 }}>
      {title}
    </Typography>
    {description && (
      <Typography
        variant="body2"
        color="text.secondary"
        sx={{ maxWidth: 420 }}
      >
        {description}
      </Typography>
    )}
    {action && <Box sx={{ mt: tokens.spacing.s2 }}>{action}</Box>}
  </Box>
);
