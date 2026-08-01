import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Alert, Button, Paper, Typography, Chip, IconButton,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  TextField, InputAdornment, Stack, FormControl, InputLabel, Select, MenuItem,
} from '@mui/material';
import {
  Add as AddIcon, Search as SearchIcon,
  Visibility as ViewIcon, Edit as EditIcon, Delete as DeleteIcon,
} from '@mui/icons-material';
import { PageHeader } from '../../../shared/design-system';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { PermissionGuard, PermissionCode } from '../../../shared/rbac';
import { useEducationSystemsList } from '../../reference/education-systems/hooks/useEducationSystems';
import { useCreateProgram } from '../hooks/usePrograms';
import { ProgramForm } from '../components/ProgramForm';
import { ConfirmDialog } from '../../../shared/design-system/components/ConfirmDialog';
import { usePrograms, useUpdateProgram } from '../hooks/usePrograms';
import { useDeleteProgram } from '../hooks/usePrograms';
import type { Program, CreateProgramRequest, UpdateProgramRequest, ProgramStatus } from '../types/Program';

const STATUS_COLORS: Record<string, 'warning' | 'success' | 'default' | 'info'> = {
  DRAFT: 'warning',
  PUBLISHED: 'success',
  ARCHIVED: 'default',
};

export const ProgramsListPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [educationSystemFilter, setEducationSystemFilter] = useState<number | ''>('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingProgram, setEditingProgram] = useState<Program | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Program | null>(null);

  const filterEsId = educationSystemFilter || undefined;
  const { data: programs, isLoading, isError, refetch } = usePrograms(search || undefined, filterEsId);
  const { data: educationSystems = [] } = useEducationSystemsList();
  const createProgram = useCreateProgram();
  const updateProgram = useUpdateProgram();
  const deleteProgram = useDeleteProgram();

  const sortedPrograms = useMemo(() => {
    if (!programs) return [];
    return [...programs].sort((a, b) => {
      const systemA = a.educationSystemName ?? '';
      const systemB = b.educationSystemName ?? '';
      const cmp = systemA.localeCompare(systemB);
      if (cmp !== 0) return cmp;
      return (a.title ?? '').localeCompare(b.title ?? '');
    });
  }, [programs]);

  const handleCreate = (data: CreateProgramRequest) => {
    createProgram.mutate(data, {
      onSuccess: (created) => {
        setFormOpen(false);
        navigate(`/content/programs/${created.id}`);
      },
    });
  };

  const handleUpdate = (data: CreateProgramRequest | UpdateProgramRequest) => {
    if (!editingProgram) return;
    updateProgram.mutate({ id: editingProgram.id, data }, {
      onSuccess: () => {
        setEditingProgram(null);
      },
    });
  };

  const handleDelete = () => {
    if (!deleteTarget) return;
    deleteProgram.mutate(deleteTarget.id, {
      onSuccess: () => setDeleteTarget(null),
    });
  };

  const formatGrades = (program: Program): string => {
    if (!program.gradeCount) return '-';
    return `${program.gradeCount} ${t('education.programs.classes' as any)}`;
  };

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <PageHeader
        title={t('education.programs.title' as any)}
        subtitle={t('education.programs.description' as any)}
      />

      <Paper sx={{ p: 2, borderRadius: 2 }}>
        <Stack direction="row" spacing={1.5} alignItems="center" justifyContent="space-between" flexWrap="wrap">
          <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap">
            <TextField
              size="small"
              placeholder={t('programs.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" color="action" />
                    </InputAdornment>
                  ),
                },
              }}
              sx={{ minWidth: 280 }}
            />
            <FormControl size="small" sx={{ minWidth: 200 }}>
              <InputLabel id="edu-system-filter-label">Образовательная система</InputLabel>
              <Select
                labelId="edu-system-filter-label"
                value={educationSystemFilter}
                label="Образовательная система"
                onChange={(e) => setEducationSystemFilter(e.target.value as number | '')}
              >
                <MenuItem value="">Все системы</MenuItem>
                {educationSystems.map((es) => (
                  <MenuItem key={es.id} value={es.id}>{es.name}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </Stack>
          <PermissionGuard permission={PermissionCode.PROGRAM_CREATE}>
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => setFormOpen(true)}>
              {t('education.programs.addButton' as any)}
            </Button>
          </PermissionGuard>
        </Stack>
      </Paper>

      {isError && (
        <Alert severity="error" sx={{ borderRadius: 1.5 }} action={
          <Button color="inherit" size="small" onClick={() => refetch()}>{t('common.retry')}</Button>
        }>
          {t('programs.errorLoad')}
        </Alert>
      )}

      <TableContainer component={Paper} sx={{ borderRadius: 2 }}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 600 }}>{t('education.programs.colName' as any) || 'Название'}</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>{t('education.programs.colEducationSystem' as any) || 'Образовательная система'}</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>{t('education.programs.colClasses' as any) || 'Классы'}</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>{t('education.programs.colSubjects' as any) || 'Предметы'}</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>{t('education.programs.colStatus' as any) || 'Статус'}</TableCell>
              <TableCell sx={{ fontWeight: 600 }} align="right">{t('programs.colActions')}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  {Array.from({ length: 6 }).map((_, j) => (
                    <TableCell key={j}>
                      <Box sx={{ height: 20, bgcolor: 'action.hover', borderRadius: 1, width: j === 0 ? '60%' : '80%' }} />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : sortedPrograms.length > 0 ? (
              sortedPrograms.map((program) => (
                <TableRow
                  key={program.id}
                  hover
                  sx={{ cursor: 'pointer' }}
                  onClick={() => navigate(`/content/programs/${program.id}`)}
                >
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>{program.title}</Typography>
                    {program.code && (
                      <Typography variant="caption" color="text.secondary">{program.code}</Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2">{program.educationSystemName || '-'}</Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2">{formatGrades(program)}</Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2">{program.subjectCount ?? 0}</Typography>
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={t(`education.programs.status${program.status}` as any)}
                      color={STATUS_COLORS[program.status]}
                      size="small"
                      variant="outlined"
                    />
                  </TableCell>
                  <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                    <IconButton size="small" onClick={() => navigate(`/content/programs/${program.id}`)}>
                      <ViewIcon fontSize="small" />
                    </IconButton>
                    <PermissionGuard permission={PermissionCode.PROGRAM_EDIT}>
                      <IconButton size="small" onClick={() => setEditingProgram(program)}>
                        <EditIcon fontSize="small" />
                      </IconButton>
                    </PermissionGuard>
                    <PermissionGuard permission={PermissionCode.PROGRAM_DELETE}>
                      <IconButton size="small" color="error" onClick={() => setDeleteTarget(program)}>
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </PermissionGuard>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={6} align="center" sx={{ py: 6 }}>
                  <Typography variant="h6" sx={{ fontWeight: 600, mb: 1 }}>
                    {t('programs.emptyTitle')}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    {t('programs.emptyDesc')}
                  </Typography>
                  <PermissionGuard permission={PermissionCode.PROGRAM_CREATE}>
                    <Button variant="contained" startIcon={<AddIcon />} onClick={() => setFormOpen(true)}>
                      {t('programs.emptyAction')}
                    </Button>
                  </PermissionGuard>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {(formOpen || editingProgram) && (
        <ProgramForm
          open={formOpen || !!editingProgram}
          program={editingProgram}
          educationSystems={educationSystems}
          isPending={createProgram.isPending || updateProgram.isPending}
          onClose={() => { setFormOpen(false); setEditingProgram(null); }}
          onSubmit={editingProgram ? handleUpdate : handleCreate}
        />
      )}
      <ConfirmDialog
        open={!!deleteTarget}
        title={t('programs.deleteTitle')}
        message={t('programs.deleteConfirm', { name: deleteTarget?.title ?? '' })}
        confirmLabel={t('common.delete')}
        confirmColor="error"
        isPending={deleteProgram.isPending}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </Box>
  );
};

export default ProgramsListPage;
