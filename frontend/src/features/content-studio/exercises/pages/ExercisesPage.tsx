import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Typography, Button, TextField, MenuItem, Skeleton, Card,
  Alert, Table, TableBody, TableCell, TableContainer, TableHead,
  TableRow, Chip, IconButton, TablePagination,
} from '@mui/material';
import {
  Add as AddIcon, Search as SearchIcon,
} from '@mui/icons-material';
import { useExercises, useDeleteExercise } from '../hooks/useExercises';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import { PermissionCode, usePermissions } from '@/shared/rbac';
import type { Exercise, ExerciseType, ExerciseDifficulty, ExerciseStatus } from '../types/Exercise';
import {
  EXERCISE_TYPE_LABELS,
  EXERCISE_DIFFICULTY_LABELS,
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
  difficulty: ExerciseDifficulty | '';
  status: ExerciseStatus | '';
}

export const ExercisesPage: React.FC = () => {
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const [filters, setFilters] = useState<ExerciseFilters>({
    search: '',
    type: '',
    difficulty: '',
    status: '',
  });
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [deleteTarget, setDeleteTarget] = useState<Exercise | null>(null);

  const { data: response, isLoading, error } = useExercises(
    {
      search: filters.search || undefined,
      type: filters.type || undefined,
      difficulty: filters.difficulty || undefined,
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

  const handleCreateExercise = () => {
    navigate('/content/exercises/new');
  };

  const handleExerciseClick = (exercise: Exercise) => {
    navigate(`/content/exercises/${exercise.id}/edit`);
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
            label="Сложность"
            value={filters.difficulty}
            onChange={(e) => handleFilterChange('difficulty', e.target.value)}
            sx={{ minWidth: 150 }}
          >
            <MenuItem value="">Все</MenuItem>
            {Object.entries(EXERCISE_DIFFICULTY_LABELS).map(([value, label]) => (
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
            <Typography variant="body1" color="text.secondary">
              Упражнения не найдены
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              Создайте первое упражнение или измените фильтры поиска.
            </Typography>
          </Box>
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Код</TableCell>
                  <TableCell>Название</TableCell>
                  <TableCell>Тип</TableCell>
                  <TableCell>Сложность</TableCell>
                  <TableCell>Статус</TableCell>
                  <TableCell>Использований</TableCell>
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
                      {exercise.difficulty ? (
                        <Chip
                          label={EXERCISE_DIFFICULTY_LABELS[exercise.difficulty]}
                          size="small"
                          variant="outlined"
                        />
                      ) : (
                        <Typography variant="body2" color="text.secondary">—</Typography>
                      )}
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
                    <TableCell align="right">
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
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}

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
      </Card>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Удаление упражнения"
        message={`Вы уверены, что хотите удалить упражнение "${deleteTarget?.title}"?`}
        confirmLabel="Удалить"
        confirmColor="error"
        isPending={deleteExercise.isPending}
        onConfirm={() => {
          if (deleteTarget) {
            deleteExercise.mutate(deleteTarget.id, {
              onSuccess: () => setDeleteTarget(null),
            });
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </Box>
  );
};

export default ExercisesPage;
