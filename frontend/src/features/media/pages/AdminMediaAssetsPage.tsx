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
  Pagination,
  CircularProgress,
  Alert,
  Button,
  InputAdornment,
  Tooltip,
  Dialog,
  Drawer,
  DialogTitle,
  DialogContent,
  DialogActions,
  Snackbar,
  Checkbox,
  MenuItem,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import AudiotrackIcon from '@mui/icons-material/Audiotrack';
import ImageIcon from '@mui/icons-material/Image';
import VideocamIcon from '@mui/icons-material/Videocam';
import DescriptionIcon from '@mui/icons-material/Description';
import DeleteForeverIcon from '@mui/icons-material/DeleteForever';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import SelectAllIcon from '@mui/icons-material/SelectAll';
import { useQuery } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import { apiClient } from '../../../shared/api/client/ApiClient';

interface MediaAssetDocumentLink {
  documentType: string;
  referenceId: string;
  title: string | null;
  isActive: boolean;
}

interface RegistryItem {
  id: number;
  originalName: string;
  storageKey: string;
  createdById: number;
  createdByLogin: string | null;
  isDeleted: boolean;
  createdAt: string;
  lessonId: number | null;
  lessonTitle: string | null;
  sizeBytes: number;
  mimeType: string;
  status: string;
  assetType: string | null;
  orphanedAt: string | null;
  relatedDocuments: MediaAssetDocumentLink[];
}

interface RegistryResponse {
  content: RegistryItem[];
  totalPages: number;
  totalElements: number;
  number: number;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 Б';
  const k = 1024;
  const sizes = ['Б', 'КБ', 'МБ', 'ГБ'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

async function fetchRegistry(assetType: string, search: string, page: number, size: number): Promise<RegistryResponse> {
  return await apiClient.get<RegistryResponse>('/api/admin/media/assets/registry', {
    params: { assetType, search: search || undefined, page, size },
  });
}

export const AdminMediaAssetsPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const pathType = location.pathname.split('/').pop();
  const { assetType, title, icon, subtitle } = useMemo(() => {
    switch (pathType) {
      case 'images':
        return {
          assetType: 'IMAGE',
          title: 'Реестр изображений',
          icon: <ImageIcon sx={{ color: '#4a90e2', fontSize: 32 }} />,
          subtitle: 'Административный просмотр загруженных изображений',
        };
      case 'video':
        return {
          assetType: 'VIDEO',
          title: 'Реестр видеофайлов',
          icon: <VideocamIcon sx={{ color: '#27ae60', fontSize: 32 }} />,
          subtitle: 'Административный просмотр загруженных видеофайлов',
        };
      case 'documents':
        return {
          assetType: 'FILE',
          title: 'Реестр документов',
          icon: <DescriptionIcon sx={{ color: '#e74c3c', fontSize: 32 }} />,
          subtitle: 'Административный просмотр загруженных PDF-документов',
        };
      default:
        return {
          assetType: 'AUDIO',
          title: 'Реестр аудиофайлов',
          icon: <AudiotrackIcon sx={{ color: '#e67e22', fontSize: 32 }} />,
          subtitle: 'Административный просмотр загруженных аудиофайлов из media_asset',
        };
    }
  }, [pathType]);

  const [search, setSearch] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const size = 20;

  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [singleDeleteTarget, setSingleDeleteTarget] = useState<RegistryItem | null>(null);
  const [isBulkDialogOpen, setIsBulkDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteReason, setDeleteReason] = useState<string>('OTHER');
  const [deleteExplanation, setDeleteExplanation] = useState('');
  const [selectedRows, setSelectedRows] = useState<Array<{ type: string; id: string }>>([]);
  const [isSoftDeleteDialogOpen, setIsSoftDeleteDialogOpen] = useState(false);
  const [softDeleteReason, setSoftDeleteReason] = useState('OTHER');
  const [softDeleteExplanation, setSoftDeleteExplanation] = useState('');
  const [notification, setNotification] = useState<{ message: string; severity: 'success' | 'error' } | null>(null);
  const [detailItem, setDetailItem] = useState<RegistryItem | null>(null);

  const isDeleteFormValid = (() => {
    if (deleteReason === 'OTHER') {
      return deleteExplanation.trim().length > 0;
    }
    return true;
  })();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['mediaAssetsRegistry', assetType, searchQuery, page, size],
    queryFn: () => fetchRegistry(assetType, searchQuery, page - 1, size),
  });

  const items = useMemo(() => data?.content ?? [], [data]);
  const deletedItemsCount = useMemo(() => items.filter((i) => i.isDeleted || i.status === 'DELETED').length, [items]);

  const isAllSelected = items.length > 0 && items.every((i) => selectedIds.has(i.id));
  const isSomeSelected = items.some((i) => selectedIds.has(i.id)) && !isAllSelected;

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds(new Set());
    } else {
      const next = new Set<number>();
      items.forEach((i) => next.add(i.id));
      setSelectedIds(next);
    }
  };

  const handleToggleItem = (id: number) => {
    const next = new Set(selectedIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedIds(next);
  };

  const handleSelectAllDeleted = () => {
    const next = new Set<number>();
    items.filter((i) => i.isDeleted || i.status === 'DELETED').forEach((i) => next.add(i.id));
    setSelectedIds(next);
  };

  const handleSearch = () => {
    setPage(1);
    setSelectedIds(new Set());
    setSearchQuery(search.trim());
  };

  const handlePageChange = (_: React.ChangeEvent<unknown>, value: number) => {
    setPage(value);
    setSelectedIds(new Set());
  };

  const handleCloseDeleteDialog = () => {
    if (!isDeleting) {
      setSingleDeleteTarget(null);
      setDeleteReason('OTHER');
      setDeleteExplanation('');
    }
  };

  const handleCloseBulkDelete = () => {
    if (!isDeleting) {
      setIsBulkDialogOpen(false);
      setDeleteReason('OTHER');
      setDeleteExplanation('');
    }
  };

  const handleSingleDelete = async () => {
    if (!singleDeleteTarget || isDeleting || !isDeleteFormValid) return;
    setIsDeleting(true);
    try {
      const payload = {
        reason: deleteReason,
        details: deleteExplanation.trim(),
      };
      await apiClient.delete(`/api/admin/media/assets/${singleDeleteTarget.id}`, { data: payload });
      setNotification({ message: `Файл "${singleDeleteTarget.originalName}" успешно окончательно удалён.`, severity: 'success' });
      selectedIds.delete(singleDeleteTarget.id);
      setSelectedIds(new Set(selectedIds));
      setSingleDeleteTarget(null);
      setDeleteReason('OTHER');
      setDeleteExplanation('');
      refetch();
    } catch (e: unknown) {
      const err = e as { response?: { status?: number; data?: { message?: string } | string }; message?: string };
      const status = err?.response?.status ?? 0;
      const msg = (err?.response?.data as { message?: string } | undefined)?.message || (err?.response?.data as string | undefined) || err?.message || 'Не удалось удалить файл.';
      if (status === 404) {
        setNotification({ message: msg || 'Файл или документ больше недоступен или уже удалён.', severity: 'error' });
      } else if (status === 409) {
        setNotification({ message: msg || 'Удаление заблокировано: файл используется в опубликованных материалах или имеет зависимости.', severity: 'error' });
      } else {
        setNotification({ message: msg, severity: 'error' });
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleBulkDelete = async () => {
    if (isDeleting || selectedIds.size === 0 || !isDeleteFormValid) return;
    setIsDeleting(true);
    try {
      const payload = {
        ids: Array.from(selectedIds),
        reason: deleteReason,
        details: deleteExplanation.trim(),
      };
      const res = await apiClient.post('/api/admin/media/assets/bulk-delete', payload) as { deletedCount?: number };
      const deletedCount = res?.deletedCount ?? payload.ids.length;
      setNotification({ message: `Успешно окончательно удалено файлов: ${deletedCount}`, severity: 'success' });
      setSelectedIds(new Set());
      setDeleteReason('OTHER');
      setDeleteExplanation('');
      setIsBulkDialogOpen(false);
      refetch();
    } catch (e: unknown) {
      const err = e as { response?: { status?: number; data?: { message?: string } | string }; message?: string };
      const bulkStatus = err?.response?.status ?? 0;
      const bulkMsg = (err?.response?.data as { message?: string } | undefined)?.message || (err?.response?.data as string | undefined) || err?.message || 'Ошибка массового удаления.';
      if (bulkStatus === 404) {
        setNotification({ message: bulkMsg || 'Файл или документ больше недоступен или уже удалён.', severity: 'error' });
      } else if (bulkStatus === 409) {
        setNotification({ message: bulkMsg || 'Удаление заблокировано: файл используется в опубликованных материалах или имеет зависимости.', severity: 'error' });
      } else {
        setNotification({ message: bulkMsg, severity: 'error' });
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleBulkSoftDelete = async (reason: string) => {
    try {
      await apiClient.post('/api/admin/media/documents/bulk-soft-delete', {
        targets: selectedRows.map((r) => ({ type: r.type, id: r.id })),
        reason,
      });
      setNotification({ message: 'Выбранные документы успешно удалены', severity: 'success' });
      setSelectedRows([]);
      setIsSoftDeleteDialogOpen(false);
      setSoftDeleteReason('OTHER');
      setSoftDeleteExplanation('');
      refetch();
    } catch (error) {
      setNotification({ message: 'Ошибка при массовом удалении документов', severity: 'error' });
    }
  };

  const handleCloseSoftDeleteDialog = () => {
    if (!isDeleting) {
      setIsSoftDeleteDialogOpen(false);
      setSoftDeleteReason('OTHER');
      setSoftDeleteExplanation('');
    }
  };

  return (
    <Box sx={{ p: 3, maxWidth: 1600, mx: 'auto' }}>
      <Button
        startIcon={<ArrowBackIcon />}
        onClick={() => navigate('/system/media')}
        sx={{ mb: 2, textTransform: 'none', color: 'text.secondary', '&:hover': { color: 'text.primary' } }}
      >
        Назад к управлению медиа
      </Button>

      <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 0.5 }}>
        {icon}
        <Typography variant="h4" fontWeight={600}>
          {title}
        </Typography>
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        {subtitle}
      </Typography>

      {deletedItemsCount > 0 && (
        <Stack direction="row" spacing={2} sx={{ mb: 2.5 }} alignItems="center">
          <Button
            size="small"
            variant="outlined"
            color="warning"
            startIcon={<SelectAllIcon />}
            onClick={handleSelectAllDeleted}
            sx={{ textTransform: 'none' }}
          >
            Выбрать все удалённые на странице ({deletedItemsCount})
          </Button>
        </Stack>
      )}

      {selectedIds.size > 0 && (
        <Paper
          sx={{
            p: 1.5,
            px: 2.5,
            mb: 2.5,
            bgcolor: 'rgba(239, 83, 80, 0.08)',
            border: '1px solid rgba(239, 83, 80, 0.3)',
            borderRadius: 2,
          }}
        >
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="subtitle2" fontWeight={600} color="error.main">
              Выбрано записей: {selectedIds.size}
            </Typography>
            <Stack direction="row" spacing={1.5}>
              <Button size="small" onClick={() => setSelectedIds(new Set())} sx={{ textTransform: 'none' }}>
                Снять выбор
              </Button>
              <Button
                variant="contained"
                color="error"
                size="small"
                startIcon={<DeleteForeverIcon />}
                onClick={() => setIsBulkDialogOpen(true)}
                sx={{ textTransform: 'none' }}
              >
                Окончательно удалить ({selectedIds.size})
              </Button>
            </Stack>
          </Stack>
        </Paper>
      )}

      <Stack direction="row" spacing={2} sx={{ mb: 3 }} alignItems="center">
        <TextField
          placeholder="Поиск по имени файла или логину..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
          size="small"
          sx={{ width: 420 }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" sx={{ color: 'text.secondary' }} />
              </InputAdornment>
            ),
          }}
        />
        <Button variant="contained" onClick={handleSearch} sx={{ textTransform: 'none' }}>
          Найти
        </Button>
      </Stack>

      {isLoading && (
        <Stack alignItems="center" sx={{ py: 6 }}>
          <CircularProgress />
        </Stack>
      )}

      {isError && (
        <Alert severity="error" sx={{ mb: 3 }}>
          Не удалось загрузить реестр. Пожалуйста, обновите страницу.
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
                  <TableCell sx={{ fontWeight: 600, py: 1.5 }}>ID</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>ИМЯ ФАЙЛА / UUID</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>ЛОГИН</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>ID АВТОРА</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>СТАТУС</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>УДАЛЁН</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>ДАТА ЗАГРУЗКИ</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>ID УРОКА</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>РАЗМЕР</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>MIME-ТИП</TableCell>
                  <TableCell sx={{ fontWeight: 600 }} align="center">ДЕЙСТВИЯ</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((item) => {
                  const isSelected = selectedIds.has(item.id);
                  return (
                    <TableRow key={item.id} hover selected={isSelected}>
                      <TableCell padding="checkbox">
                        <Checkbox
                          size="small"
                          checked={isSelected}
                          onChange={() => handleToggleItem(item.id)}
                        />
                      </TableCell>
                      <TableCell sx={{ color: 'text.secondary', fontFamily: 'monospace' }}>
                        {item.id}
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" fontWeight={600} sx={{ color: 'text.primary' }}>
                          {item.originalName}
                        </Typography>
                        {item.storageKey && (
                          <Stack direction="row" alignItems="center" spacing={0.5} sx={{ mt: 0.5 }}>
                            <Typography
                              variant="caption"
                              sx={{
                                fontFamily: 'monospace',
                                color: 'text.secondary',
                                bgcolor: 'rgba(255, 255, 255, 0.05)',
                                px: 0.8,
                                py: 0.2,
                                borderRadius: 1,
                                fontSize: '0.75rem',
                              }}
                            >
                              {item.storageKey}
                            </Typography>
                            <Tooltip title="Скопировать UUID файла">
                              <IconButton
                                size="small"
                                onClick={() => {
                                  navigator.clipboard.writeText(item.storageKey);
                                  setNotification({ message: `UUID скопирован: ${item.storageKey}`, severity: 'success' });
                                }}
                                sx={{ p: 0.3 }}
                              >
                                <ContentCopyIcon sx={{ fontSize: 14, color: 'text.secondary' }} />
                              </IconButton>
                            </Tooltip>
                          </Stack>
                        )}
                      </TableCell>
                      <TableCell>{item.createdByLogin ?? '—'}</TableCell>
                      <TableCell sx={{ color: 'text.secondary' }}>{item.createdById}</TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.5} alignItems="center">
                          <Chip
                            size="small"
                            label={item.status}
                            color={item.status === 'ACTIVE' ? 'success' : item.status === 'DELETED' ? 'error' : 'default'}
                            variant={item.status === 'ACTIVE' ? 'filled' : 'outlined'}
                            sx={{ fontSize: '0.75rem', fontWeight: 600 }}
                          />
                          {item.assetType && (
                            <Chip size="small" label={item.assetType} variant="outlined" sx={{ fontSize: '0.7rem', height: 22 }} />
                          )}
                        </Stack>
                      </TableCell>
                      <TableCell>
                        {item.isDeleted ? (
                          <Typography variant="body2" color="error.main" fontWeight={500}>
                            Да
                          </Typography>
                        ) : (
                          <Typography variant="body2" color="text.secondary">
                            Нет
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell sx={{ color: 'text.secondary', fontSize: '0.85rem' }}>
                        {new Date(item.createdAt).toLocaleString('ru-RU')}
                      </TableCell>
                      <TableCell sx={{ color: 'text.secondary' }}>
                        <Typography variant="body2">{item.lessonId ?? '—'}</Typography>
                        {item.lessonTitle && (
                          <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '0.75rem' }}>
                            {item.lessonTitle}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
                        {formatBytes(item.sizeBytes)}
                      </TableCell>
                      <TableCell sx={{ color: 'text.secondary', fontSize: '0.85rem' }}>
                        {item.mimeType}
                      </TableCell>
                      <TableCell align="center">
                        <Stack direction="row" spacing={0.5} justifyContent="center">
                          <Button
                            size="small"
                            variant="outlined"
                            sx={{ minWidth: 0, px: 1, fontSize: '0.7rem', textTransform: 'none' }}
                            onClick={() => setDetailItem(item)}
                          >
                            Подробнее
                          </Button>
                          <Tooltip title="Окончательно удалить (с диска и из БД)">
                            <IconButton color="error" size="small" onClick={() => setSingleDeleteTarget(item)}>
                              <DeleteForeverIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  );
                })}

                {items.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={12} align="center" sx={{ py: 6 }}>
                      <Typography color="text.secondary">Файлы не найдены</Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>

          {data && data.totalPages > 1 && (
            <Stack direction="row" justifyContent="center" sx={{ py: 2.5, borderTop: (t) => `1px solid ${t.palette.divider}` }}>
              <Pagination
                count={data.totalPages}
                page={page}
                onChange={handlePageChange}
                color="primary"
                showFirstButton
                showLastButton
              />
            </Stack>
          )}
        </Paper>
      )}

      <Dialog open={Boolean(singleDeleteTarget)} onClose={() => !isDeleting && setSingleDeleteTarget(null)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Окончательное удаление файла</DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 1.5 }}>
            Вы уверены, что хотите окончательно удалить файл <strong>«{singleDeleteTarget?.originalName}»</strong> (ID: {singleDeleteTarget?.id})?
          </Typography>
          <Alert severity="warning" sx={{ mb: 1.5 }}>
            Это действие <strong>необратимо</strong>. Файл будет стёрт из файлового хранилища, а запись полностью удалена из базы данных.
          </Alert>
          <TextField
            select
            fullWidth
            size="small"
            label="Причина удаления"
            value={deleteReason}
            onChange={(e) => setDeleteReason(e.target.value)}
            sx={{ mb: 1.5 }}
          >
            <MenuItem value="DUPLICATE_FILE">Дубликат файла</MenuItem>
            <MenuItem value="INCORRECT_UPLOAD">Ошибочная загрузка</MenuItem>
            <MenuItem value="POLICY_VIOLATION">Нарушение требований</MenuItem>
            <MenuItem value="OTHER">Другая причина</MenuItem>
          </TextField>
          {deleteReason === 'OTHER' && (
            <TextField
              fullWidth
              size="small"
              label="Пояснение (обязательно)"
              value={deleteExplanation}
              onChange={(e) => setDeleteExplanation(e.target.value)}
              multiline
              rows={2}
              sx={{ mb: 1 }}
            />
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={handleCloseDeleteDialog} disabled={isDeleting} sx={{ textTransform: 'none' }}>
            Отмена
          </Button>
          <Button color="error" variant="contained" onClick={handleSingleDelete} disabled={isDeleting || !isDeleteFormValid} sx={{ textTransform: 'none' }}>
            {isDeleting ? <CircularProgress size={20} color="inherit" /> : 'Удалить окончательно'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={isBulkDialogOpen} onClose={() => { if (!isDeleting) { setIsBulkDialogOpen(false); setDeleteReason('OTHER'); setDeleteExplanation(''); } }} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Массовое окончательное удаление</DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 1.5 }}>
            Вы действительно хотите окончательно удалить <strong>{selectedIds.size} выбранных файлов</strong> из системы?
          </Typography>
          <Alert severity="warning" sx={{ mb: 1.5 }}>
            Это действие <strong>необратимо</strong>. Записи будут удалены из базы данных, а соответствующие файлы стёрты с диска.
          </Alert>
          <TextField
            select
            fullWidth
            size="small"
            label="Причина удаления"
            value={deleteReason}
            onChange={(e) => setDeleteReason(e.target.value)}
            sx={{ mb: 1.5 }}
          >
            <MenuItem value="DUPLICATE_FILE">Дубликат файла</MenuItem>
            <MenuItem value="INCORRECT_UPLOAD">Ошибочная загрузка</MenuItem>
            <MenuItem value="POLICY_VIOLATION">Нарушение требований</MenuItem>
            <MenuItem value="OTHER">Другая причина</MenuItem>
          </TextField>
          {deleteReason === 'OTHER' && (
            <TextField
              fullWidth
              size="small"
              label="Пояснение (обязательно)"
              value={deleteExplanation}
              onChange={(e) => setDeleteExplanation(e.target.value)}
              multiline
              rows={2}
              sx={{ mb: 1 }}
            />
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={handleCloseBulkDelete} disabled={isDeleting} sx={{ textTransform: 'none' }}>
            Отмена
          </Button>
          <Button color="error" variant="contained" onClick={handleBulkDelete} disabled={isDeleting || !isDeleteFormValid} sx={{ textTransform: 'none' }}>
            {isDeleting ? <CircularProgress size={20} color="inherit" /> : `Удалить ${selectedIds.size} файлов`}
          </Button>
        </DialogActions>
      </Dialog>

      <Drawer anchor="right" open={Boolean(detailItem)} onClose={() => setDetailItem(null)} PaperProps={{ sx: { width: { xs: '100%', sm: 520 }, p: 3 } }}>
        <Typography variant="h5" fontWeight={600} sx={{ mb: 0.5 }}>
          Детали файла
        </Typography>
        {detailItem && (
          <>
            <Typography variant="h6" sx={{ mt: 2, mb: 1 }}>{detailItem.originalName}</Typography>
            <Stack spacing={0.5} sx={{ mb: 2 }}>
              <Typography variant="body2"><strong>ID:</strong> {detailItem.id}</Typography>
              <Typography variant="body2"><strong>Storage Key:</strong> {detailItem.storageKey}</Typography>
              <Typography variant="body2"><strong>ID автора:</strong> {detailItem.createdById}</Typography>
              <Typography variant="body2"><strong>Логин автора:</strong> {detailItem.createdByLogin ?? '—'}</Typography>
              <Typography variant="body2"><strong>Тип файла (DB):</strong> {detailItem.assetType ?? '—'}</Typography>
              <Typography variant="body2"><strong>MIME:</strong> {detailItem.mimeType}</Typography>
              <Typography variant="body2"><strong>Размер:</strong> {formatBytes(detailItem.sizeBytes)}</Typography>
              <Typography variant="body2"><strong>Статус:</strong> {detailItem.status}</Typography>
              <Typography variant="body2"><strong>Удалён:</strong> {detailItem.isDeleted ? 'Да' : 'Нет'}</Typography>
              <Typography variant="body2"><strong>Orphaned At:</strong> {detailItem.orphanedAt ? new Date(detailItem.orphanedAt).toLocaleString('ru-RU') : '—'}</Typography>
              <Typography variant="body2"><strong>Урок (ID):</strong> {detailItem.lessonId ?? '—'}</Typography>
              <Typography variant="body2"><strong>Урок (название):</strong> {detailItem.lessonTitle ?? '—'}</Typography>
            </Stack>

            <Typography variant="subtitle1" fontWeight={600} sx={{ mt: 2 }}>Связанные логические документы</Typography>
            <Alert severity="info" sx={{ mb: 1.5, fontSize: '0.85rem' }}>
              Здесь отображаются прямые связи с PDF- и Audio-упражнениями (через <code>media_asset_id</code>). Связи с учебными документами через JSONB-контент (<code>lesson_document</code>) в этой версии не отображаются для избежания N+1.
            </Alert>
            {detailItem.relatedDocuments && detailItem.relatedDocuments.length > 0 ? (
              <Stack spacing={0.5}>
                {detailItem.relatedDocuments.map((doc, idx) => (
                  <Paper key={idx} variant="outlined" sx={{ p: 1 }}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography variant="body2" fontWeight={600}>{doc.documentType}</Typography>
                      <Chip size="small" label={doc.isActive ? 'Активен' : 'Удалён'} color={doc.isActive ? 'success' : 'default'} sx={{ fontSize: '0.7rem' }} />
                    </Stack>
                    <Typography variant="caption" color="text.secondary">{doc.title ?? 'Без названия'}</Typography>
                    <Typography variant="caption" color="text.secondary">ID / UUID: {doc.referenceId}</Typography>
                  </Paper>
                ))}
              </Stack>
            ) : (
              <Typography variant="body2" color="text.secondary">Нет связанных логических документов для этого файла.</Typography>
            )}
            <Button sx={{ mt: 2 }} onClick={() => setDetailItem(null)}>Закрыть</Button>
          </>
        )}
      </Drawer>

      <Snackbar open={Boolean(notification)} autoHideDuration={4000} onClose={() => setNotification(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
        {notification ? <Alert severity={notification.severity}>{notification.message}</Alert> : undefined}
      </Snackbar>
    </Box>
  );
};
