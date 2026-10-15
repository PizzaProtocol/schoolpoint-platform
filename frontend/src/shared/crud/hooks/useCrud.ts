import { useState, useCallback, useMemo, useEffect } from 'react';
import { useQuery, type useMutation } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from '../../i18n/useTranslation';
import { usePermissions } from '../../rbac';
import { authStorageService } from '../../services/auth';
import type {
  EntityConfig,
  CrudDialogMode,
  CrudDefaultFilters,
  CrudListResponse,
} from '../types';

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

export interface UseCrudResult<
  TEntity extends { id: number },
  TCreate extends Record<string, unknown>,
  TUpdate extends Record<string, unknown>,
  TFilters extends Record<string, unknown>,
> {
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;

  search: string;
  setSearch: (value: string) => void;
  activeFilter: string;
  setActiveFilter: (value: string) => void;
  debouncedSearch: string;
  filters: TFilters;
  pageParam: number;

  listData: CrudListResponse<TEntity> | undefined;
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;

  rows: TEntity[];
  totalPages: number;
  isFirstLoad: boolean;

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
}

interface UseCrudMutations {
  create: ReturnType<typeof useMutation>;
  update: ReturnType<typeof useMutation>;
  delete: ReturnType<typeof useMutation>;
}

export function useCrud<
  TEntity extends { id: number },
  TCreate extends Record<string, unknown>,
  TUpdate extends Record<string, unknown>,
  TFilters extends Record<string, unknown> = CrudDefaultFilters,
>(
  config: EntityConfig<TEntity, TFilters>,
  listFn: (filters: TFilters) => Promise<CrudListResponse<TEntity>>,
  mutations: UseCrudMutations,
): UseCrudResult<TEntity, TCreate, TUpdate, TFilters> {
  const { t } = useTranslation();
  const { hasPermission } = usePermissions();
  const [searchParams, setSearchParams] = useSearchParams();

  const canView = config.permissions?.view ? hasPermission(config.permissions.view) : true;
  const canCreate = config.permissions?.create ? hasPermission(config.permissions.create) : true;
  const canUpdate = config.permissions?.update ? hasPermission(config.permissions.update) : true;
  const canDelete = config.permissions?.delete ? hasPermission(config.permissions.delete) : true;

  const searchParam = searchParams.get('search') ?? '';
  const activeParam = searchParams.get('active') ?? '';
  const pageParam = Number(searchParams.get('page')) || 1;

  const [search, setSearch] = useState(searchParam);
  const [activeFilter, setActiveFilter] = useState(activeParam);
  const debouncedSearch = useDebounce(search, 500);

  const messages = config.messages(t);

  const filters = useMemo(() => {
    if (config.buildFilters) {
      return config.buildFilters(
        debouncedSearch || undefined,
        activeFilter === '' ? null : activeFilter === 'true',
        pageParam,
        config.pageSize ?? 10,
      );
    }
    return {
      search: debouncedSearch || undefined,
      active: activeFilter === '' ? null : activeFilter === 'true',
      page: pageParam,
      size: config.pageSize ?? 10,
    } as unknown as TFilters;
  }, [debouncedSearch, activeFilter, pageParam, config]);

  useEffect(() => {
    const params: Record<string, string> = {};
    if (debouncedSearch) params.search = debouncedSearch;
    if (activeFilter) params.active = activeFilter;
    if (pageParam > 1) params.page = String(pageParam);
    const currentSearch = window.location.search;
    const newSearch = new URLSearchParams(params).toString();
    if (currentSearch !== (newSearch ? `?${newSearch}` : '')) {
      setSearchParams(params, { replace: true });
    }
  }, [debouncedSearch, activeFilter, pageParam, setSearchParams]);

  const listQuery = useQuery({
    queryKey: [...config.queryKey, 'list', filters],
    queryFn: () => listFn(filters),
    enabled: !!authStorageService.getAccessToken(),
  });

  const { data: listData, isLoading, isError, refetch } = listQuery;

  const rows: TEntity[] = (listData?.content ?? []) as TEntity[];
  const totalPages = listData?.totalPages ?? 0;
  const isFirstLoad = isLoading && rows.length === 0;

  const handlePageChange = useCallback((page: number) => {
    const params = new URLSearchParams(searchParams);
    params.set('page', String(page));
    setSearchParams(params, { replace: true });
  }, [searchParams, setSearchParams]);

  const isPending = mutations.create.isPending || mutations.update.isPending || mutations.delete.isPending;

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<CrudDialogMode>('create');
  const [selectedItem, setSelectedItem] = useState<TEntity | null>(null);

  const handleOpenCreate = useCallback(() => {
    setSelectedItem(null);
    setDialogMode('create');
    setDialogOpen(true);
  }, []);
  const handleOpenView = useCallback((item: TEntity) => {
    setSelectedItem(item);
    setDialogMode('view');
    setDialogOpen(true);
  }, []);
  const handleOpenEdit = useCallback((item: TEntity) => {
    setSelectedItem(item);
    setDialogMode('edit');
    setDialogOpen(true);
  }, []);
  const handleDialogClose = useCallback(() => {
    if (!isPending) setDialogOpen(false);
  }, [isPending]);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleOpenDelete = useCallback((item: TEntity) => {
    setSelectedItem(item);
    setDeleteError(null);
    setDeleteDialogOpen(true);
  }, []);
  const handleDeleteDialogClose = useCallback(() => {
    if (!isPending) setDeleteDialogOpen(false);
  }, [isPending]);

  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({
    open: false, message: '', severity: 'success',
  });
  const handleSnackbarClose = useCallback(() => {
    setSnackbar((s) => ({ ...s, open: false }));
  }, []);

  const showSnackbar = useCallback((message: string, severity: 'success' | 'error') => {
    setSnackbar({ open: true, message, severity });
  }, []);

  const handleDialogSubmit = useCallback((data: TCreate | TUpdate) => {
    if (dialogMode === 'create') {
      mutations.create.mutate(data as TCreate, {
        onSuccess: () => {
          setDialogOpen(false);
          showSnackbar(messages.createSuccess, 'success');
        },
        onError: () => {
          showSnackbar(messages.errorGeneric, 'error');
        },
      });
    } else if (dialogMode === 'edit' && selectedItem) {
      mutations.update.mutate(
        { id: selectedItem.id, data: data as TUpdate },
        {
          onSuccess: () => {
            setDialogOpen(false);
            showSnackbar(messages.updateSuccess, 'success');
          },
          onError: () => {
            showSnackbar(messages.errorGeneric, 'error');
          },
        },
      );
    }
  }, [dialogMode, selectedItem, mutations, showSnackbar, messages]);

  const handleDeleteConfirm = useCallback(() => {
    if (!selectedItem) return;
    mutations.delete.mutate(selectedItem.id, {
      onSuccess: () => {
        setDeleteDialogOpen(false);
        showSnackbar(messages.deleteSuccess, 'success');
      },
      onError: (error) => {
        const axiosError = error as { response?: { status?: number; data?: { message?: string } } };
        const msg = axiosError?.response?.data?.message;
        if (msg?.includes?.('cannot be deleted')) {
          setDeleteError(messages.deleteInUse);
        } else {
          setDeleteError(messages.errorGeneric);
        }
      },
    });
  }, [selectedItem, mutations, showSnackbar, messages]);

  return {
    canView,
    canCreate,
    canUpdate,
    canDelete,

    search,
    setSearch,
    activeFilter,
    setActiveFilter,
    debouncedSearch,
    filters,
    pageParam,

    listData,
    isLoading,
    isError,
    refetch,

    rows,
    totalPages,
    isFirstLoad,

    handlePageChange,

    dialogOpen,
    dialogMode,
    selectedItem,
    isPending,

    handleOpenCreate,
    handleOpenView,
    handleOpenEdit,
    handleDialogClose,
    handleDialogSubmit,

    deleteDialogOpen,
    deleteError,
    handleOpenDelete,
    handleDeleteDialogClose,
    handleDeleteConfirm,

    snackbar,
    handleSnackbarClose,
  };
}
