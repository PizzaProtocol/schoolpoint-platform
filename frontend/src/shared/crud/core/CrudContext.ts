import { createContext, useContext } from 'react';
import type { CrudDialogMode } from '../types';

export interface CrudContextValue<
  TEntity extends { id: number } = { id: number },
  TCreate extends Record<string, unknown> = Record<string, unknown>,
  TUpdate extends Record<string, unknown> = Record<string, unknown>,
> {
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;

  search: string;
  setSearch: (value: string) => void;
  activeFilter: string;
  setActiveFilter: (value: string) => void;

  rows: TEntity[];
  totalPages: number;
  totalElements: number;
  isLoading: boolean;
  isError: boolean;
  isFirstLoad: boolean;
  refetch: () => void;
  currentPage: number;
  pageSize: number;
  handlePageChange: (page: number) => void;

  dialogOpen: boolean;
  dialogMode: CrudDialogMode;
  selectedItem: TEntity | null;
  isPending: boolean;

  handleOpenCreate: () => void;
  handleOpenView: (item: TEntity) => void;
  handleOpenEdit: (item: TEntity) => void;
  handleDialogClose: () => void;
  handleDialogSubmit: (data: TCreate | TUpdate) => void;

  deleteDialogOpen: boolean;
  deleteError: string | null;
  handleOpenDelete: (item: TEntity) => void;
  handleDeleteDialogClose: () => void;
  handleDeleteConfirm: () => void;

  snackbar: { open: boolean; message: string; severity: 'success' | 'error' };
  handleSnackbarClose: () => void;
  showSnackbar: (message: string, severity: 'success' | 'error') => void;

  selection: Set<number>;
  isAllSelected: boolean;
  toggleSelection: (id: number) => void;
  toggleSelectAll: () => void;
  clearSelection: () => void;
}

export const CrudContext = createContext<CrudContextValue | null>(null);

export function useCrudContext<
  TEntity extends { id: number } = { id: number },
  TCreate extends Record<string, unknown> = Record<string, unknown>,
  TUpdate extends Record<string, unknown> = Record<string, unknown>,
>(): CrudContextValue<TEntity, TCreate, TUpdate> {
  const ctx = useContext(CrudContext);
  if (!ctx) {
    throw new Error('useCrudContext must be used within a <CrudProvider>');
  }
  return ctx as unknown as CrudContextValue<TEntity, TCreate, TUpdate>;
}
