import { useState, useMemo } from 'react';
import {
  Box, Typography, TextField, CircularProgress, Alert, Pagination, Snackbar,
  Checkbox, Button, IconButton, Dialog, DialogTitle, DialogContent, DialogActions
} from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { SchoolPointAudioPlayer } from '../../../shared/audio';
import { apiClient } from '../../../shared/api/client/ApiClient';
import type { PageResponse } from '../../../shared/api/types';

interface MyAudioItem {
  assetStorageKey: string;
  title?: string | null;
  mimeType?: string;
  sizeBytes?: number;
}

export const MyAudioPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [itemToDelete, setItemToDelete] = useState<string | null>(null);
  const [isBulkConfirmOpen, setIsBulkConfirmOpen] = useState(false);
  const [notification, setNotification] = useState<{ open: boolean; message: string; severity: 'success' | 'warning' | 'error' | 'info' }>({ open: false, message: '', severity: 'info' });
  const size = 20;
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery<PageResponse<MyAudioItem>>({
    queryKey: ['my-audio', search, page],
    queryFn: async () => {
      const query = new URLSearchParams();
      if (search) query.set('search', search);
      query.set('page', String(page));
      query.set('size', String(size));
      return await apiClient.get(`/api/v1/assets/my-audio?${query.toString()}`);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (keys: string[]) => {
      return await apiClient.post(`/api/v1/assets/bulk-delete`, { storageKeys: keys });
    },
    onSuccess: (response: any) => {
      const queued = response?.queuedCount ?? 0;
      const blocked = response?.blockedCount ?? 0;
      setSelectedKeys(new Set());
      setIsBulkConfirmOpen(false);
      setItemToDelete(null);
      queryClient.invalidateQueries({ queryKey: ['my-audio'] });
      if (queued > 0 && blocked > 0) {
        setNotification({ open: true, message: `Удалено: ${queued}. Не удалось удалить: ${blocked} (файлы используются в учебных материалах)`, severity: 'warning' });
      } else if (queued === 0 && blocked > 0) {
        setNotification({ open: true, message: `Удаление отклонено: все выбранные файлы (${blocked} шт.) используются в учебных материалах`, severity: 'error' });
      } else {
        setNotification({ open: true, message: `Успешно удалено аудиофайлов: ${queued}`, severity: 'success' });
      }
    },
    onError: (err: any) => {
      console.error('Bulk delete error', err);
      setNotification({ open: true, message: (err as Error)?.message || 'Произошла непредвиденная ошибка при удалении', severity: 'error' });
    },
  });

  const allIds = useMemo(() => (Array.isArray(data?.content) ? data.content.map((a: MyAudioItem) => a.assetStorageKey).filter((key): key is string => Boolean(key)) : []), [data]);
  const allSelected = allIds.length > 0 && allIds.every((id: string) => selectedKeys.has(id));

  const toggleSelect = (key: string) => {
    const next = new Set(selectedKeys);
    if (next.has(key)) next.delete(key); else next.add(key);
    setSelectedKeys(next);
  };

  const toggleSelectAll = () => {
    if (allSelected) setSelectedKeys(new Set());
    else setSelectedKeys(new Set(allIds));
  };

  const confirmDelete = () => {
    const keysToDelete = itemToDelete ? [itemToDelete] : Array.from(selectedKeys);
    if (keysToDelete.length === 0) return;
    deleteMutation.mutate(keysToDelete);
    setIsBulkConfirmOpen(false);
    setItemToDelete(null);
  };

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h5" gutterBottom>Мои аудиофайлы</Typography>
      <TextField
        label="Поиск"
        value={search}
        onChange={(e) => { setSearch(e.target.value); setPage(0); setSelectedKeys(new Set()); }}
        sx={{ mb: 2, maxWidth: 400 }}
      />
      {isLoading && <CircularProgress />}
      {error && <Alert severity="error">{(error as Error)?.message ?? String(error?.message || 'Ошибка загрузки аудио')}</Alert>}

      {data && (
        <>
          <Typography variant="body2" sx={{ mb: 1 }}>
            {data.totalElements != null ? `Найдено: ${data.totalElements}` : ''}
          </Typography>
          {Array.isArray(data.content) && data.content.length > 0 && (
            <Box sx={{ mb: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
              <Button size="small" variant="outlined" onClick={toggleSelectAll}>
                {allSelected ? 'Снять выбор' : 'Выбрать все на странице'}
              </Button>
              <Typography variant="body2" color="text.secondary">
                Выбрано: {selectedKeys.size}
              </Typography>
              {selectedKeys.size > 0 && (
                <Button size="small" color="error" variant="contained" onClick={() => { setItemToDelete(null); setIsBulkConfirmOpen(true); }}>
                  Удалить выбранные
                </Button>
              )}
            </Box>
          )}
          {Array.isArray(data.content) && data.content.length === 0 && (
            <Typography color="text.secondary">Аудиофайлов пока нет.</Typography>
          )}
          {data.content.map((asset: MyAudioItem) => (
            <Box key={asset.assetStorageKey} sx={{ mb: 2, border: 1, borderColor: 'divider', borderRadius: 1, p: 2, display: 'flex', flexDirection: 'column', gap: 1 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Checkbox
                  size="small"
                  checked={selectedKeys.has(asset.assetStorageKey)}
                  onChange={() => toggleSelect(asset.assetStorageKey)}
                />
                <Typography variant="subtitle1">{asset.title || 'Без названия'}</Typography>
                <IconButton size="small" color="error" onClick={() => { setItemToDelete(asset.assetStorageKey); setIsBulkConfirmOpen(true); }} aria-label="Удалить">
                  <DeleteOutlineIcon fontSize="small" />
                </IconButton>
              </Box>
              <Typography variant="body2" color="text.secondary">{asset.mimeType} · {asset.sizeBytes ? `${asset.sizeBytes} B` : '—'}</Typography>
              <SchoolPointAudioPlayer assetUuid={asset.assetStorageKey} title={asset.title ?? undefined} />
            </Box>
          ))}
          {isBulkConfirmOpen && (
            <Dialog open={isBulkConfirmOpen} onClose={() => setIsBulkConfirmOpen(false)}>
              <DialogTitle>Подтверждение удаления</DialogTitle>
              <DialogContent>
                <Typography>
                  {itemToDelete
                    ? 'Удалить выбранный аудиофайл?'
                    : `Удалить выбранные аудиофайлы (${selectedKeys.size} шт.)?`}
                </Typography>
              </DialogContent>
              <DialogActions>
                <Button onClick={() => setIsBulkConfirmOpen(false)}>Отмена</Button>
                <Button onClick={confirmDelete} color="error" variant="contained">Удалить</Button>
              </DialogActions>
            </Dialog>
          )}
          {data.totalPages > 1 && (
            <Pagination count={data.totalPages} page={page + 1} onChange={(_, p) => setPage(p - 1)} />
          )}
          <Snackbar
            open={notification.open}
            autoHideDuration={6000}
            onClose={() => setNotification(prev => ({ ...prev, open: false }))}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          >
            <Alert severity={notification.severity} onClose={() => setNotification(prev => ({ ...prev, open: false }))}>
              {notification.message}
            </Alert>
          </Snackbar>
        </>
      )}
    </Box>
  );
};

export default MyAudioPage;
