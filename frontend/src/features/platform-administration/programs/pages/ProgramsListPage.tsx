import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Alert, Button, Paper, Typography, Chip, IconButton, Menu,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, MenuItem,
  TextField, InputAdornment, Stack, FormControl, InputLabel, Select, Divider,
  ListItemIcon, ListItemText, Tabs, Tab,
} from '@mui/material';
import {
  Add as AddIcon, Search as SearchIcon, MoreVert as MoreVertIcon,
  Visibility as ViewIcon, Edit as EditIcon, ContentCopy as CopyIcon,
  Archive as ArchiveIcon, Delete as DeleteIcon, Restore as RestoreIcon,
} from '@mui/icons-material';
import { PageHeader } from '../../../../shared/design-system';
import { useTranslation, type TranslationKeys } from '../../../../shared/i18n/useTranslation';
import { useLanguage } from '../../../../app/providers/LanguageProvider';
import { useNotifier } from '../../../../app/providers/NotifierProvider';
import { PermissionGuard, PermissionCode } from '../../../../shared/rbac';
import { usePermissions } from '../../../../shared/rbac/hooks/usePermissions';
import { ADMIN_ROUTES } from '../../../../app/router/routes';
import { useEducationSystemsList } from '../../../reference/education-systems/hooks/useEducationSystems';
import {
  usePrograms, useCreateProgram, useUpdateProgram, useDeleteProgram,
  useArchiveProgram, useRestoreProgram,
} from '../hooks/usePrograms';
import { ProgramForm } from '../components/ProgramForm';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import type { Program, CreateProgramRequest, UpdateProgramRequest } from '../types/Program';

type TabValue = 'PUBLISHED' | 'DRAFT' | 'ARCHIVED' | 'ALL';

const TABS: { id: TabValue; labelKey: TranslationKeys }[] = [
  { id: 'PUBLISHED', labelKey: 'education.programs.tabPublished' },
  { id: 'DRAFT', labelKey: 'education.programs.tabDrafts' },
  { id: 'ARCHIVED', labelKey: 'education.programs.tabArchive' },
  { id: 'ALL', labelKey: 'education.programs.tabAll' },
];

const DEFAULT_TAB: TabValue = 'PUBLISHED';

const STATUS_COLORS: Record<string, 'warning' | 'success' | 'default'> = {
  DRAFT: 'warning',
  PUBLISHED: 'success',
  ARCHIVED: 'default',
};

const LANGUAGE_TO_LOCALE: Record<string, string> = {
  EN: 'en',
  RU: 'ru',
  HE: 'en',
  DE: 'en',
  FR: 'en',
  ES: 'en',
};

const ProgramStructureCell: React.FC<{ program: Program }> = ({ program }) => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { language } = useLanguage();

  const goToStructure = () => navigate(`${ADMIN_ROUTES.programs}/${program.id}/structure`);

  const countLabel = (count: number, kind: 'classes' | 'subjects'): string => {
    const locale = LANGUAGE_TO_LOCALE[language] ?? 'en';
    const form = new Intl.PluralRules(locale, { type: 'cardinal' }).select(count);
    const tLoose = t as unknown as (key: string, params?: Record<string, string | number>) => string;
    return tLoose(`education.programs.${kind}Count_${form}`, { count });
  };

  if (program.gradeCount === 0 && program.subjectCount === 0) {
    return (
      <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={goToStructure}>
        {t('education.programs.addGradesButton')}
      </Button>
    );
  }

  return (
    <Stack spacing={0.5} onClick={goToStructure} sx={{ cursor: 'pointer' }}>
      {program.gradeCount > 0 && (
        <Typography variant="body2" color="text.secondary">
          {countLabel(program.gradeCount, 'classes')}
        </Typography>
      )}
      {program.subjectCount > 0 && (
        <Typography variant="body2" color="text.secondary">
          {countLabel(program.subjectCount, 'subjects')}
        </Typography>
      )}
      <Typography variant="caption" color="text.secondary">
        Уроки: {program.lessonsActualTotal} / {program.lessonsPlannedTotal}
      </Typography>
    </Stack>
  );
};

interface ProgramActionsMenuProps {
  program: Program;
  onView: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onArchive: () => void;
  onRestore: () => void;
  onDelete: () => void;
}

const ProgramActionsMenu: React.FC<ProgramActionsMenuProps> = ({
  program, onView, onEdit, onDuplicate, onArchive, onRestore, onDelete,
}) => {
  const { t } = useTranslation();
  const { hasPermission } = usePermissions();
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);

  const isArchived = program.status === 'ARCHIVED';
  const open = Boolean(anchorEl);
  const close = () => setAnchorEl(null);
  const run = (fn: () => void) => () => { close(); fn(); };

  const canEdit = !isArchived && hasPermission(PermissionCode.PROGRAM_EDIT);
  const canDuplicate = hasPermission(PermissionCode.PROGRAM_CREATE);
  const canArchive = !isArchived && hasPermission(PermissionCode.PROGRAM_DEACTIVATE);
  const canRestore = isArchived && hasPermission(PermissionCode.PROGRAM_RESTORE);
  const canDelete = program.status !== 'PUBLISHED' && hasPermission(PermissionCode.PROGRAM_DELETE);

  if (!canEdit && !canDuplicate && !canArchive && !canRestore && !canDelete) {
    return (
      <IconButton size="small" onClick={(e) => { e.stopPropagation(); onView(); }}>
        <ViewIcon fontSize="small" />
      </IconButton>
    );
  }

  return (
    <>
      <IconButton
        size="small"
        aria-label="program actions"
        onClick={(e) => { e.stopPropagation(); setAnchorEl(e.currentTarget); }}
      >
        <MoreVertIcon fontSize="small" />
      </IconButton>
      <Menu
        anchorEl={anchorEl}
        open={open}
        onClose={close}
        onClick={(e) => e.stopPropagation()}
        slotProps={{
          paper: { sx: { borderRadius: 2, minWidth: 200, py: 0.5 } },
        }}
      >
        <MenuItem onClick={run(onView)}>
          <ListItemIcon><ViewIcon fontSize="small" /></ListItemIcon>
          <ListItemText>{t('education.programs.actionView')}</ListItemText>
        </MenuItem>
        {canEdit && (
          <MenuItem onClick={run(onEdit)}>
            <ListItemIcon><EditIcon fontSize="small" /></ListItemIcon>
            <ListItemText>{t('education.programs.editButton')}</ListItemText>
          </MenuItem>
        )}
        {canDuplicate && (
          <MenuItem onClick={run(onDuplicate)}>
            <ListItemIcon><CopyIcon fontSize="small" /></ListItemIcon>
            <ListItemText>{t('education.programs.actionDuplicate')}</ListItemText>
          </MenuItem>
        )}
        {canArchive && (
          <MenuItem onClick={run(onArchive)}>
            <ListItemIcon><ArchiveIcon fontSize="small" /></ListItemIcon>
            <ListItemText>{t('education.programs.archiveButton')}</ListItemText>
          </MenuItem>
        )}
        {canRestore && (
          <MenuItem onClick={run(onRestore)}>
            <ListItemIcon><RestoreIcon fontSize="small" /></ListItemIcon>
            <ListItemText>{t('education.programs.restoreButton')}</ListItemText>
          </MenuItem>
        )}
        {canDelete && [
          <Divider key="delete-divider" sx={{ my: 0.5 }} />,
          <MenuItem key="delete" onClick={run(onDelete)} sx={{ color: 'error.main' }}>
            <ListItemIcon><DeleteIcon fontSize="small" color="error" /></ListItemIcon>
            <ListItemText>{t(isArchived ? 'education.programs.deleteForever' : 'common.delete')}</ListItemText>
          </MenuItem>,
        ]}
      </Menu>
    </>
  );
};

export const ProgramsListPage: React.FC = () => {
  const { t } = useTranslation();
  const { notifySuccess } = useNotifier();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<TabValue>(DEFAULT_TAB);
  const [search, setSearch] = useState('');
  const [educationSystemFilter, setEducationSystemFilter] = useState<number | ''>('');

  const [createOpen, setCreateOpen] = useState(false);
  const [editingProgram, setEditingProgram] = useState<Program | null>(null);
  const [duplicateTarget, setDuplicateTarget] = useState<Program | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Program | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<Program | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Program | null>(null);

  const filterEsId = educationSystemFilter || undefined;

  const { data: programs, isLoading, isError, refetch } = usePrograms();
  const { data: educationSystems = [] } = useEducationSystemsList();
  const createProgram = useCreateProgram();
  const updateProgram = useUpdateProgram();
  const deleteProgram = useDeleteProgram();
  const archiveProgram = useArchiveProgram();
  const restoreProgram = useRestoreProgram();

  const counts = useMemo(() => {
    const base: Record<TabValue, number> = { PUBLISHED: 0, DRAFT: 0, ARCHIVED: 0, ALL: 0 };
    if (!programs) return base;
    for (const p of programs) {
      base[p.status] += 1;
      base.ALL += 1;
    }
    return base;
  }, [programs]);

  const visiblePrograms = useMemo(() => {
    if (!programs) return [];
    const query = search.trim().toLowerCase();
    return programs
      .filter((p) => {
        if (activeTab !== 'ALL' && p.status !== activeTab) return false;
        if (filterEsId && p.educationSystemId !== filterEsId) return false;
        if (query) {
          const inTitle = (p.title ?? '').toLowerCase().includes(query);
          const inCode = (p.code ?? '').toLowerCase().includes(query);
          if (!inTitle && !inCode) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const cmp = (a.educationSystemName ?? '').localeCompare(b.educationSystemName ?? '');
        if (cmp !== 0) return cmp;
        return (a.title ?? '').localeCompare(b.title ?? '');
      });
  }, [programs, activeTab, filterEsId, search]);

  const hasFilters = Boolean(search.trim() || educationSystemFilter);

  const handleCreate = (data: CreateProgramRequest | UpdateProgramRequest) => {
    createProgram.mutate(data as CreateProgramRequest, {
      onSuccess: (created) => {
        setCreateOpen(false);
        setDuplicateTarget(null);
        notifySuccess(t('education.programs.createStructureHint'));
        navigate(`${ADMIN_ROUTES.programs}/${created.id}/structure`);
      },
    });
  };

  const handleUpdate = (data: CreateProgramRequest | UpdateProgramRequest) => {
    if (!editingProgram) return;
    updateProgram.mutate({ id: editingProgram.id, data }, {
      onSuccess: () => {
        setEditingProgram(null);
        notifySuccess(t('programs.updateSuccess'));
      },
    });
  };

  const handleArchive = () => {
    if (!archiveTarget) return;
    archiveProgram.mutate(archiveTarget.id, {
      onSuccess: () => {
        setArchiveTarget(null);
        notifySuccess(t('programs.toastArchived'));
      },
    });
  };

  const handleRestore = () => {
    if (!restoreTarget) return;
    restoreProgram.mutate(restoreTarget.id, {
      onSuccess: () => {
        setRestoreTarget(null);
        notifySuccess(t('programs.toastRestored'));
      },
    });
  };

  const handleDelete = () => {
    if (!deleteTarget) return;
    deleteProgram.mutate(deleteTarget.id, {
      onSuccess: () => {
        setDeleteTarget(null);
        notifySuccess(t('programs.deleteSuccess'));
      },
    });
  };

  const showStatusColumn = activeTab === 'ALL';
  const columnCount = showStatusColumn ? 5 : 4;

  const emptyTitle = counts.ALL === 0
    ? t('programs.emptyTitle')
    : t('education.programs.noProgramsInTab');
  const emptyDesc = counts.ALL === 0
    ? t('programs.emptyDesc')
    : t('education.programs.noProgramsInTabDesc');

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <PageHeader
        title={t('education.programs.title')}
        subtitle={t('education.programs.description')}
      />

      <Paper sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <Stack
          direction="row"
          spacing={1.5}
          alignItems="center"
          justifyContent="space-between"
          flexWrap="wrap"
          useFlexGap
          sx={{ p: 2 }}
        >
          <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
            <TextField
              size="small"
              placeholder={t('programs.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              sx={{ minWidth: { xs: '100%', sm: 280 } }}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" color="action" />
                    </InputAdornment>
                  ),
                },
              }}
            />
            <FormControl size="small" sx={{ minWidth: { xs: '100%', sm: 200 } }}>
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
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreateOpen(true)}>
              {t('education.programs.addButton')}
            </Button>
          </PermissionGuard>
        </Stack>
        <Divider />
        <Tabs
          value={activeTab}
          onChange={(_, value: TabValue) => setActiveTab(value)}
          variant="scrollable"
          scrollButtons="auto"
          textColor="inherit"
          sx={{
            minHeight: 44,
            px: 2,
            '& .MuiTabs-indicator': {
              backgroundColor: 'primary.main',
              height: 2,
            },
            '& .MuiTab-root': {
              minHeight: 44,
              textTransform: 'none',
              fontWeight: 500,
              fontSize: '0.875rem',
              color: 'text.secondary',
              px: 1.5,
              '&.Mui-selected': {
                color: 'text.primary',
                fontWeight: 600,
              },
            },
          }}
        >
          {TABS.map((tab) => (
            <Tab key={tab.id} value={tab.id} label={`${t(tab.labelKey)} (${counts[tab.id]})`} />
          ))}
        </Tabs>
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
              <TableCell sx={{ fontWeight: 600 }}>{t('education.programs.colName') || 'Название'}</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>{t('education.programs.colEducationSystem') || 'Образовательная система'}</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>{t('education.programs.colStructure') || 'Состав программы'}</TableCell>
              {showStatusColumn && (
                <TableCell sx={{ fontWeight: 600 }}>{t('education.programs.colStatus') || 'Статус'}</TableCell>
              )}
              <TableCell sx={{ fontWeight: 600 }} align="right">{t('programs.colActions')}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  {Array.from({ length: columnCount }).map((_, j) => (
                    <TableCell key={j}>
                      <Box sx={{ height: 20, bgcolor: 'action.hover', borderRadius: 1, width: j === 0 ? '60%' : '80%' }} />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : visiblePrograms.length > 0 ? (
              visiblePrograms.map((program) => (
                <TableRow
                  key={program.id}
                  hover
                  sx={{ cursor: 'pointer' }}
                  onClick={() => navigate(`${ADMIN_ROUTES.programs}/${program.id}`)}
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
                  <TableCell sx={{ width: 180 }} onClick={(e) => e.stopPropagation()}>
                    <ProgramStructureCell program={program} />
                  </TableCell>
                  {showStatusColumn && (
                    <TableCell>
                      <Chip
                        label={t(`education.programs.status${program.status}`)}
                        color={STATUS_COLORS[program.status]}
                        size="small"
                        variant="outlined"
                      />
                    </TableCell>
                  )}
                  <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                    <ProgramActionsMenu
                      program={program}
                      onView={() => navigate(`${ADMIN_ROUTES.programs}/${program.id}`)}
                      onEdit={() => setEditingProgram(program)}
                      onDuplicate={() => setDuplicateTarget(program)}
                      onArchive={() => setArchiveTarget(program)}
                      onRestore={() => setRestoreTarget(program)}
                      onDelete={() => setDeleteTarget(program)}
                    />
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columnCount} align="center" sx={{ py: 6 }}>
                  <Typography variant="h6" sx={{ fontWeight: 600, mb: 1 }}>
                    {emptyTitle}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    {emptyDesc}
                  </Typography>
                  {counts.ALL === 0 ? (
                    <PermissionGuard permission={PermissionCode.PROGRAM_CREATE}>
                      <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreateOpen(true)}>
                        {t('programs.emptyAction')}
                      </Button>
                    </PermissionGuard>
                  ) : hasFilters ? (
                    <Button variant="outlined" onClick={() => { setSearch(''); setEducationSystemFilter(''); }}>
                      {t('common.resetFilters')}
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {(createOpen || editingProgram || duplicateTarget) && (
        <ProgramForm
          key={editingProgram?.id ?? duplicateTarget?.id ?? 'create'}
          open={createOpen || !!editingProgram || !!duplicateTarget}
          program={editingProgram}
          initialValues={
            duplicateTarget
              ? {
                  educationSystemId: duplicateTarget.educationSystemId,
                  title: `${duplicateTarget.title} (${t('education.programs.duplicateSuffix')})`,
                  code: duplicateTarget.code,
                  description: duplicateTarget.description ?? undefined,
                  goals: duplicateTarget.goals ?? undefined,
                }
              : undefined
          }
          dialogTitle={duplicateTarget ? t('education.programs.actionDuplicate') : undefined}
          educationSystems={educationSystems}
          isPending={createProgram.isPending || updateProgram.isPending}
          onClose={() => { setCreateOpen(false); setEditingProgram(null); setDuplicateTarget(null); }}
          onSubmit={editingProgram ? handleUpdate : handleCreate}
        />
      )}
      <ConfirmDialog
        open={!!archiveTarget}
        title={t('education.programs.archiveConfirmTitle')}
        message={t('education.programs.archiveConfirmMessage')}
        confirmLabel={t('education.programs.archiveButton')}
        isPending={archiveProgram.isPending}
        onConfirm={handleArchive}
        onCancel={() => setArchiveTarget(null)}
      />
      <ConfirmDialog
        open={!!restoreTarget}
        title={t('education.programs.restoreConfirmTitle')}
        message={t('education.programs.restoreConfirmMessage')}
        confirmLabel={t('education.programs.restoreButton')}
        isPending={restoreProgram.isPending}
        onConfirm={handleRestore}
        onCancel={() => setRestoreTarget(null)}
      />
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