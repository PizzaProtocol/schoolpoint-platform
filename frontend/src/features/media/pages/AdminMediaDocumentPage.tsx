import React, { useState } from 'react';
import {
  Typography, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  TextField, Box, Stack, Chip, IconButton, Pagination, CircularProgress, Alert, Button,
  MenuItem, Select, FormControl, InputLabel, Dialog, DialogTitle, DialogContent, DialogActions,
  Grid, Checkbox,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import SearchIcon from '@mui/icons-material/Search';
import DeleteIcon from '@mui/icons-material/Delete';
import RestoreIcon from '@mui/icons-material/Restore';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../../../shared/api/client/ApiClient';
import type { AdminDocumentListItem, AdminDocumentDetail, AdminDocumentStateChangeRequest, AdminDocumentType, AdminDocumentState } from '../types/adminDocument';

function formatDate(s: string | undefined | null): string {
  return s ? new Date(s).toLocaleString('ru-RU') : '-';
}

async function fetchList(params: Record<string, unknown>) {
  const res = await apiClient.get('/api/admin/media/documents', { params: { ...params, page: (params.page as number ?? 0), size: (params.size as number ?? 20) } });
  return res as { content: AdminDocumentListItem[]; totalPages: number; number: number; size: number };
}

export const AdminMediaDocumentPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [type, setType] = useState<AdminDocumentType>('PDF');
  const [state, setState] = useState<AdminDocumentState>('ACTIVE');
  const [fileName, setFileName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const size = 20;

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<AdminDocumentDetail | null>(null);
  const [deleteItem, setDeleteItem] = useState<AdminDocumentListItem | null>(null);
  const [selectedRows, setSelectedRows] = useState<Array<{ type: string; id: string }>>([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkReason, setBulkReason] = useState<'INCORRECT_UPLOAD' | 'DUPLICATE' | 'IRRELEVANT' | 'OTHER'>('OTHER');
  const [bulkExplanation, setBulkExplanation] = useState('');
  const [deleteReason, setDeleteReason] = useState<'INCORRECT_UPLOAD' | 'DUPLICATE' | 'IRRELEVANT' | 'OTHER'>('OTHER');
  const [deleteExplanation, setDeleteExplanation] = useState('');
  const [notification, setNotification] = useState<{ message: string; severity: 'success' | 'error' } | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['adminDocuments', type, state, fileName, searchQuery, page],
    queryFn: () => fetchList({
      type, state, fileName: searchQuery.trim() || undefined, page: page - 1, size,
    }),
  });

  const items = data?.content ?? [];
  const totalPages = data?.totalPages ?? 0;

  const bulkDeleteMutation = useMutation({
    mutationFn: (payload: { targets: Array<{ type: AdminDocumentType; id: string }>; reason: string }) =>
      apiClient.post('/api/admin/media/documents/bulk-soft-delete', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminDocuments'] });
      setNotification({ message: 'Выбранные документы удалены (мягкое удаление)', severity: 'success' });
      setSelectedRows([]);
      setBulkDeleteOpen(false);
      setBulkReason('OTHER');
      setBulkExplanation('');
    },
    onError: () => setNotification({ message: 'Ошибка массового удаления', severity: 'error' }),
  });

  const deleteMutation = useMutation({
    mutationFn: (req: { type: AdminDocumentType; id: string; payload: AdminDocumentStateChangeRequest }) =>
      apiClient.post(`/api/admin/media/documents/${req.type}/${req.id}/soft-delete`, req.payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminDocuments'] });
      setNotification({ message: 'Документ удалён (мягкое удаление)', severity: 'success' });
      setDeleteItem(null);
      setDeleteReason('OTHER');
      setDeleteExplanation('');
    },
    onError: () => setNotification({ message: 'Ошибка при удалении', severity: 'error' }),
  });

  const restoreMutation = useMutation({
    mutationFn: (req: { type: AdminDocumentType; id: string }) =>
      apiClient.post(`/api/admin/media/documents/${req.type}/${req.id}/restore`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminDocuments'] });
      setNotification({ message: 'Документ восстановлен', severity: 'success' });
    },
    onError: () => setNotification({ message: 'Ошибка при восстановлении', severity: 'error' }),
  });

  const handleOpenDetail = async (item: AdminDocumentListItem) => {
    try {
      const d = await apiClient.get(`/api/admin/media/documents/${item.type}/${item.id}`);
      setDetailItem(d as AdminDocumentDetail);
      setDetailOpen(true);
    } catch {
      setNotification({ message: 'Ошибка загрузки карточки', severity: 'error' });
    }
  };

  const canDelete = (item: AdminDocumentListItem) => !item.isDeleted;
  const canRestore = (item: AdminDocumentListItem) => item.isDeleted;

  const isAllSelected = items.length > 0 && items.every((i) => selectedRows.some((r) => r.id === i.id && r.type === i.type));
  const isSomeSelected = items.some((i) => selectedRows.some((r) => r.id === i.id && r.type === i.type)) && !isAllSelected;

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedRows([]);
    } else {
      setSelectedRows(items.map((i) => ({ type: i.type, id: i.id })));
    }
  };

  const handleToggleItem = (item: AdminDocumentListItem) => {
    const key = `${item.type}:${item.id}`;
    const next = selectedRows.filter((r) => `${r.type}:${r.id}` !== key);
    if (next.length === selectedRows.length) {
      next.push({ type: item.type, id: item.id });
    }
    setSelectedRows(next);
  };

  const isDeleteValid = (() => {
    if (deleteReason === 'OTHER') return deleteExplanation.trim().length > 0;
    return true;
  })();

  return (
    <Box sx={{ p: 3, bgcolor: '#0f1117', minHeight: '100vh', color: '#e2e8f0' }}>
      <Button
        startIcon={<ArrowBackIcon />}
        onClick={() => navigate('/system/media')}
        sx={{ mb: 2, textTransform: 'none', color: 'text.secondary', '&:hover': { color: 'text.primary' } }}
      >
        Назад к управлению медиа
      </Button>

      <Typography variant="h4" sx={{ mb: 3, fontWeight: 700, color: '#f0f2f5' }}>
        Администрация — Логические документы
      </Typography>

      <Paper sx={{ p: 2, mb: 3, bgcolor: '#1a1d24', borderRadius: 2, boxShadow: '0 4px 20px rgba(0,0,0,0.4)' }}>
        <Grid container spacing={1.5} alignItems="center">
          <Grid item xs={12} sm={3}>
            <FormControl fullWidth size="small" sx={{ input: { color: '#e2e8f0' } }}>
              <InputLabel sx={{ color: '#94a3b8', '&.Mui-focused': { color: '#60a5fa' } }}>Тип</InputLabel>
              <Select value={type} onChange={(e) => { setType(e.target.value as AdminDocumentType); setPage(1); }} label="Тип" sx={{ color: '#e2e8f0', '.MuiOutlinedInput-notchedOutline': { borderColor: '#334155' } }}>
                <MenuItem value="PDF">PDF</MenuItem>
                <MenuItem value="IMAGE">IMAGE</MenuItem>
                <MenuItem value="AUDIO">AUDIO</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={3}>
            <FormControl fullWidth size="small" sx={{ input: { color: '#e2e8f0' } }}>
              <InputLabel sx={{ color: '#94a3b8', '&.Mui-focused': { color: '#60a5fa' } }}>Состояние</InputLabel>
              <Select value={state} onChange={(e) => { setState(e.target.value as AdminDocumentState); setPage(1); }} label="Состояние" sx={{ color: '#e2e8f0', '.MuiOutlinedInput-notchedOutline': { borderColor: '#334155' } }}>
                <MenuItem value="ACTIVE">Активен</MenuItem>
                <MenuItem value="DELETED">Удалён</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={3}>
            <TextField fullWidth size="small" label="Поиск по названию / файлу" value={fileName} onChange={(e) => setFileName(e.target.value)} placeholder="title / fileName" InputProps={{ sx: { color: '#e2e8f0', '& .MuiOutlinedInput-notchedOutline': { borderColor: '#334155' } } }} InputLabelProps={{ sx: { color: '#94a3b8' } }} />
          </Grid>
          <Grid item xs={12} sm={3}>
            <Stack direction="row" spacing={1}>
              <Button variant="contained" size="small" startIcon={<SearchIcon />} onClick={() => { setSearchQuery(fileName.trim()); setPage(1); }} sx={{ bgcolor: '#2563eb', '&:hover': { bgcolor: '#1d4ed8' } }}>Найти</Button>
              <Button variant="outlined" size="small" onClick={() => { setFileName(''); setSearchQuery(''); setPage(1); }} sx={{ color: '#94a3b8', borderColor: '#475569' }}>Сброс</Button>
            </Stack>
          </Grid>
        </Grid>
      </Paper>

      {notification && (
        <Alert severity={notification.severity} sx={{ mb: 2, bgcolor: notification.severity === 'success' ? '#134e2b' : '#521818', color: '#fff' }} onClose={() => setNotification(null)}>
          {notification.message}
        </Alert>
      )}

      <Paper sx={{ p: 2, bgcolor: '#1a1d24', borderRadius: 2, boxShadow: '0 4px 20px rgba(0,0,0,0.4)' }}>
        {isLoading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
        ) : isError ? (
          <Alert severity="error" sx={{ bgcolor: '#521818' }}>Ошибка загрузки данных</Alert>
        ) : (
          <>
            {selectedRows.length > 0 && (
              <Paper sx={{ mb: 2, p: 2, bgcolor: '#1a1d24', border: '1px solid #334155', borderRadius: 2 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="subtitle2" fontWeight={600} color="#f0f2f5">Выбрано документов: {selectedRows.length}</Typography>
                  <Button size="small" variant="contained" color="error" startIcon={<DeleteIcon />} onClick={() => setBulkDeleteOpen(true)} sx={{ textTransform: 'none', bgcolor: '#ef4444', '&:hover': { bgcolor: '#dc2626' } }}>Удалить выбранные</Button>
                </Stack>
              </Paper>
            )}

            <TableContainer>
              <Table size="small" sx={{ '& .MuiTableCell-root': { color: '#e2e8f0', borderBottom: '1px solid #334155' } }}>
                <TableHead sx={{ bgcolor: '#111827' }}>
                  <TableRow>
                    <TableCell padding="checkbox"><Checkbox size="small" checked={isAllSelected} indeterminate={isSomeSelected} onChange={handleToggleSelectAll} sx={{ color: '#cbd5e1', '&.Mui-checked': { color: '#60a5fa' } }} /></TableCell>
                    <TableCell sx={{ color: '#cbd5e1', fontWeight: 700 }}>ID</TableCell>
                    <TableCell sx={{ color: '#cbd5e1', fontWeight: 700 }}>Тип</TableCell>
                    <TableCell sx={{ color: '#cbd5e1', fontWeight: 700 }}>Название</TableCell>
                    <TableCell sx={{ color: '#cbd5e1', fontWeight: 700 }}>Имя файла</TableCell>
                    <TableCell sx={{ color: '#cbd5e1', fontWeight: 700 }}>MediaAsset</TableCell>
                    <TableCell sx={{ color: '#cbd5e1', fontWeight: 700 }}>Упражнение</TableCell>
                    <TableCell sx={{ color: '#cbd5e1', fontWeight: 700 }}>Состояние</TableCell>
                    <TableCell sx={{ color: '#cbd5e1', fontWeight: 700 }}>Попытки</TableCell>
                    <TableCell sx={{ color: '#cbd5e1', fontWeight: 700 }}>Создано</TableCell>
                    <TableCell sx={{ color: '#cbd5e1', fontWeight: 700 }}>Действия</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {items.map((item) => (
                    <TableRow key={item.id} hover sx={{ '&:hover': { bgcolor: '#232936' } }}>
                      <TableCell padding="checkbox"><Checkbox size="small" checked={selectedRows.some((r) => r.id === item.id && r.type === item.type)} onChange={() => handleToggleItem(item)} sx={{ color: '#cbd5e1', '&.Mui-checked': { color: '#60a5fa' } }} /></TableCell>
                      <TableCell sx={{ fontFamily: 'monospace', fontSize: 12 }}>{item.id.slice(0, 8)}...</TableCell>
                      <TableCell>
                        <Chip size="small" label={item.type} sx={{ bgcolor: item.type === 'PDF' ? '#3b82f6' : item.type === 'IMAGE' ? '#10b981' : '#f59e0b', color: '#fff' }} />
                      </TableCell>
                      <TableCell sx={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={item.title}>{item.title}</TableCell>
                      <TableCell sx={{ maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.fileName}</TableCell>
                      <TableCell>{item.mediaAssetId ?? '-'}</TableCell>
                      <TableCell>{item.exerciseId ?? '-'}</TableCell>
                      <TableCell>
                        <Chip size="small" label={item.isDeleted ? 'Удалён' : 'Активен'} sx={{ bgcolor: item.isDeleted ? '#ef4444' : '#22c55e', color: '#fff' }} />
                      </TableCell>
                      <TableCell>{item.attemptCount ?? '-'}</TableCell>
                      <TableCell sx={{ fontSize: 12 }}>{formatDate((item as unknown as Record<string, unknown>).createdAt as string | undefined)}</TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.5}>
                          <IconButton size="small" onClick={() => handleOpenDetail(item)} title="Подробности" sx={{ color: '#60a5fa' }}><VisibilityIcon fontSize="small" /></IconButton>
                          {canDelete(item) && (
                            <IconButton size="small" onClick={() => setDeleteItem(item)} title="Мягкое удаление" sx={{ color: '#f87171' }}><DeleteIcon fontSize="small" /></IconButton>
                          )}
                          {canRestore(item) && (
                            <IconButton size="small" onClick={() => restoreMutation.mutate({ type, id: item.id })} title="Восстановить" sx={{ color: '#22c55e' }}><RestoreIcon fontSize="small" /></IconButton>
                          )}
                        </Stack>
                      </TableCell>
                    </TableRow>
                  ))}
                  {items.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={11} align="center" sx={{ color: '#94a3b8', py: 4 }}>Нет данных</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>

            {totalPages > 0 && (
              <Box sx={{ display: 'flex', justifyContent: 'center', pt: 2 }}>
                <Pagination count={totalPages} page={page} onChange={(_, v) => setPage(v)} color="primary" />
              </Box>
            )}
          </>
        )}
      </Paper>

      {/* Detail dialog */}
      <Dialog open={detailOpen} onClose={() => setDetailOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ bgcolor: '#1a1d24', color: '#f0f2f5' }}>Карточка документа</DialogTitle>
        <DialogContent sx={{ bgcolor: '#0f1117', color: '#e2e8f0' }}>
          {detailItem ? (
            <Stack spacing={1.5}>
              <Grid container spacing={1}>
                <Grid item xs={6}><Typography variant="subtitle2" color="#94a3b8">ID</Typography><Typography>{detailItem.id}</Typography></Grid>
                <Grid item xs={6}><Typography variant="subtitle2" color="#94a3b8">Тип</Typography><Typography>{detailItem.type}</Typography></Grid>
                <Grid item xs={6}><Typography variant="subtitle2" color="#94a3b8">Название</Typography><Typography>{detailItem.title}</Typography></Grid>
                <Grid item xs={6}><Typography variant="subtitle2" color="#94a3b8">Имя файла</Typography><Typography>{detailItem.fileName}</Typography></Grid>
                <Grid item xs={6}><Typography variant="subtitle2" color="#94a3b8">MediaAsset ID</Typography><Typography>{detailItem.mediaAssetId ?? '-'}</Typography></Grid>
                <Grid item xs={6}><Typography variant="subtitle2" color="#94a3b8">Упражнение</Typography><Typography>{detailItem.exerciseId ?? '-'}</Typography></Grid>
                <Grid item xs={6}><Typography variant="subtitle2" color="#94a3b8">Состояние</Typography><Typography>{detailItem.isDeleted ? 'Удалён' : 'Активен'}</Typography></Grid>
                <Grid item xs={6}><Typography variant="subtitle2" color="#94a3b8">Попытки</Typography><Typography>{detailItem.attemptCount ?? '-'}</Typography></Grid>
                <Grid item xs={6}><Typography variant="subtitle2" color="#94a3b8">Создано</Typography><Typography>{formatDate((detailItem as unknown as Record<string, unknown>).createdAt as string | undefined)}</Typography></Grid>
                <Grid item xs={6}><Typography variant="subtitle2" color="#94a3b8">Удалено</Typography><Typography>{detailItem.deletedAt ? formatDate(detailItem.deletedAt) : '-'}</Typography></Grid>
              </Grid>
            </Stack>
          ) : (
            <CircularProgress size={24} />
          )}
        </DialogContent>
        <DialogActions sx={{ bgcolor: '#1a1d24' }}>
          <Button onClick={() => setDetailOpen(false)} sx={{ color: '#e2e8f0' }}>Закрыть</Button>
        </DialogActions>
      </Dialog>

      {/* Delete dialog */}
      <Dialog open={!!deleteItem} onClose={() => setDeleteItem(null)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ bgcolor: '#1a1d24', color: '#f0f2f5' }}>Мягкое удаление документа</DialogTitle>
        <DialogContent sx={{ bgcolor: '#0f1117', color: '#e2e8f0' }}>
          <Typography sx={{ mb: 1 }}>Документ: <strong>{deleteItem?.title}</strong> ({deleteItem?.type})</Typography>
          <FormControl fullWidth size="small" sx={{ mb: 1 }}>
            <InputLabel sx={{ color: '#94a3b8' }}>Причина</InputLabel>
            <Select value={deleteReason} onChange={(e) => setDeleteReason(e.target.value as AdminDocumentStateChangeRequest['reason'])} label="Причина" sx={{ color: '#e2e8f0', '.MuiOutlinedInput-notchedOutline': { borderColor: '#334155' } }}>
              <MenuItem value="INCORRECT_UPLOAD">Неверная загрузка</MenuItem>
              <MenuItem value="DUPLICATE">Дубликат</MenuItem>
              <MenuItem value="IRRELEVANT">Неактуально</MenuItem>
              <MenuItem value="OTHER">Другое</MenuItem>
            </Select>
          </FormControl>
          {deleteReason === 'OTHER' && (
            <TextField fullWidth size="small" label="Пояснение" value={deleteExplanation} onChange={(e) => setDeleteExplanation(e.target.value)} multiline rows={2} InputProps={{ sx: { color: '#e2e8f0', '& .MuiOutlinedInput-notchedOutline': { borderColor: '#334155' } } }} InputLabelProps={{ sx: { color: '#94a3b8' } }} />
          )}
        </DialogContent>
        <DialogActions sx={{ bgcolor: '#1a1d24' }}>
          <Button onClick={() => setDeleteItem(null)} sx={{ color: '#94a3b8' }}>Отмена</Button>
          <Button variant="contained" disabled={!isDeleteValid || deleteMutation.isPending} onClick={() => {
            if (deleteItem) deleteMutation.mutate({ type, id: deleteItem.id, payload: { reason: deleteReason, explanation: deleteExplanation.trim() || undefined } });
          }} sx={{ bgcolor: '#ef4444', '&:hover': { bgcolor: '#dc2626' } }}>Удалить</Button>
        </DialogActions>
      </Dialog>

      {/* Bulk soft delete dialog */}
      <Dialog open={bulkDeleteOpen} onClose={() => !bulkDeleteMutation.isPending && setBulkDeleteOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ bgcolor: '#1a1d24', color: '#f0f2f5' }}>Массовое мягкое удаление</DialogTitle>
        <DialogContent sx={{ bgcolor: '#0f1117', color: '#e2e8f0' }}>
          <Typography sx={{ mb: 1 }}><strong>{selectedRows.length}</strong> документов выбрано</Typography>
          <FormControl fullWidth size="small" sx={{ mb: 1 }}>
            <InputLabel sx={{ color: '#94a3b8' }}>Причина</InputLabel>
            <Select value={bulkReason} onChange={(e) => setBulkReason(e.target.value as 'INCORRECT_UPLOAD' | 'DUPLICATE' | 'IRRELEVANT' | 'OTHER')} label="Причина" sx={{ color: '#e2e8f0', '.MuiOutlinedInput-notchedOutline': { borderColor: '#334155' } }}>
              <MenuItem value="INCORRECT_UPLOAD">Неверная загрузка</MenuItem>
              <MenuItem value="DUPLICATE">Дубликат</MenuItem>
              <MenuItem value="IRRELEVANT">Неактуально</MenuItem>
              <MenuItem value="OTHER">Другое</MenuItem>
            </Select>
          </FormControl>
          {bulkReason === 'OTHER' && (
            <TextField fullWidth size="small" label="Пояснение" value={bulkExplanation} onChange={(e) => setBulkExplanation(e.target.value)} multiline rows={2} InputProps={{ sx: { color: '#e2e8f0', '& .MuiOutlinedInput-notchedOutline': { borderColor: '#334155' } } }} InputLabelProps={{ sx: { color: '#94a3b8' } }} />
          )}
        </DialogContent>
        <DialogActions sx={{ bgcolor: '#1a1d24' }}>
          <Button onClick={() => !bulkDeleteMutation.isPending && setBulkDeleteOpen(false)} sx={{ color: '#94a3b8' }}>Отмена</Button>
          <Button variant="contained" disabled={(bulkReason === 'OTHER' && !bulkExplanation.trim()) || bulkDeleteMutation.isPending} onClick={() => {
            bulkDeleteMutation.mutate({
              targets: selectedRows.map((r) => ({ type: r.type as AdminDocumentType, id: r.id })),
              reason: bulkReason === 'OTHER' ? bulkExplanation.trim() : bulkReason,
            });
          }} sx={{ bgcolor: '#ef4444', '&:hover': { bgcolor: '#dc2626' } }}>Удалить выбранные</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
