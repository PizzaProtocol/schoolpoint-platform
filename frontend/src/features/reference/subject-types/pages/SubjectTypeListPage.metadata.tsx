import React from 'react';
import { Typography } from '@mui/material';
import type { FC } from 'react';
import type { RendererContext } from '../../../../shared/metadata';

import {
  CrudProvider,
  EntityPage,
  createCrudService,
} from '../../../../shared/crud';
import {
  defineEntity,
  field,
  toCrudConfig,
  rendererRegistry,
} from '../../../../shared/metadata';
import { PermissionCode } from '../../../../shared/rbac';
import { SubjectTypeStatusChip } from '../components/SubjectTypeStatusChip';
import type { SubjectType } from '../types/subjectType';

type TEntity = SubjectType;
type TCreate = { name: string; sortOrder: number };
type TUpdate = { name: string; sortOrder: number; active: boolean };
type TFilters = { search?: string; active?: boolean | null; page: number; size: number };

const ENDPOINT = '/api/v1/subject-types';
const service = createCrudService<TEntity, TCreate, TUpdate, TFilters>(ENDPOINT);

rendererRegistry.register({
  name: 'subject-type-name',
  component: (({ value }) => (
    <Typography variant="body2" sx={{ fontWeight: 500 }}>{String(value)}</Typography>
  )) as FC<RendererContext>,
});

rendererRegistry.register({
  name: 'subject-type-status',
  component: (({ row }) => (
    <SubjectTypeStatusChip active={Boolean((row as Record<string, unknown>).active)} />
  )) as FC<RendererContext>,
});

const subjectTypeEntity = defineEntity({
  name: 'subject-type',
  displayName: 'Subject Type',
  pluralName: 'Subject Types',
  icon: 'book',
  description: 'Manage subject types',
  api: {
    endpoint: ENDPOINT,
    queryKey: ['subject-types'],
  },
  fields: [
    field('name')
      .type('text').required().searchable().sortable().label('Name')
      .renderer('subject-type-name').build(),
    field('sortOrder')
      .type('number').required().sortable().label('Sort Order').build(),
    field('active')
      .type('boolean').defaultValue(true).label('Active').filterable()
      .renderer('subject-type-status').build(),
  ],
  permissions: {
    view: PermissionCode.SUBJECT_TYPE_VIEW,
    create: PermissionCode.SUBJECT_TYPE_MANAGE,
    update: PermissionCode.SUBJECT_TYPE_MANAGE,
    delete: PermissionCode.SUBJECT_TYPE_MANAGE,
  },
  pagination: { defaultPageSize: 10 },
  search: { enabled: true, fields: ['name'] },
  sorting: { enabled: true },
});

const config = toCrudConfig<TEntity, TFilters>(subjectTypeEntity);

const MetadataSubjectTypeListPage: React.FC = () => (
  <CrudProvider config={config} service={service}>
    <EntityPage config={config} />
  </CrudProvider>
);

export default MetadataSubjectTypeListPage;
