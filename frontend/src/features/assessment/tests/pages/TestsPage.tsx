import React, { useState, useCallback, useMemo } from 'react';
import {
  Box, Button, Chip, FormControl, IconButton, InputLabel, MenuItem, Paper, Select, Table, TableBody, TableCell,
  TableHead, TableRow, TextField, Typography, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle,
} from '@mui/material';
import { Add as AddIcon, Edit as EditIcon, Delete as DeleteIcon, ContentCopy as CopyIcon, Search as SearchIcon } from '@mui/icons-material';
import { useNavigate, generatePath } from 'react-router-dom';
import { CONTENT_ROUTES } from '../../../../app/router/routes';
import { useQuizList, useDeleteQuiz } from '../hooks/useQuizMutations';

const PAGE_SIZE = 20;

const STATUS_CHIP: Record<string, { color: 'default' | 'warning' | 'success' | 'info'; label: string }> = {
  DRAFT: { color: 'warning', label: 'Черновик' },
  PUBLISHED: { color: 'success', label: 'Опубликован' },
  ARCHIVED: { color: 'default', label: 'Архив' },
};

export const TestsPage: React.FC = () => {
  const navigate = useNavigate();
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const filters = useMemo(() => ({
    page, size: PAGE_SIZE, search: search || undefined, status: statusFilter || undefined,
  }), [page, search, statusFilter]);

  const { data, isLoading } = useQuizList(filters);
  const deleteMutation = useDeleteQuiz();
  const rows = data?.content ?? [];

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return;
    await deleteMutation.mutateAsync(deleteTarget);
    setDeleteTarget(null);
  }, [deleteTarget, deleteMutation]);

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700 }}>Тесты</Typography>
          <Typography variant="body2" color="text.secondary">Создание и управление тестами учебной программы.</Typography>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => navigate(generatePath(CONTENT_ROUTES.tests + '/new'))}>
          Создать тест
        </Button>
      </Box>

      {/* Search + filters */}
      <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
        <TextField
          size="small" placeholder="Поиск по названию..." value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(0); }}
          sx={{ minWidth: 260 }}
          slotProps={{ input: { startAdornment: <SearchIcon fontSize="small" sx={{ mr: 0.5, color: 'text.disabled' }} /> } }}
        />
        <FormControl size="small" sx={{ minWidth: 130 }}>
          <InputLabel>Статус</InputLabel>
          <Select value={statusFilter} label="Статус" onChange={(e) => { setStatusFilter(e.target.value); setPage(0); }}>
            <MenuItem value="">Все</MenuItem>
            <MenuItem value="DRAFT">Черновик</MenuItem>
            <MenuItem value="PUBLISHED">Опубликован</MenuItem>
            <MenuItem value="ARCHIVED">Архив</MenuItem>
          </Select>
        </FormControl>
      </Box>

      {/* Table */}
      {isLoading ? (
        <Paper variant="outlined" sx={{ p: 4, borderRadius: 2, textAlign: 'center' }}>
          <Typography color="text.secondary">Загрузка…</Typography>
        </Paper>
      ) : rows.length === 0 ? (
        <Paper variant="outlined" sx={{ p: 6, borderRadius: 2, textAlign: 'center' }}>
          <Typography variant="h6" sx={{ fontWeight: 600, mb: 0.5 }}>Тестов пока нет</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Создайте первый тест.</Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => navigate(generatePath(CONTENT_ROUTES.tests + '/new'))}>Создать тест</Button>
        </Paper>
      ) : (
        <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 700 }}>Название</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Тип</TableCell>
                <TableCell sx={{ fontWeight: 700 }} align="center">Вопросов</TableCell>
                <TableCell sx={{ fontWeight: 700 }} align="center">Время</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Статус</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Изменён</TableCell>
                <TableCell sx={{ fontWeight: 700 }} align="right">Действия</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((quiz) => {
                const sc = STATUS_CHIP[quiz.status] ?? { color: 'default' as const, label: quiz.status };
                return (
                  <TableRow key={quiz.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(generatePath(CONTENT_ROUTES.tests + '/:id', { id: quiz.id }))}>
                    <TableCell><Typography sx={{ fontWeight: 600 }}>{quiz.title}</Typography></TableCell>
                    <TableCell><Chip label={quiz.quizType} size="small" variant="outlined" /></TableCell>
                    <TableCell align="center">{quiz.questionCount}</TableCell>
                    <TableCell align="center">—</TableCell>
                    <TableCell><Chip label={sc.label} size="small" color={sc.color} variant="outlined" sx={{ fontWeight: 600 }} /></TableCell>
                    <TableCell><Typography variant="caption" color="text.secondary">{new Date(quiz.updatedAt).toLocaleDateString()}</Typography></TableCell>
                    <TableCell align="right">
                      <IconButton size="small" onClick={(e) => { e.stopPropagation(); navigate(`/content/tests/${quiz.id}`); }}>
                        <EditIcon fontSize="small" />
                      </IconButton>
                      <IconButton size="small" onClick={(e) => e.stopPropagation()}>
                        <CopyIcon fontSize="small" />
                      </IconButton>
                      <IconButton size="small" onClick={(e) => { e.stopPropagation(); setDeleteTarget(quiz.id); }}>
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Paper>
      )}

      {/* Delete confirm */}
      <Dialog open={!!deleteTarget} onClose={() => setDeleteTarget(null)}>
        <DialogTitle>Удалить тест?</DialogTitle>
        <DialogContent><DialogContentText>Это действие нельзя отменить.</DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)}>Отмена</Button>
          <Button onClick={handleDelete} color="error" variant="contained" disabled={deleteMutation.isPending}>
            {deleteMutation.isPending ? 'Удаление…' : 'Удалить'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
