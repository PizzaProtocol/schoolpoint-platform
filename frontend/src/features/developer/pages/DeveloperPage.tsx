import React from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { useDeveloperSession } from '../hooks/useDeveloperSession';
import { DeveloperToolbar } from '../components/DeveloperToolbar';
import { DeveloperSessionBadge } from '../components/DeveloperSessionBadge';
import { DeveloperCountdown } from '../components/DeveloperCountdown';

export const DeveloperPage: React.FC = () => {
  const { enabled, remainingSeconds, loading, error } = useDeveloperSession();

  if (loading) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', py: 8 }}>
        <Typography variant="body2" color="text.secondary">
          Loading developer session ...
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 3 }}>
      <DeveloperToolbar />

      {error && (
        <Typography variant="body2" color="error">
          {error}
        </Typography>
      )}

      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
          p: 2,
          border: 1,
          borderColor: 'divider',
          borderRadius: 1,
        }}
      >
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          Session
        </Typography>

        <Stack direction="row" spacing={2} alignItems="center">
          <Typography variant="body2" color="text.secondary">
            Status:
          </Typography>
          <DeveloperSessionBadge enabled={enabled} />
        </Stack>

        {enabled && (
          <Stack direction="row" spacing={2} alignItems="center">
            <Typography variant="body2" color="text.secondary">
              Remaining Time:
            </Typography>
            <DeveloperCountdown remainingSeconds={remainingSeconds} />
          </Stack>
        )}
      </Box>
    </Box>
  );
};
