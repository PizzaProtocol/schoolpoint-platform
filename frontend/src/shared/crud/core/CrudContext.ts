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
  // NOTE (variance): the four handlers below are declared with method syntax
  // on purpose. CrudContext is created once via createContext with the erased
  // type CrudContextValue<{ id: number }, ...>, while CrudProvider supplies
  // handlers specialised for its own TEntity/TCreate/TUpdate. With strict
  // property-style function types, storing '(item: TEntity) => void' into a
  // '(item: { id: number }) => void' slot is rejected (contravariance), even
  // though provider and consumer always share one instantiation per tree
  // (see the symmetric 'as unknown as' in useCrudContext below). Method
  // shorthand is bivariant, which admits this single-producer/single-tree
  // pairing without new casts and without runtime changes. Consequence: a
  // handler accepting a *narrower* item type could theoretically be assigned
  // here without a compile error; do not add unrelated handlers in this
  // style, and keep entity-typed data flow covered by CrudProvider/useCrud.
  handleOpenView(item: TEntity): void;
  handleOpenEdit(item: TEntity): void;
  handleDialogClose: () => void;
  handleDialogSubmit(data: TCreate | TUpdate): void;

  deleteDialogOpen: boolean;
  deleteError: string | null;
  handleOpenDelete(item: TEntity): void;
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
