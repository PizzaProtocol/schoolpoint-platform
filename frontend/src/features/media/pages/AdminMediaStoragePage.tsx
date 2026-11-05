import React, { useState, useMemo } from 'react';
import {
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Box,
  Stack,
  Chip,
  IconButton,
  CircularProgress,
  Alert,
  Button,
  InputAdornment,
  Tooltip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Select,
  MenuItem,
  Snackbar,
  Checkbox,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import StorageIcon from '@mui/icons-material/Storage';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteForeverIcon from '@mui/icons-material/DeleteForever';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import SelectAllIcon from '@mui/icons-material/SelectAll';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../../../shared/api/client/ApiClient';

interface StorageFileItem {
  shard: string;
  storageKey: string; // UUID на диске
  sizeBytes: number | null;
  originalName: string | null;
  assetId: number | null; // mediaAssetId
  assetType: string | null; // format
  status: string | null; // DB status (ACTIVE / DELETED / PENDING_DELETE / UNKNOWN)
  isDeleted: boolean | null;
  existsInDb: boolean;
  hasActiveReferences: boolean;
  fileStatus: 'FOUND' | 'MISSING';
  usageCount: number;
  sizeMismatch: boolean;
  associatedEntities: string[];
  mimeType: string | null;
  lastModified: string | null;
  physicalSizeBytes: number | null;
  createdAt: string | null;
  updatedAt: string | null;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes === 0) return '0 Б';
  const k = 1024;
  const sizes = ['Б', 'КБ', 'МБ', 'ГБ'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export const AdminMediaStoragePage: React.FC = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');

  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [isBulkDialogOpen, setIsBulkDialogOpen] = useState(false);
  const [singleDeleteTarget, setSingleDeleteTarget] = useState<StorageFileItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteReason, setDeleteReason] = useState('Очистка дискового пространства');
  const [deleteExplanation, setDeleteExplanation] = useState('');
  const [notification, setNotification] = useState<{ message: string; severity: 'success' | 'error' } | null>(null);

  const { data: items = [], isLoading, isError, refetch } = useQuery<StorageFileItem[]>({
    queryKey: ['mediaStorageInventory'],
    queryFn: async () => {
      return await apiClient.get<StorageFileItem[]>('/api/admin/media/storage/inventory');
    },
  });

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.storageKey.toLowerCase().includes(q) ||
        item.shard.toLowerCase().includes(q) ||
        (item.originalName && item.originalName.toLowerCase().includes(q))
    );
  }, [items, search]);

  const stats = useMemo(() => {
    const total = items.length;
    const inDb = items.filter((i) => i.existsInDb).length;
    const referenced = items.filter((i) => i.hasActiveReferences).length;
    const safeOrphans = items.filter((i) => !i.existsInDb && !i.hasActiveReferences).length;
    return { total, inDb, referenced, safeOrphans };
  }, [items]);

  const isAllSelected = filteredItems.length > 0 && filteredItems.every((i) => selectedKeys.has(i.storageKey));
  const isSomeSelected = filteredItems.some((i) => selectedKeys.has(i.storageKey)) && !isAllSelected;

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedKeys(new Set());
    } else {
      const next = new Set<string>();
      filteredItems.forEach((i) => next.add(i.storageKey));
      setSelectedKeys(next);
    }
  };

  const handleToggleItem = (key: string) => {
    const next = new Set(selectedKeys);
    if (next.has(key)) {
      next.delete(key);
    } else {
      next.add(key);
    }
    setSelectedKeys(next);
  };

  const handleSelectAllSafeOrphans = () => {
    const next = new Set<string>();
    items.filter((i) => !i.existsInDb && !i.hasActiveReferences).forEach((i) => next.add(i.storageKey));
    setSelectedKeys(next);
  };

  const handleSingleDelete = async () => {
    if (!singleDeleteTarget) return;
    setIsDeleting(true);
    try {
      await apiClient.delete(`/api/admin/media/assets/${singleDeleteTarget.assetId}`, { data: { reason: deleteReason || '', details: '' } });
      setNotification({ message: `Файл ${singleDeleteTarget.storageKey} успешно стёрт с диска.`, severity: 'success' });
      selectedKeys.delete(singleDeleteTarget.storageKey);
      setSelectedKeys(new Set(selectedKeys));
      setSingleDeleteTarget(null);
      refetch();
    } catch (e: unknown) {
      const err = e as { response?: { status?: number; data?: string | { message?: string } }; message?: string };
      const msg = (err?.response?.status === 409)
        ? (typeof err?.response?.data === 'string' ? err.response.data : (err?.message || 'Невозможно удалить файл: он используется в существующих документах или аудиоматериалах. Сначала удалите или замените все ссылки на этот файл.'))
        : ((typeof err?.response?.data === 'object' && err?.response?.data !== null) ? (err.response.data as { message?: string }).message : undefined) || err?.message || 'Не удалось удалить файл.';
      setNotification({ message: msg, severity: 'error' });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedKeys.size === 0) return;
    setIsDeleting(true);
    try {
      const numericIds = items.filter(i => selectedKeys.has(i.storageKey)).map(i => i.assetId).filter((id): id is number => id != null);
      const res = await apiClient.post('/api/admin/media/assets/bulk-delete', { ids: numericIds, reason: deleteReason || '', details: deleteExplanation.trim() }) as { deletedCount?: number };
      const deletedCount = res?.deletedCount ?? numericIds.length;
      setNotification({ message: `Успешно стёрто с диска файлов: ${deletedCount}`, severity: 'success' });
      setSelectedKeys(new Set());
      setIsBulkDialogOpen(false);
      refetch();
    } catch (e: unknown) {
      const err = e as { response?: { status?: number; data?: string | { message?: string } }; message?: string };
      const dataMsg = typeof err?.response?.data === 'object' && err?.response?.data !== null ? (err.response.data as { message?: string }).message : undefined;
      const msg = (err?.response?.status === 409)
        ? (typeof err?.response?.data === 'string' ? err.response.data : (dataMsg ? `Невозможно удалить: ${dataMsg}` : (err?.message || 'Невозможно удалить выбранные файлы: они используются в существующих документах или аудиоматериалах.')))
        : (dataMsg || err?.message || 'Ошибка массового удаления.');
      setNotification({ message: msg, severity: 'error' });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Box sx={{ p: 3, maxWidth: 1600, mx: 'auto' }}>
      <Button
        startIcon={<ArrowBackIcon />}
        onClick={() => navigate('/system/media/assets')}
        sx={{ mb: 2, textTransform: 'none', color: 'text.secondary', '&:hover': { color: 'text.primary' } }}
      >
        Назад к управлению медиа
      </Button>

      <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 0.5 }}>
        <StorageIcon sx={{ color: '#00bcd4', fontSize: 36 }} />
        <Typography variant="h4" fontWeight={600}>
          Файловое хранилище (Файлы на диске)
        </Typography>
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Прямой просмотр папки <code>data/media/assets</code> и сверка с БД. Администратор имеет права принудительного удаления.
      </Typography>

      <Stack direction="row" spacing={2} sx={{ mb: 3 }} alignItems="center" flexWrap="wrap">
        <Chip label={`Всего на диске: ${stats.total}`} color="default" variant="outlined" />
        <Chip icon={<CheckCircleOutlineIcon />} label={`В БД: ${stats.inDb}`} color="success" variant="outlined" />
        <Chip icon={<WarningAmberIcon />} label={`Используются в уроках: ${stats.referenced}`} color="info" variant="outlined" />
        {stats.safeOrphans > 0 && (
          <Button
            size="small"
            variant="contained"
            color="error"
            startIcon={<SelectAllIcon />}
            onClick={handleSelectAllSafeOrphans}
            sx={{ textTransform: 'none' }}
          >
            Выбрать мусорные для очистки ({stats.safeOrphans})
          </Button>
        )}
      </Stack>

      {selectedKeys.size > 0 && (
        <Paper
          sx={{
            p: 1.5,
            px: 2.5,
            mb: 2.5,
            bgcolor: 'rgba(0, 188, 212, 0.08)',
            border: '1px solid rgba(0, 188, 212, 0.3)',
            borderRadius: 2,
          }}
        >
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="subtitle2" fontWeight={600} color="primary.main">
              Выбрано файлов: {selectedKeys.size}
            </Typography>
            <Stack direction="row" spacing={1.5}>
              <Button size="small" onClick={() => setSelectedKeys(new Set())} sx={{ textTransform: 'none' }}>
                Снять выбор
              </Button>
              <Button
                variant="contained"
                color="error"
                size="small"
                startIcon={<DeleteForeverIcon />}
                onClick={() => { setIsBulkDialogOpen(true); setDeleteReason('OTHER'); setDeleteExplanation(''); }}
                sx={{ textTransform: 'none' }}
              >
                Удалить выбранные ({selectedKeys.size})
              </Button>
            </Stack>
          </Stack>
        </Paper>
      )}

      <TextField
        placeholder="Поиск по UUID / шард / имя файла..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        size="small"
        sx={{ width: 480, mb: 3 }}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon fontSize="small" sx={{ color: 'text.secondary' }} />
            </InputAdornment>
          ),
        }}
      />

      {isLoading && (
        <Stack alignItems="center" sx={{ py: 6 }}>
          <CircularProgress />
        </Stack>
      )}

      {isError && (
        <Alert severity="error" sx={{ mb: 3 }}>
          Не удалось просканировать файловое хранилище.
        </Alert>
      )}

      {!isLoading && !isError && (
        <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
          <TableContainer>
            <Table size="small">
              <TableHead sx={{ bgcolor: (t) => (t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.04)' : 'grey.50') }}>
                <TableRow>
                  <TableCell padding="checkbox">
                    <Checkbox
                      size="small"
                      checked={isAllSelected}
                      indeterminate={isSomeSelected}
                      onChange={handleToggleSelectAll}
                    />
                  </TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>ШАРД</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>UUID НА ДИСКЕ</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>МЕТКА</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>ФОРМАТ</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>DB СТАТУС</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>ДИСК</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>РАЗМЕР</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>ИСПОЛЬЗУЕТСЯ</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>СВЯЗАНЫ</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>ДЕЙСТВИЯ</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredItems.map((item) => {
                  const isSelected = selectedKeys.has(item.storageKey);
                  return (
                    <TableRow key={item.storageKey} hover selected={isSelected}>
                      <TableCell padding="checkbox">
                        <Checkbox
                          size="small"
                          checked={isSelected}
                          onChange={() => handleToggleItem(item.storageKey)}
                        />
                      </TableCell>

                      <TableCell sx={{ fontFamily: 'monospace', fontWeight: 600, color: '#00e676' }}>
                        {item.shard}
                      </TableCell>

                      <TableCell>
                        <Stack direction="row" alignItems="center" spacing={0.5}>
                          <Typography variant="body2" sx={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>
                            {item.storageKey}
                          </Typography>
                          <Tooltip title="Скопировать UUID">
                            <IconButton
                              size="small"
                              onClick={() => {
                                navigator.clipboard.writeText(item.storageKey);
                                setNotification({ message: 'UUID скопирован', severity: 'success' });
                              }}
                            >
                              <ContentCopyIcon sx={{ fontSize: 13, color: 'text.secondary' }} />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      </TableCell>

                      <TableCell>
                        {item.existsInDb ? (
                          <Box>
                            <Typography variant="body2" fontWeight={500}>
                              {item.originalName}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              ID: {item.assetId}
                            </Typography>
                          </Box>
                        ) : item.hasActiveReferences ? (
                          <Tooltip title="Файл привязан к материалам уроков в lesson_document. При удалении будет принудительно отвязан.">
                            <Chip size="small" icon={<WarningAmberIcon />} label="В уроке (нет в media_asset)" color="warning" />
                          </Tooltip>
                        ) : (
                          <Chip size="small" label="Мусорный (готов к очистке)" color="default" sx={{ bgcolor: 'rgba(244, 67, 54, 0.1)', color: '#ef5350', border: '1px solid #ef5350' }} />
                        )}
                      </TableCell>

                      <TableCell>{item.assetType ?? '—'}</TableCell>

                      <TableCell>
                        {item.status ? (
                          <Chip
                            size="small"
                            label={item.status}
                            color={item.status === 'ACTIVE' ? 'success' : 'default'}
                            variant="outlined"
                          />
                        ) : (
                          '—'
                        )}
                      </TableCell>

                      <TableCell>{formatBytes(item.sizeBytes ?? 0)}</TableCell>

                      <TableCell sx={{ fontSize: '0.85rem', color: 'text.secondary' }}>
                        {item.lastModified ? new Date(item.lastModified).toLocaleString('ru-RU') : '—'}
                      </TableCell>

                      <TableCell align="center">
                        <Tooltip title={item.hasActiveReferences ? "Принудительно стереть (файл используется в уроке)" : "Стереть с диска"}>
                          <IconButton color="error" size="small" onClick={() => setSingleDeleteTarget(item)}>
                            <DeleteForeverIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  );
                })}

                {filteredItems.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={9} align="center" sx={{ py: 6 }}>
                      <Typography color="text.secondary">Файлы на диске не найдены</Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      <Dialog open={Boolean(singleDeleteTarget)} onClose={() => !isDeleting && setSingleDeleteTarget(null)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Удаление физического файла с диска</DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 1.5 }}>
            Вы собираетесь физически стереть файл <strong>{singleDeleteTarget?.storageKey}</strong> с сервера.
          </Typography>
          <Select
            label="Причина удаления"
            value={deleteReason || ''}
            onChange={(e) => setDeleteReason(e.target.value as string)}
            size="small"
            fullWidth
            sx={{ mb: 1.5 }}
          >
            <MenuItem value="Очистка дискового пространства">Очистка дискового пространства</MenuItem>
            <MenuItem value="Удаление с диска">Удаление с диска</MenuItem>
            <MenuItem value="Освобождение места">Освобождение места</MenuItem>
            <MenuItem value="Некорректная загрузка">Некорректная загрузка</MenuItem>
            <MenuItem value="Дубликат">Дубликат</MenuItem>
          </Select>
          {singleDeleteTarget?.hasActiveReferences && (
            <Alert severity="error" sx={{ mt: 1.5 }}>
              ⚠️ <strong>Принудительное удаление администратором:</strong> этот файл прикреплён к материалам уроков. Файл будет безвозвратно стёрт с диска, а ссылки в уроках будут принудительно очищены.
            </Alert>
          )}
          {singleDeleteTarget?.existsInDb && (
            <Alert severity="warning" sx={{ mt: 1.5 }}>
              Внимание: этот файл связан с записью <strong>«{singleDeleteTarget.originalName}»</strong> (ID {singleDeleteTarget.assetId}). Запись в базе данных также будет удалена.
            </Alert>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setSingleDeleteTarget(null)} disabled={isDeleting} sx={{ textTransform: 'none' }}>
            Отмена
          </Button>
          <Button color="error" variant="contained" onClick={handleSingleDelete} disabled={isDeleting || !deleteReason || deleteReason.trim() === ''} sx={{ textTransform: 'none' }}>
            {isDeleting ? <CircularProgress size={20} color="inherit" /> : 'Стереть с диска'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={isBulkDialogOpen} onClose={() => !isDeleting && setIsBulkDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Массовое удаление файлов с диска</DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 1.5 }}>
            Вы действительно хотите физически стереть <strong>{selectedKeys.size} выбранных файлов</strong> с диска сервера?
          </Typography>
          <Alert severity="warning">
            Это действие необратимо. Файлы будут безвозвратно удалены из хранилища.
          </Alert>
          <Select
            label="Причина удаления"
            value={deleteReason}
            onChange={(e) => setDeleteReason(e.target.value as string)}
            size="small"
            fullWidth
            sx={{ mb: 1 }}
          >
            <MenuItem value="DUPLICATE_FILE">Дубликат файла</MenuItem>
            <MenuItem value="INCORRECT_UPLOAD">Ошибочная загрузка</MenuItem>
            <MenuItem value="POLICY_VIOLATION">Нарушение требований</MenuItem>
            <MenuItem value="OTHER">Другая причина</MenuItem>
          </Select>
          {deleteReason === 'OTHER' && (
            <TextField fullWidth size="small" label="Пояснение (обязательно)" value={deleteExplanation} onChange={(e) => setDeleteExplanation(e.target.value)} multiline rows={2} sx={{ mb: 1 }} />
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setIsBulkDialogOpen(false)} disabled={isDeleting} sx={{ textTransform: 'none' }}>
            Отмена
          </Button>
          <Button color="error" variant="contained" onClick={handleBulkDelete} disabled={isDeleting || !deleteReason || (deleteReason === 'OTHER' && !deleteExplanation.trim())} sx={{ textTransform: 'none' }}>
            {isDeleting ? <CircularProgress size={20} color="inherit" /> : `Стереть ${selectedKeys.size} файлов`}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={!!notification} autoHideDuration={4000} onClose={() => setNotification(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
        {notification ? <Alert severity={notification.severity}>{notification.message}</Alert> : undefined}
      </Snackbar>
    </Box>
  );
};
