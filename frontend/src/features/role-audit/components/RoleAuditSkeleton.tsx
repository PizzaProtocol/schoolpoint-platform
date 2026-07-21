import React from 'react';
import { Box, Skeleton, Stack } from '@mui/material';

export const RoleAuditSkeleton: React.FC = () => (
  <Stack spacing={0.5}>
    {Array.from({ length: 5 }).map((_, i) => (
      <Box
        key={i}
        sx={{
          borderRadius: 1,
          border: '1px solid',
          borderColor: 'divider',
          p: 1.5,
          display: 'flex',
          gap: 1.5,
          alignItems: 'flex-start',
        }}
      >
        <Skeleton variant="rounded" width={3} height={36} sx={{ borderRadius: 1, flexShrink: 0 }} />
        <Box sx={{ flex: 1 }}>
          <Skeleton variant="text" width="55%" height={16} />
          <Skeleton variant="text" width="35%" height={12} sx={{ mt: 0.5 }} />
        </Box>
        <Skeleton variant="rounded" width={48} height={22} sx={{ borderRadius: 1, flexShrink: 0 }} />
      </Box>
    ))}
  </Stack>
);
