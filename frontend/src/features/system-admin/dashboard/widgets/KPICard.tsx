import React from 'react';
import { Card, Typography, Skeleton } from '@mui/material';
import { motion } from 'framer-motion';
import { tokens } from '../../../../shared/design-system/tokens';
import type { KPIData as KPIDataType } from '../types/dashboard.types';

interface KPICardProps {
  data: KPIDataType;
  index?: number;
}

export const KPICard: React.FC<KPICardProps> = ({ data, index = 0 }) => (
  <motion.div
    initial={{ opacity: 0, y: 16 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.25, delay: index * 0.05, ease: 'easeOut' }}
  >
    <Card
      sx={{
        p: tokens.spacing.s2,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        textAlign: 'center',
      }}
    >
      <Typography
        variant="h4"
        sx={{
          fontWeight: 700,
          lineHeight: 1,
          fontSize: { xs: '20px', sm: '24px' },
          mb: 0.5,
        }}
      >
        {data.value}
      </Typography>
      <Typography
        variant="caption"
        sx={{
          color: 'text.secondary',
          fontWeight: 500,
          lineHeight: 1.2,
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
          fontSize: '11px',
        }}
      >
        {data.label}
      </Typography>
    </Card>
  </motion.div>
);

export const KPICardSkeleton: React.FC = () => (
  <Card sx={{ p: tokens.spacing.s2, height: '100%' }}>
    <Skeleton variant="text" width={60} height={28} sx={{ mx: 'auto', mb: 0.5 }} />
    <Skeleton variant="text" width={80} height={12} sx={{ mx: 'auto' }} />
  </Card>
);
