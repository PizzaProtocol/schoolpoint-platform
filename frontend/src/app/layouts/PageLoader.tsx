import React from 'react';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';

/**
 * Shared Suspense fallback for workspace chunk loading.
 *
 * Rendered INSIDE the workspace shell (content area of `WorkspaceLayout`),
 * never instead of it — a suspending lazy chunk must not unmount the layout,
 * the guards, or the already-mounted editor subtree (PDF re-download, canvas
 * hydration). See `WorkspaceLayout`.
 */
export const PageLoader: React.FC = () => (
  <Box
    data-testid="workspace-page-loader"
    sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '50vh' }}
  >
    <CircularProgress />
  </Box>
);
