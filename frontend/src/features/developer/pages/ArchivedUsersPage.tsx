import React, { useCallback, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Box, Typography, TextField, InputAdornment, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Paper, IconButton, Pagination, Skeleton,
  Chip,
} from '@mui/material';
import { Search as SearchIcon, DeleteForever as DeleteForeverIcon } from '@mui/icons-material';
import { developerUsersApi } from '../api/developerUsersApi';
import { HardDeleteDialog } from '../../users/components/HardDeleteDialog';
import type { UserId } from '../../../shared/types';

const PAGE_SIZE = 10;

export const ArchivedUsersPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [hardDeleteTarget, setHardDeleteTarget] = useState<{ open: boolean; userId: UserId; username: string }>(
    { open: false, userId: 0, username: '' },
  );
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);

  const filters = useMemo(() => ({ search: search || undefined, page, pageSize: PAGE_SIZE }), [search, page]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['archived-users', filters],
    queryFn: () => developerUsersApi.getDeletedUsers(filters),
  });

  const rows = data?.content ?? [];
  const totalPages = data?.totalPages ?? 0;
  const totalElements = data?.totalElements ?? 0;

  const handleHardDeleteSuccess = useCallback((username: string) => {
    setHardDeleteTarget({ open: false, userId: 0, username: '' });
    setSnackbarMessage(`User ${username} permanently deleted`);
    refetch();
  }, [refetch]);

  if (isLoading) {
    return (
      <Box sx={{ p: 2 }}>
        <Skeleton variant="text" width={200} />
        <Skeleton variant="rectangular" height={300} sx={{ mt: 2 }} />
      </Box>
    );
  }

  if (isError) {
    return (
      <Box sx={{ p: 2 }}>
        <Typography color="error">Failed to load archived users</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Typography variant="h6" sx={{ fontWeight: 700 }}>
        Archived Users
      </Typography>

      <TextField
        size="small"
        placeholder="Search deleted users..."
        value={search}
        onChange={(e) => { setSearch(e.target.value); setPage(1); }}
        slotProps={{
          input: {
            startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>,
          },
        }}
        sx={{ maxWidth: 320 }}
      />

      {rows.length === 0 ? (
        <Box sx={{ py: 6, textAlign: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            No deleted users found.
          </Typography>
        </Box>
      ) : (
        <>
          <TableContainer component={Paper} variant="outlined">
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Email</TableCell>
                  <TableCell>Role</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Deleted At</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((user) => (
                  <TableRow key={user.id} hover>
                    <TableCell>{user.displayName || user.username}</TableCell>
                    <TableCell>{user.email || '—'}</TableCell>
                    <TableCell>{user.role}</TableCell>
                    <TableCell>
                      <Chip label="Deleted" size="small" color="error" variant="outlined" />
                    </TableCell>
                    <TableCell>
                      {user.deletedAt ? new Date(user.deletedAt).toLocaleString() : '—'}
                    </TableCell>
                    <TableCell align="right">
                      <IconButton
                        size="small"
                        color="error"
                        title="Hard Delete"
                        onClick={() => setHardDeleteTarget({ open: true, userId: user.id, username: user.username })}
                      >
                        <DeleteForeverIcon fontSize="small" />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>

          {totalPages > 1 && (
            <Box sx={{ display: 'flex', justifyContent: 'center', mt: 2 }}>
              <Pagination
                count={totalPages}
                page={page}
                onChange={(_, p) => setPage(p)}
                size="small"
              />
            </Box>
          )}

          <Typography variant="caption" color="text.secondary">
            {totalElements} user{totalElements !== 1 ? 's' : ''} in archive
          </Typography>
        </>
      )}

      {snackbarMessage && (
        <Box sx={{ position: 'fixed', bottom: 24, right: 24, zIndex: 2000 }}>
          <Typography variant="body2" sx={{ bgcolor: 'success.main', color: 'white', px: 2, py: 1, borderRadius: 1 }}>
            {snackbarMessage}
          </Typography>
        </Box>
      )}

      <HardDeleteDialog
        open={hardDeleteTarget.open}
        userId={hardDeleteTarget.userId}
        username={hardDeleteTarget.username}
        onClose={() => setHardDeleteTarget({ open: false, userId: 0, username: '' })}
        onSuccess={handleHardDeleteSuccess}
      />
    </Box>
  );
};
