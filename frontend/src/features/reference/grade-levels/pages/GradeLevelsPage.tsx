import React from 'react';
import {
  Alert,
  Box,
  Button,
  Snackbar,
} from '@mui/material';
import { PageHeader } from '../../../../shared/design-system';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { GradeLevelsToolbar } from '../components/GradeLevelsToolbar';
import { GradeLevelTable } from '../components/GradeLevelTable';
import { GradeLevelDialog } from '../components/GradeLevelDialog';
import { GradeLevelViewDialog } from '../components/GradeLevelViewDialog';
import { DeleteGradeLevelDialog } from '../components/DeleteGradeLevelDialog';
import { useGradeLevelsList } from '../hooks/useGradeLevels';
import { useGradeLevelFilters } from '../hooks/useGradeLevelFilters';
import { useGradeLevelDialogs } from '../hooks/useGradeLevelDialogs';

const GradeLevelsPage: React.FC = () => {
  const { t } = useTranslation();

  const {
    search, setSearch,
    educationSystemId, setEducationSystemId,
    isActive, setIsActive,
    page, setPage,
    resetFilters,
    filters,
  } = useGradeLevelFilters();

  const { data: listData, isLoading, isError, refetch } = useGradeLevelsList(filters);

  const {
    dialogOpen,
    dialogMode,
    selectedItem,
    viewDialogOpen,
    viewGradeLevelId,
    deleteDialogOpen,
    deleteItem,
    deleteError,
    snackbar,
    isPending,
    openCreateDialog,
    openViewDialog,
    openEditDialog,
    openDeleteDialog,
    closeDialog,
    closeViewDialog,
    closeDeleteDialog,
    toggleActive,
    submitDialog,
    confirmDelete,
    hideSnackbar,
  } = useGradeLevelDialogs();

  const rows = listData?.content ?? [];
  const totalPages = listData?.totalPages ?? 0;
  const isFirstLoad = isLoading && rows.length === 0;

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <PageHeader title={t('gradeLevels.meta.title')} subtitle={t('gradeLevels.meta.description')} />

      <GradeLevelsToolbar
        search={search}
        onSearchChange={setSearch}
        educationSystemId={educationSystemId}
        onEducationSystemChange={setEducationSystemId}
        isActive={isActive}
        onIsActiveChange={setIsActive}
        onResetFilters={resetFilters}
        onAdd={openCreateDialog}
      />

      {isError && (
        <Alert severity="error" sx={{ borderRadius: 1.5 }} action={<Button color="inherit" size="small" onClick={() => refetch()}>{t('common.retry')}</Button>}>
          {t('gradeLevels.messages.errorLoad')}
        </Alert>
      )}

      {isFirstLoad ? (
        <GradeLevelTable
          items={undefined}
          isLoading
          totalPages={0}
          currentPage={1}
          onPageChange={() => {}}
          onView={() => {}}
          onEdit={() => {}}
          onDelete={() => {}}
          onToggleActive={() => {}}
        />
      ) : (
        <GradeLevelTable
          items={rows}
          isLoading={false}
          totalPages={totalPages}
          currentPage={page}
          onPageChange={setPage}
          onView={openViewDialog}
          onEdit={openEditDialog}
          onDelete={openDeleteDialog}
          onToggleActive={toggleActive}
        />
      )}

      <GradeLevelDialog
        open={dialogOpen}
        mode={dialogMode}
        item={selectedItem}
        isPending={isPending}
        onClose={closeDialog}
        onSubmit={submitDialog}
      />

      <GradeLevelViewDialog
        open={viewDialogOpen}
        gradeLevelId={viewGradeLevelId}
        onClose={closeViewDialog}
      />

      <DeleteGradeLevelDialog
        open={deleteDialogOpen}
        itemName={deleteItem?.name ?? ''}
        isPending={isPending}
        errorMessage={deleteError}
        onClose={closeDeleteDialog}
        onConfirm={confirmDelete}
      />

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={hideSnackbar}
      >
        <Alert severity={snackbar.severity} variant="filled" sx={{ borderRadius: 2 }}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default GradeLevelsPage;
