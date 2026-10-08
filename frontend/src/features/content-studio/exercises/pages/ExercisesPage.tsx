import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Typography, Button, TextField, MenuItem, Skeleton, Card,
  Alert, Table, TableBody, TableCell, TableContainer, TableHead,
  TableRow, Chip, IconButton, TablePagination, Snackbar,
  Checkbox, Tooltip,
} from '@mui/material';
import {
  Add as AddIcon, Search as SearchIcon, Delete as DeleteIcon,
  Link as LinkIcon, FilterListOff as FilterClearIcon,
} from '@mui/icons-material';
import { useExercises, useDeleteExercise, useBulkDeleteExercise } from '../hooks/useExercises';
import { useExerciseMultiSelect } from '../hooks/useExerciseMultiSelect';
import { BulkActionBar } from '../components/BulkActionBar';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import { AttachExerciseToLessonDialog } from '../components/AttachExerciseToLessonDialog';
import { SubjectSelector } from '../components/SubjectSelector';
import { GradeMultiSelect } from '../components/GradeMultiSelect';
import { TopicSelect } from '../components/TopicSelect';
import { PermissionCode, usePermissions } from '@/shared/rbac';
import { useAcademicContext } from '../../../../shared/context/academic/useAcademicContext';
import { contentExerciseCreateRoute, contentExerciseEditRoute } from '../../../../app/router/routes';
import type { Exercise, ExerciseType, ExerciseStatus } from '../types/Exercise';
import {
  EXERCISE_TYPE_LABELS,
  EXERCISE_STATUS_LABELS,
} from '../types/Exercise';

const STATUS_COLORS: Record<ExerciseStatus, 'success' | 'warning' | 'default'> = {
  DRAFT: 'default',
  PUBLISHED: 'success',
  ARCHIVED: 'warning',
};

interface ExerciseFilters {
  search: string;
  type: ExerciseType | '';
  status: ExerciseStatus | '';
  subjectId: number | null;
  gradeId: number | null;
  topicId: number | null;
}

const EMPTY_FILTERS: ExerciseFilters = { search: '', type: '', status: '', subjectId: null, gradeId: null, topicId: null };

export const ExercisesPage: React.FC = () => {
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const academicCtx = useAcademicContext();
  const programId = academicCtx.programId ?? null;
  const [filters, setFilters] = useState<ExerciseFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [deleteTarget, setDeleteTarget] = useState<Exercise | null>(null);
  const [attachTarget, setAttachTarget] = useState<Exercise | null>(null);
  const [bulkDeleteTarget, setBulkDeleteTarget] = useState<boolean>(false);
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({
    open: false, message: '', severity: 'success',
  });

  const multiSelect = useExerciseMultiSelect();

  const hasActiveFilters = filters.search !== '' || filters.type !== '' || filters.status !== '' || filters.subjectId != null || filters.gradeId != null || filters.topicId != null;

  const { data: response, isLoading, error } = useExercises(
    {
      search: filters.search || undefined,
      type: filters.type || undefined,
      status: filters.status || undefined,
      subjectId: filters.subjectId ?? undefined,
      gradeId: filters.gradeId ?? undefined,
      topicId: filters.topicId ?? undefined,
    },
    page,
    rowsPerPage,
  );

  const deleteExercise = useDeleteExercise();
  const bulkDeleteExercise = useBulkDeleteExercise();
  const exercises = useMemo(() => response?.content ?? [], [response?.content]);
  const totalElements = response?.totalElements ?? 0;

  const hasDeletePermission = hasPermission(PermissionCode.EXERCISE_DELETE);

  const deletableOnPage = useMemo(
    () => (hasDeletePermission ? exercises : []),
    [exercises, hasDeletePermission],
  );

  const allPageDeletableSelected = useMemo(
    () => deletableOnPage.length > 0 && deletableOnPage.every((e) => multiSelect.isSelected(e.id)),
    [deletableOnPage, multiSelect],
  );

  const somePageDeletableSelected = useMemo(
    () => deletableOnPage.some((e) => multiSelect.isSelected(e.id)) && !allPageDeletableSelected,
    [deletableOnPage, allPageDeletableSelected, multiSelect],
  );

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

  const handleBulkDeleteConfirm = () => {
    const selectedIds = Array.from(multiSelect.selectedIds);
    if (selectedIds.length === 0) return;

    const deletableIds = selectedIds.filter((id) => {
      const exercise = exercises.find((e) => e.id === id);
      return exercise && hasDeletePermission && exercise.usageCount === 0;
    });

    if (deletableIds.length === 0) {
      setBulkDeleteTarget(false);
      setSnackbar({
        open: true,
        message: 'Нет упражнений, доступных для удаления',
        severity: 'error',
      });
      return;
    }

    bulkDeleteExercise.mutate(deletableIds, {
      onSuccess: (result) => {
        setBulkDeleteTarget(false);
        multiSelect.clear();

        if (result.failed.length === 0) {
          setSnackbar({
            open: true,
            message: `Успешно удалено ${result.succeeded.length} упражнений`,
            severity: 'success',
          });
        } else {
          const failedIds = result.failed.map((f) => f.id).join(', ');
          setSnackbar({
            open: true,
            message: `Удалено ${result.succeeded.length} из ${deletableIds.length}. Ошибки при удалении: ${failedIds}`,
            severity: 'error',
          });
        }
      },
      onError: () => {
        setBulkDeleteTarget(false);
        setSnackbar({
          open: true,
          message: 'Ошибка при массовом удалении упражнений',
          severity: 'error',
        });
      },
    });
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
        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <TextField
            size="small"
            placeholder="Поиск по названию или коду"
            value={filters.search}
            onChange={(e) => handleFilterChange('search', e.target.value)}
            InputProps={{
              startAdornment: <SearchIcon sx={{ color: 'text.secondary', mr: 1 }} />,
            }}
            sx={{ flex: '1 1 250px', minWidth: 250 }}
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
          <SubjectSelector
            value={filters.subjectId}
            onChange={(id) => {
              setFilters((prev) => ({ ...prev, subjectId: id, topicId: null }));
              setPage(0);
            }}
            size="small"
            label="Предмет"
            sx={{ minWidth: 200 }}
          />
          <GradeMultiSelect
            value={filters.gradeId != null ? [filters.gradeId] : []}
            onChange={(ids) => {
              setFilters((prev) => ({ ...prev, gradeId: ids[0] ?? null }));
              setPage(0);
            }}
            programId={programId}
            size="small"
            label="Класс"
            sx={{ minWidth: 130 }}
          />
          <TopicSelect
            value={filters.topicId}
            onChange={(id) => {
              setFilters((prev) => ({ ...prev, topicId: id }));
              setPage(0);
            }}
            subjectId={filters.subjectId}
            programId={programId}
            size="small"
            label="Тема"
            sx={{ flex: '1 1 200px', minWidth: 200 }}
          />
          {hasActiveFilters && (
            <Tooltip title="Сбросить фильтры">
              <IconButton size="small" onClick={handleResetFilters}>
                <FilterClearIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Box>
      </Card>

      {/* Table */}
      <Card variant="outlined" sx={{ borderRadius: 2, overflow: 'visible' }}>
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
          <TableContainer sx={{ overflowX: 'auto' }}>
            <Table sx={{ minWidth: 800 }}>
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox" sx={{ width: 48, minWidth: 48 }}>
                    <Checkbox
                      indeterminate={somePageDeletableSelected}
                      checked={allPageDeletableSelected}
                      onChange={() => multiSelect.toggleAll(exercises, () => hasDeletePermission)}
                    />
                  </TableCell>
                  <TableCell sx={{ minWidth: 110 }}>Код</TableCell>
                  <TableCell sx={{ minWidth: 200 }}>Название</TableCell>
                  <TableCell sx={{ minWidth: 100 }}>Тип</TableCell>
                  <TableCell sx={{ minWidth: 110 }}>Статус</TableCell>
                  <TableCell sx={{ minWidth: 90, textAlign: 'center' }}>Использований</TableCell>
                  <TableCell sx={{ minWidth: 80, textAlign: 'center' }}>Вопросов</TableCell>
                  <TableCell align="right" sx={{ minWidth: 90, flexShrink: 0 }}>Действия</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {exercises.map((exercise) => {
                  const deletable = hasDeletePermission;
                  const checked = multiSelect.isSelected(exercise.id);

                  return (
                    <TableRow
                      key={exercise.id}
                      hover
                      sx={{ cursor: 'pointer' }}
                      onClick={() => handleExerciseClick(exercise)}
                      selected={checked}
                    >
                      <TableCell padding="checkbox">
                        {deletable ? (
                          <Checkbox
                            checked={checked}
                            onChange={() => multiSelect.toggle(exercise.id)}
                            onClick={(e) => e.stopPropagation()}
                          />
                        ) : (
                          <Tooltip title="Недоступно для удаления">
                            <Checkbox disabled size="small" />
                          </Tooltip>
                        )}
                      </TableCell>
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
                      <TableCell sx={{ textAlign: 'center' }}>
                        <Typography variant="body2">
                          {exercise.usageCount}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ textAlign: 'center' }}>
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
                        {deletable && (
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
                  );
                })}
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

      {/* Bulk Actions Bar */}
      <BulkActionBar
        selectedCount={multiSelect.selectedCount}
        isPending={bulkDeleteExercise.isPending}
        onDelete={() => setBulkDeleteTarget(true)}
        onClear={multiSelect.clear}
      />

      {/* Single Delete Confirm */}
      <ConfirmDialog
        open={!!deleteTarget}
        title="Удаление упражнения"
        message={
          deleteTarget && deleteTarget.usageCount > 0
            ? `Упражнение используется в уроках (активностей: ${deleteTarget.usageCount}). Уроки продолжат работать — в них хранится снапшот. Из библиотеки упражнение будет удалено. Продолжить?`
            : `Вы уверены, что хотите удалить упражнение "${deleteTarget?.title}"?`
        }
        confirmLabel="Удалить"
        confirmColor="error"
        isPending={deleteExercise.isPending}
        onConfirm={() => {
          if (deleteTarget) {
            deleteExercise.mutate(deleteTarget.id, {
              onSuccess: () => setDeleteTarget(null),
              onError: (error: Error & { response?: { status?: number; data?: { message?: string } } }) => {
                const status = error.response?.status;
                let msg = error.response?.data?.message || 'Ошибка при удалении упражнения';
                if (status === 403) {
                  msg = 'Недостаточно прав для удаления данного (системного) упражнения';
                }
                setDeleteTarget(null);
                setSnackbar({ open: true, message: msg, severity: 'error' });
              },
            });
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Bulk Delete Confirm */}
      <ConfirmDialog
        open={bulkDeleteTarget}
        title="Массовое удаление упражнений"
        message={`Вы уверены, что хотите удалить ${multiSelect.selectedCount} упражнений? Это действие необратимо.`}
        confirmLabel="Удалить"
        confirmColor="error"
        isPending={bulkDeleteExercise.isPending}
        onConfirm={handleBulkDeleteConfirm}
        onCancel={() => setBulkDeleteTarget(false)}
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
