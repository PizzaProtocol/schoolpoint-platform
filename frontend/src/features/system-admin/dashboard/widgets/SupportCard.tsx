import React from 'react';
import { Box, Card, Typography, Skeleton } from '@mui/material';
import { motion } from 'framer-motion';
import { tokens } from '../../../../shared/design-system/tokens';
import { MaterialSymbol } from '../../../../shared/design-system/components/MaterialSymbol';
import type { MaterialSymbolName } from '../../../../shared/design-system/components/MaterialSymbol';
import type { SupportItem } from '../types/dashboard.types';

interface SupportCardProps {
  data: SupportItem;
  index?: number;
}

export const SupportCard: React.FC<SupportCardProps> = ({ data, index = 0 }) => (
  <motion.div
    initial={{ opacity: 0, y: 12 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.25, delay: index * 0.05, ease: 'easeOut' }}
  >
    <Card
      sx={{
        p: tokens.spacing.s3,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
      }}
    >
      <Box
        sx={{
          width: 44,
          height: 44,
          borderRadius: '12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: `${data.color}15`,
          color: data.color,
          mb: 1.5,
        }}
      >
        <MaterialSymbol name={data.icon as MaterialSymbolName} size={24} />
      </Box>
      <Typography variant="h4" sx={{ fontWeight: 700, lineHeight: 1, mb: 0.5 }}>
        {data.count}
      </Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 500 }}>
        {data.label}
      </Typography>
    </Card>
  </motion.div>
);

export const SupportCardSkeleton: React.FC = () => (
  <Card sx={{ p: tokens.spacing.s3, height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
    <Skeleton variant="rounded" width={44} height={44} sx={{ borderRadius: '12px', mb: 1.5 }} />
    <Skeleton variant="text" width={40} height={32} sx={{ mb: 0.5 }} />
    <Skeleton variant="text" width={70} height={14} />
  </Card>
);
