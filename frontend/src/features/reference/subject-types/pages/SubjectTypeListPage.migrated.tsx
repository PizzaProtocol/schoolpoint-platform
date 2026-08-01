import React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Typography } from '@mui/material';
import { EntityPage, useCrud, createCrudService } from '../../../../shared/crud';
import { PermissionCode } from '../../../../shared/rbac';
import { SubjectTypeStatusChip } from '../components/SubjectTypeStatusChip';
import type { SubjectType } from '../types/subjectType';
import type { EntityConfig } from '../../../../shared/crud';
import { z } from 'zod';

type TEntity = SubjectType;
type TCreate = { name: string; sortOrder: number };
type TUpdate = { name: string; sortOrder: number; active: boolean };
type TFilters = { search?: string; active?: boolean | null; page: number; size: number };

const ENDPOINT = '/api/v1/subject-types';
const service = createCrudService<TEntity, TCreate, TUpdate, TFilters>(ENDPOINT);

const config: EntityConfig<TEntity, TCreate, TUpdate, TFilters> = {
  domain: 'subject-types',
  endpoint: ENDPOINT,
  queryKey: ['subject-types'],
  pageSize: 10,
  name: (item) => item.name,
  messages: (t) => ({
    title: t('subjectTypes.title'),
    description: t('subjectTypes.description') ?? '',
    createTitle: t('subjectTypes.createTitle'),
    editTitle: t('subjectTypes.editTitle'),
    viewTitle: t('subjectTypes.viewTitle'),
    createSuccess: t('subjectTypes.createSuccess'),
    updateSuccess: t('subjectTypes.updateSuccess'),
    deleteSuccess: t('subjectTypes.deleteSuccess'),
    errorGeneric: t('subjectTypes.errorGeneric'),
    deleteInUse: t('subjectTypes.deleteInUse'),
    errorLoad: t('subjectTypes.errorLoad'),
    deleteTitle: t('subjectTypes.deleteTitle'),
    deleteConfirm: t('subjectTypes.deleteConfirm'),
    deleteButton: t('subjectTypes.deleteButton'),
    emptyTitle: t('subjectTypes.emptyTitle'),
    emptyDescription: t('subjectTypes.emptyDesc'),
    searchPlaceholder: t('subjectTypes.searchPlaceholder'),
    filterActive: t('subjectTypes.filterActive'),
    statusActive: t('subjectTypes.statusActive'),
    statusInactive: t('subjectTypes.statusInactive'),
    filterAll: t('subjectTypes.filterAll'),
    createButton: t('subjectTypes.addButton'),
    saveButton: t('subjectTypes.saveButton'),
  }),
  permissions: {
    view: PermissionCode.SUBJECT_TYPE_VIEW,
    create: PermissionCode.SUBJECT_TYPE_MANAGE,
    update: PermissionCode.SUBJECT_TYPE_MANAGE,
    delete: PermissionCode.SUBJECT_TYPE_MANAGE,
  },
  columns: [
    {
      id: 'name',
      headerKey: 'colName',
      accessor: (item) => (
        <Typography variant="body2" sx={{ fontWeight: 500 }}>{item.name}</Typography>
      ),
    },
    {
      id: 'sortOrder',
      headerKey: 'colSortOrder',
      accessor: (item) => (
        <Typography variant="body2" color="text.secondary">{item.sortOrder}</Typography>
      ),
    },
    {
      id: 'status',
      headerKey: 'colStatus',
      accessor: (item) => <SubjectTypeStatusChip active={item.active} />,
    },
  ],
  formFields: [
    { name: 'name', type: 'text', labelKey: 'subjectTypes.fieldName', required: true, schema: z.string().min(1).max(100) },
    { name: 'sortOrder', type: 'number', labelKey: 'subjectTypes.fieldSortOrder', required: true, min: 0 },
    { name: 'active', type: 'switch', labelKey: 'subjectTypes.fieldActive', defaultValue: true },
  ],
};

const queryKey = config.queryKey;

export const MigratedSubjectTypeListPage: React.FC = () => {
  const queryClient = useQueryClient();

  const createMutation = useMutation({
    mutationFn: (data: TCreate) => service.create(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: TUpdate }) => service.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => service.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });

  const crud = useCrud<TEntity, TCreate, TUpdate, TFilters>(
    config,
    service.list,
    { create: createMutation, update: updateMutation, delete: deleteMutation },
  );

  return <EntityPage config={config} crud={crud} />;
};
