import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from '../../i18n/useTranslation';
import { usePermissions } from '../../rbac';
import { authStorageService } from '../../services/auth';
import { CrudContext } from './CrudContext';
import { pluginRegistry } from './PluginRegistry';
import type {
  EntityConfig,
  CrudDialogMode,
  CrudDefaultFilters,
  CrudListResponse,
  CrudActionContext,
  CrudAction,
} from '../types';

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

interface CrudApiService<TEntity, TCreate, TUpdate, TFilters> {
  list: (filters: TFilters) => Promise<CrudListResponse<TEntity>>;
  create: (data: TCreate) => Promise<TEntity>;
  update: (id: number, data: TUpdate) => Promise<TEntity>;
  delete: (id: number) => Promise<void>;
}

interface CrudProviderProps<
  TEntity extends { id: number },
  TCreate extends Record<string, unknown>,
  TUpdate extends Record<string, unknown>,
  TFilters extends Record<string, unknown>,
> {
  config: EntityConfig<TEntity, TFilters>;
  service: CrudApiService<TEntity, TCreate, TUpdate, TFilters>;
  children: React.ReactNode;
}

export function CrudProvider<
  TEntity extends { id: number },
  TCreate extends Record<string, unknown>,
  TUpdate extends Record<string, unknown>,
  TFilters extends Record<string, unknown> = CrudDefaultFilters,
>({ config: rawConfig, service, children }: CrudProviderProps<TEntity, TCreate, TUpdate, TFilters>) {
  const { t } = useTranslation();
  const { hasPermission } = usePermissions();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const config = useMemo(
    () => pluginRegistry.applyConfig(rawConfig) as EntityConfig<TEntity, TFilters>,
    [rawConfig],
  );

  const canView = config.permissions?.view ? hasPermission(config.permissions.view) : true;
  const canCreate = config.permissions?.create ? hasPermission(config.permissions.create) : true;
  const canUpdate = config.permissions?.update ? hasPermission(config.permissions.update) : true;
  const canDelete = config.permissions?.delete ? hasPermission(config.permissions.delete) : true;

  const searchParam = searchParams.get('search') ?? '';
  const activeParam = searchParams.get('active') ?? '';
  const pageParam = Number(searchParams.get('page')) || 1;
  const pageSize = config.pageSize ?? 10;

  const [search, setSearchState] = useState(searchParam);
  const [activeFilter, setActiveFilter] = useState(activeParam);
  const debouncedSearch = useDebounce(search, 500);

  const setSearch = useCallback((value: string) => setSearchState(value), []);

  const messages = useMemo(() => config.messages(t), [config, t]);

  const filters = useMemo(() => {
    if (config.buildFilters) {
      return config.buildFilters(
        debouncedSearch || undefined,
        activeFilter === '' ? null : activeFilter === 'true',
        pageParam,
        pageSize,
      );
    }
    return {
      search: debouncedSearch || undefined,
      active: activeFilter === '' ? null : activeFilter === 'true',
      page: pageParam,
      size: pageSize,
    } as unknown as TFilters;
  }, [debouncedSearch, activeFilter, pageParam, pageSize, config]);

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

  const plugins = useMemo(() => pluginRegistry.getByConfig(config), [config]);

  const invalidate = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: config.queryKey });
  }, [queryClient, config.queryKey]);

  const listQuery = useQuery({
    queryKey: [...config.queryKey, 'list', filters],
    queryFn: () => service.list(filters),
    enabled: !!authStorageService.getAccessToken(),
  });

  const { data: listData, isLoading, isError, refetch } = listQuery;

  const rows: TEntity[] = useMemo(
    () => (listData?.content ?? []) as TEntity[],
    [listData?.content],
  );
  const totalPages = listData?.totalPages ?? 0;
  const totalElements = listData?.totalElements ?? 0;
  const isFirstLoad = isLoading && rows.length === 0;

  const handlePageChange = useCallback((page: number) => {
    const params = new URLSearchParams(searchParams);
    params.set('page', String(page));
    setSearchParams(params, { replace: true });
  }, [searchParams, setSearchParams]);

  const createMutation = useMutation({
    mutationFn: (data: TCreate) => {
      let processed = data as unknown as Record<string, unknown>;
      for (const plugin of plugins) {
        if (plugin.onBeforeCreate) {
          processed = plugin.onBeforeCreate(processed);
        }
      }
      return service.create(processed as TCreate);
    },
    onSuccess: (entity) => {
      for (const plugin of plugins) {
        plugin.onAfterCreate?.(entity);
      }
      invalidate();
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: TUpdate }) => {
      let processed = data as unknown as Record<string, unknown>;
      for (const plugin of plugins) {
        if (plugin.onBeforeUpdate) {
          processed = plugin.onBeforeUpdate(id, processed);
        }
      }
      return service.update(id, processed as TUpdate);
    },
    onSuccess: (entity) => {
      for (const plugin of plugins) {
        plugin.onAfterUpdate?.(entity);
      }
      invalidate();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => {
      for (const plugin of plugins) {
        plugin.onBeforeDelete?.(id);
      }
      return service.delete(id);
    },
    onSuccess: (_, id) => {
      for (const plugin of plugins) {
        plugin.onAfterDelete?.(id);
      }
      invalidate();
    },
  });

  const isPending = createMutation.isPending || updateMutation.isPending || deleteMutation.isPending;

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
      createMutation.mutate(data as TCreate, {
        onSuccess: () => {
          setDialogOpen(false);
          showSnackbar(messages.createSuccess, 'success');
        },
        onError: () => {
          showSnackbar(messages.errorGeneric, 'error');
        },
      });
    } else if (dialogMode === 'edit' && selectedItem) {
      updateMutation.mutate(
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
  }, [dialogMode, selectedItem, createMutation, updateMutation, showSnackbar, messages]);

  const handleDeleteConfirm = useCallback(() => {
    if (!selectedItem) return;
    deleteMutation.mutate(selectedItem.id, {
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
  }, [selectedItem, deleteMutation, showSnackbar, messages]);

  const [selection, setSelection] = useState<Set<number>>(new Set());
  const isAllSelected = rows.length > 0 && selection.size === rows.length;
  const toggleSelection = useCallback((id: number) => {
    setSelection((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const toggleSelectAll = useCallback(() => {
    setSelection((prev) => {
      if (prev.size === rows.length) return new Set();
      return new Set(rows.map((r) => r.id));
    });
  }, [rows]);
  const clearSelection = useCallback(() => setSelection(new Set()), []);

  useEffect(() => { setSelection(new Set()); }, [filters]);

  const actionContext: CrudActionContext = useMemo(() => ({
    canCreate, canUpdate, canDelete,
    hasSelection: selection.size > 0,
    selectedCount: selection.size,
  }), [canCreate, canUpdate, canDelete, selection.size]);

  const toolbarActions: CrudAction[] = useMemo(
    () => plugins.flatMap((p) => p.toolbarActions?.(actionContext) ?? []),
    [plugins, actionContext],
  );

  const bulkActions: CrudAction[] = useMemo(
    () => plugins.flatMap((p) => p.bulkActions?.(actionContext) ?? []),
    [plugins, actionContext],
  );

  const contextValue = useMemo(() => ({
    canView, canCreate, canUpdate, canDelete,
    search, setSearch, activeFilter, setActiveFilter,
    rows, totalPages, totalElements,
    isLoading, isError, isFirstLoad, refetch,
    currentPage: pageParam,
    pageSize,
    handlePageChange,
    dialogOpen, dialogMode, selectedItem, isPending,
    handleOpenCreate, handleOpenView, handleOpenEdit,
    handleDialogClose, handleDialogSubmit,
    deleteDialogOpen, deleteError,
    handleOpenDelete, handleDeleteDialogClose, handleDeleteConfirm,
    snackbar, handleSnackbarClose, showSnackbar,
    selection, isAllSelected, toggleSelection, toggleSelectAll, clearSelection,
    toolbarActions, bulkActions, messages,
  }), [
    canView, canCreate, canUpdate, canDelete,
    search, setSearch, activeFilter, setActiveFilter,
    rows, totalPages, totalElements,
    isLoading, isError, isFirstLoad, refetch,
    pageParam, pageSize, handlePageChange,
    dialogOpen, dialogMode, selectedItem, isPending,
    handleOpenCreate, handleOpenView, handleOpenEdit,
    handleDialogClose, handleDialogSubmit,
    deleteDialogOpen, deleteError,
    handleOpenDelete, handleDeleteDialogClose, handleDeleteConfirm,
    snackbar, handleSnackbarClose, showSnackbar,
    selection, isAllSelected, toggleSelection, toggleSelectAll, clearSelection,
    toolbarActions, bulkActions, messages,
  ]);

  return (
    <CrudContext.Provider value={contextValue}>
      {children}
    </CrudContext.Provider>
  );
}
