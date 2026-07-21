import React, { useState } from 'react';
import { Box, Button, Stack, Typography } from '@mui/material';
import { useDeveloperSession } from '../hooks/useDeveloperSession';
import { DeveloperSessionBadge } from './DeveloperSessionBadge';
import { DeveloperCountdown } from './DeveloperCountdown';
import { DeveloperModeDialog } from './DeveloperModeDialog';

export const DeveloperToolbar: React.FC = () => {
  const { enabled, remainingSeconds, loading, enable, disable } = useDeveloperSession();
  const [dialogMode, setDialogMode] = useState<'enable' | 'disable' | null>(null);
  const [isPending, setIsPending] = useState(false);

  const handleConfirm = async () => {
    if (!dialogMode) return;
    setIsPending(true);
    try {
      if (dialogMode === 'enable') {
        await enable();
      } else {
        await disable();
      }
      setDialogMode(null);
    } finally {
      setIsPending(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, px: 2, py: 1 }}>
        <Typography variant="body2" color="text.secondary">
          Developer Mode ...
        </Typography>
      </Box>
    );
  }

  return (
    <>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 2,
          py: 1,
          bgcolor: enabled ? 'success.dark' : 'action.hover',
          borderRadius: 1,
        }}
      >
        <Stack direction="row" spacing={2} alignItems="center">
          <Typography
            variant="subtitle2"
            sx={{ fontWeight: 700, letterSpacing: 0.5 }}
          >
            Developer Mode
          </Typography>
          <DeveloperSessionBadge enabled={enabled} />
          {enabled && <DeveloperCountdown remainingSeconds={remainingSeconds} />}
        </Stack>

        {enabled ? (
          <Button
            variant="outlined"
            color="error"
            size="small"
            onClick={() => setDialogMode('disable')}
          >
            Disable
          </Button>
        ) : (
          <Button
            variant="contained"
            color="primary"
            size="small"
            onClick={() => setDialogMode('enable')}
          >
            Enable
          </Button>
        )}
      </Box>

      <DeveloperModeDialog
        mode={dialogMode ?? 'enable'}
        open={dialogMode !== null}
        isPending={isPending}
        onConfirm={handleConfirm}
        onCancel={() => setDialogMode(null)}
      />
    </>
  );
};
