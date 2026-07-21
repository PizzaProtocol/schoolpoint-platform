import React from 'react';
import { Box, Typography, Button } from '@mui/material';
import { motion } from 'framer-motion';
import { MaterialSymbol } from '../../../../shared/design-system/components/MaterialSymbol';
import type { MaterialSymbolName } from '../../../../shared/design-system/components/MaterialSymbol';
import { tokens } from '../../../../shared/design-system/tokens';

const R = { card: 3, inner: 2, chip: '6px' };

const ACTIONS: { label: string; icon: MaterialSymbolName }[] = [
  { label: 'Export Logs', icon: 'download' },
  { label: 'Open Monitoring', icon: 'monitoring' },
  { label: 'Download Diag', icon: 'download' },
  { label: 'Broadcast', icon: 'notifications_active' },
];

export const QuickActionsBar: React.FC = () => (
  <motion.div
    initial={{ opacity: 0, y: 12 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.3, ease: 'easeOut' }}
    style={{ width: '100%', height: '100%' }}
  >
    <Box
      sx={{
        height: '100%',
        borderRadius: R.card,
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.paper',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: tokens.elevation.l1,
        overflow: 'hidden',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          px: 2,
          py: 1.25,
          borderBottom: '1px solid',
          borderColor: 'divider',
          bgcolor: 'action.hover',
        }}
      >
        <MaterialSymbol name="rocket_launch" size={14} />
        <Typography sx={{ fontWeight: 600, fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Quick Actions
        </Typography>
      </Box>

      <Box
        sx={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 0.5,
          p: 1.25,
        }}
      >
        {ACTIONS.map((action) => (
          <Button
            key={action.label}
            variant="text"
            color="inherit"
            size="small"
            startIcon={<MaterialSymbol name={action.icon} size={13} />}
            sx={{
              justifyContent: 'center',
              textTransform: 'none',
              fontWeight: 500,
              fontSize: 10,
              color: 'text.secondary',
              py: 1,
              px: 0.5,
              borderRadius: R.inner,
              minHeight: 36,
              '&:hover': {
                color: 'text.primary',
                bgcolor: 'action.selected',
              },
            }}
          >
            {action.label}
          </Button>
        ))}
      </Box>
    </Box>
  </motion.div>
);
