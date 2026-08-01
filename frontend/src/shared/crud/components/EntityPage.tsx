import React from 'react';
import {
  Alert, Box, Button, Paper, Snackbar, Typography,
} from '@mui/material';
import {
  Visibility as ViewIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
} from '@mui/icons-material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { PageHeader } from '../../../shared/design-system';
import { useCrudContext } from '../core/CrudContext';
import { EntityToolbar } from './EntityToolbar';
import { EntityTable } from './EntityTable';
import { EntityDialog } from './EntityDialog';
import { DeleteDialog } from './DeleteDialog';
import type { EntityConfig, CrudDefaultFilters } from '../types';

interface EntityPageProps<TEntity extends { id: number }, TFilters extends Record<string, unknown>> {
  config: EntityConfig<TEntity, TFilters>;
}

export function EntityPage<
  TEntity extends { id: number },
  TFilters extends Record<string, unknown> = CrudDefaultFilters,
>({ config }: EntityPageProps<TEntity, TFilters>) {
  const { t } = useTranslation();
  const crud = useCrudContext<TEntity, Record<string, unknown>, Record<string, unknown>>();
  const messages = config.messages(t);

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <PageHeader title={messages.title} subtitle={messages.description} />

      <EntityToolbar
        search={crud.search}
        onSearchChange={crud.setSearch}
        searchPlaceholder={messages.searchPlaceholder}
        activeFilter={crud.activeFilter}
        onActiveFilterChange={crud.setActiveFilter}
        filterActiveLabel={messages.filterActive}
        filterAllLabel={messages.filterAll}
        statusActiveLabel={messages.statusActive}
        statusInactiveLabel={messages.statusInactive}
        canCreate={crud.canCreate}
        createButtonLabel={messages.createButton}
        onOpenCreate={crud.handleOpenCreate}
      />

      {crud.isError && (
        <Alert
          severity="error"
          sx={{ borderRadius: 1.5 }}
          action={<Button color="inherit" size="small" onClick={() => crud.refetch()}>{t('common.retry')}</Button>}
        >
          {messages.errorLoad}
        </Alert>
      )}

      {crud.isFirstLoad ? (
        <EntityTable
          items={undefined}
          columns={config.columns}
          isLoading={true}
          totalPages={0}
          currentPage={1}
          onPageChange={() => {}}
          nameKey={config.domain}
          selection={crud.selection}
          isAllSelected={crud.isAllSelected}
          onToggleSelection={crud.toggleSelection}
          onToggleSelectAll={crud.toggleSelectAll}
        />
      ) : crud.rows.length === 0 && !crud.isLoading && !crud.isError ? (
        <Paper sx={{ textAlign: 'center', py: 8, px: 2, borderRadius: 2 }}>
          <Typography variant="h5" sx={{ fontWeight: 600, mb: 1 }}>{messages.emptyTitle}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{messages.emptyDescription}</Typography>
        </Paper>
      ) : (
        <EntityTable
          items={crud.rows}
          columns={config.columns}
          isLoading={false}
          totalPages={crud.totalPages}
          currentPage={crud.currentPage}
          onPageChange={crud.handlePageChange}
          nameKey={config.domain}
          selection={crud.selection}
          isAllSelected={crud.isAllSelected}
          onToggleSelection={crud.toggleSelection}
          onToggleSelectAll={crud.toggleSelectAll}
          actions={[
            ...(crud.canView
              ? [{ icon: <ViewIcon fontSize="small" />, tooltipKey: `${config.domain}.viewButton`, onClick: crud.handleOpenView }]
              : []),
            ...(crud.canUpdate
              ? [{ icon: <EditIcon fontSize="small" />, tooltipKey: `${config.domain}.editButton`, onClick: crud.handleOpenEdit }]
              : []),
            ...(crud.canDelete
              ? [{ icon: <DeleteIcon fontSize="small" />, tooltipKey: `${config.domain}.deleteButton`, onClick: crud.handleOpenDelete }]
              : []),
          ]}
        />
      )}

      <EntityDialog
        open={crud.dialogOpen}
        mode={crud.dialogMode}
        isPending={crud.isPending}
        onClose={crud.handleDialogClose}
        onSubmit={(data: Record<string, unknown>) => crud.handleDialogSubmit(data as Record<string, unknown> & Record<string, unknown>)}
        fields={config.formFields}
        values={crud.selectedItem as unknown as Record<string, unknown> | null}
        createTitle={messages.createTitle}
        editTitle={messages.editTitle}
        viewTitle={messages.viewTitle}
        saveButton={messages.saveButton}
      />

      <DeleteDialog
        open={crud.deleteDialogOpen}
        isPending={crud.isPending}
        errorMessage={crud.deleteError}
        title={messages.deleteTitle}
        confirmMessage={t(messages.deleteConfirm, { name: crud.selectedItem ? config.name(crud.selectedItem) : '' })}
        deleteButtonLabel={messages.deleteButton}
        onClose={crud.handleDeleteDialogClose}
        onConfirm={crud.handleDeleteConfirm}
      />

      <Snackbar
        open={crud.snackbar.open}
        autoHideDuration={4000}
        onClose={crud.handleSnackbarClose}
      >
        <Alert severity={crud.snackbar.severity} variant="filled" sx={{ borderRadius: 2 }}>
          {crud.snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
