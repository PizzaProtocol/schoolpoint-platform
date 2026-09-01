import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Typography, Button, TextField, MenuItem, Skeleton, Card,
  Alert, Table, TableBody, TableCell, TableContainer, TableHead,
  TableRow, Chip, IconButton, TablePagination, Snackbar,
} from '@mui/material';
import {
  Add as AddIcon, Search as SearchIcon, Delete as DeleteIcon,
  Link as LinkIcon, FilterListOff as FilterClearIcon,
} from '@mui/icons-material';
import { useExercises, useDeleteExercise } from '../hooks/useExercises';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import { AttachExerciseToLessonDialog } from '../components/AttachExerciseToLessonDialog';
import { PermissionCode, usePermissions } from '@/shared/rbac';
import { contentExerciseCreateRoute, contentExerciseEditRoute } from '../../../../app/router/routes';
import type { Exercise, ExerciseType, ExerciseStatus } from '../types/Exercise';
import {
  EXERCISE_TYPE_LABELS,
  EXERCISE_STATUS_LABELS,
} from '../types/Exercise';

/** Человекочитаемые подписи статуса. */
const STATUS_COLORS: Record<ExerciseStatus, 'success' | 'warning' | 'default'> = {
  DRAFT: 'default',
  PUBLISHED: 'success',
  ARCHIVED: 'warning',
};

interface ExerciseFilters {
  search: string;
  type: ExerciseType | '';
  status: ExerciseStatus | '';
}

const EMPTY_FILTERS: ExerciseFilters = { search: '', type: '', status: '' };

export const ExercisesPage: React.FC = () => {
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const [filters, setFilters] = useState<ExerciseFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [deleteTarget, setDeleteTarget] = useState<Exercise | null>(null);
  const [attachTarget, setAttachTarget] = useState<Exercise | null>(null);
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({
    open: false, message: '', severity: 'success',
  });

  const hasActiveFilters = filters.search !== '' || filters.type !== '' || filters.status !== '';

  const { data: response, isLoading, error } = useExercises(
    {
      search: filters.search || undefined,
      type: filters.type || undefined,
      status: filters.status || undefined,
    },
    page,
    rowsPerPage,
  );

  const deleteExercise = useDeleteExercise();
  const exercises = response?.content ?? [];
  const totalElements = response?.totalElements ?? 0;

  const handleFilterChange = (field: keyof ExerciseFilters, value: string) => {
    setFilters((prev) => ({ ...prev, [field]: value }));
    setPage(0);
  };

  const handleResetFilters = () => {
    setFilters(EMPTY_FILTERS);
    setPage(0);
  };

  const handleCreateExercise = () => {
    navigate(contentExerciseCreateRoute());
  };

  const handleExerciseClick = (exercise: Exercise) => {
    navigate(contentExerciseEditRoute(exercise.id));
  };

  if (error) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">
          Ошибка загрузки упражнений. Попробуйте обновить страницу.
        </Alert>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <Typography variant="h5" sx={{ fontWeight: 700 }}>
          Библиотека упражнений
        </Typography>
        <Box sx={{ flex: 1 }} />
        {hasPermission(PermissionCode.EXERCISE_CREATE) && (
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={handleCreateExercise}
          >
            Создать упражнение
          </Button>
        )}
      </Box>

      {/* Filters */}
      <Card variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
          <TextField
            size="small"
            placeholder="Поиск по названию или коду"
            value={filters.search}
            onChange={(e) => handleFilterChange('search', e.target.value)}
            InputProps={{
              startAdornment: <SearchIcon sx={{ color: 'text.secondary', mr: 1 }} />,
            }}
            sx={{ minWidth: 300 }}
          />
          <TextField
            size="small"
            select
            label="Тип"
            value={filters.type}
            onChange={(e) => handleFilterChange('type', e.target.value)}
            sx={{ minWidth: 150 }}
          >
            <MenuItem value="">Все</MenuItem>
            {Object.entries(EXERCISE_TYPE_LABELS).map(([value, label]) => (
              <MenuItem key={value} value={value}>{label}</MenuItem>
            ))}
          </TextField>
          <TextField
            size="small"
            select
            label="Статус"
            value={filters.status}
            onChange={(e) => handleFilterChange('status', e.target.value)}
            sx={{ minWidth: 150 }}
          >
            <MenuItem value="">Все</MenuItem>
            {Object.entries(EXERCISE_STATUS_LABELS).map(([value, label]) => (
              <MenuItem key={value} value={value}>{label}</MenuItem>
            ))}
          </TextField>
        </Box>
      </Card>

      {/* Table */}
      <Card variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
        {isLoading ? (
          <Box sx={{ p: 3 }}>
            <Skeleton variant="rounded" height={400} />
          </Box>
        ) : exercises.length === 0 ? (
          <Box sx={{ p: 4, textAlign: 'center' }}>
            {hasActiveFilters ? (
              <>
                <Typography variant="body1" color="text.secondary">
                  Упражнения не найдены
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                  Попробуйте изменить поисковый запрос или сбросить фильтры.
                </Typography>
                <Button
                  variant="outlined"
                  startIcon={<FilterClearIcon />}
                  onClick={handleResetFilters}
                  sx={{ mt: 2 }}
                >
                  Сбросить фильтры
                </Button>
              </>
            ) : (
              <>
                <Typography variant="body1" color="text.secondary">
                  Упражнений пока нет
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                  Создайте первое упражнение, чтобы использовать его в уроках.
                </Typography>
              </>
            )}
          </Box>
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Код</TableCell>
                  <TableCell>Название</TableCell>
                  <TableCell>Тип</TableCell>
                  <TableCell>Статус</TableCell>
                  <TableCell>Использований</TableCell>
                  <TableCell>Вопросов</TableCell>
                  <TableCell align="right">Действия</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {exercises.map((exercise) => (
                  <TableRow
                    key={exercise.id}
                    hover
                    sx={{ cursor: 'pointer' }}
                    onClick={() => handleExerciseClick(exercise)}
                  >
                    <TableCell>
                      <Typography variant="body2" color="text.secondary">
                        {exercise.code}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        {exercise.title}
                      </Typography>
                      {exercise.description && (
                        <Typography variant="caption" color="text.secondary" noWrap>
                          {exercise.description}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={EXERCISE_TYPE_LABELS[exercise.exerciseType]}
                        size="small"
                        variant="outlined"
                      />
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={EXERCISE_STATUS_LABELS[exercise.status]}
                        size="small"
                        color={STATUS_COLORS[exercise.status]}
                      />
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">
                        {exercise.usageCount}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">
                        {exercise.questionsCount}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      {hasPermission(PermissionCode.LESSON_EDIT) && (
                        <IconButton
                          size="small"
                          color="primary"
                          title="Использовать в уроке"
                          onClick={(e) => {
                            e.stopPropagation();
                            setAttachTarget(exercise);
                          }}
                        >
                          <LinkIcon fontSize="small" />
                        </IconButton>
                      )}
                      {hasPermission(PermissionCode.EXERCISE_DELETE) && (
                        <IconButton
                          size="small"
                          color="error"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTarget(exercise);
                          }}
                        >
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}

        {totalElements > 0 && (
          <TablePagination
            component="div"
            count={totalElements}
            page={page}
            onPageChange={(_, newPage) => setPage(newPage)}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={(e) => {
              setRowsPerPage(parseInt(e.target.value, 10));
              setPage(0);
            }}
            labelRowsPerPage="Строк на странице:"
          />
        )}
      </Card>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Удаление упражнения"
        message={
          deleteTarget && deleteTarget.usageCount > 0
            ? `Невозможно удалить упражнение, так как оно используется в уроках (активностей: ${deleteTarget.usageCount}). Сначала удалите активность из урока.`
            : `Вы уверены, что хотите удалить упражнение "${deleteTarget?.title}"?`
        }
        confirmLabel="Удалить"
        confirmColor="error"
        isPending={deleteExercise.isPending}
        onConfirm={() => {
          if (deleteTarget && deleteTarget.usageCount === 0) {
            deleteExercise.mutate(deleteTarget.id, {
              onSuccess: () => setDeleteTarget(null),
              onError: (error: Error & { response?: { data?: { message?: string } } }) => {
                const msg = error.response?.data?.message || 'Ошибка при удалении упражнения';
                setDeleteTarget(null);
                setSnackbar({ open: true, message: msg, severity: 'error' });
              },
            });
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />

      <AttachExerciseToLessonDialog
        open={!!attachTarget}
        exercise={attachTarget}
        onClose={() => setAttachTarget(null)}
      />

      <Snackbar
        open={snackbar.open}
        autoHideDuration={5000}
        onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          severity={snackbar.severity}
          variant="filled"
          onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
          sx={{ borderRadius: 2 }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default ExercisesPage;
