import React from 'react';
import { Box, Skeleton } from '@mui/material';

interface ListSkeletonProps {
  rows?: number;
  height?: number;
}

export const LoadingSkeleton: React.FC<ListSkeletonProps> = ({ rows = 8, height = 48 }) => (
  <Box sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 1 }}>
    {Array.from({ length: rows }).map((_, i) => (
      <Skeleton key={i} variant="rounded" height={height} sx={{ borderRadius: 1, opacity: 1 - i * 0.06 }} />
    ))}
  </Box>
);

export const ListSkeleton: React.FC<ListSkeletonProps> = ({ rows = 8, height = 48 }) => (
  <Box sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 1 }}>
    {Array.from({ length: rows }).map((_, i) => (
      <Skeleton key={i} variant="rounded" height={height} sx={{ borderRadius: 1, opacity: 1 - i * 0.06 }} />
    ))}
  </Box>
);

export const DetailPanelSkeleton: React.FC = () => (
  <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2 }}>
    <Skeleton variant="rounded" height={24} width="60%" />
    <Skeleton variant="rounded" height={16} width="40%" />
    <Skeleton variant="rounded" height={100} sx={{ mt: 2 }} />
    <Skeleton variant="rounded" height={40} width="80%" />
    <Skeleton variant="rounded" height={40} width="50%" />
  </Box>
);

export const CardSkeleton: React.FC = () => (
  <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
    <Skeleton variant="rounded" height={28} width="50%" />
    <Skeleton variant="rounded" height={16} width="30%" />
    <Skeleton variant="rounded" height={80} />
    <Box sx={{ display: 'flex', gap: 1 }}>
      <Skeleton variant="rounded" height={32} width={80} />
      <Skeleton variant="rounded" height={32} width={80} />
    </Box>
  </Box>
);
