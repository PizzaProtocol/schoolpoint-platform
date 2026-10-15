import React from 'react';
import { Typography } from '@mui/material';
import type { FC } from 'react';
import type { RendererContext } from '../../../../shared/metadata';

import {
  CrudProvider,
  EntityPage,
  createCrudService,
  withBulkActions,
} from '../../../../shared/crud';
import {
  defineEntity,
  field,
  toCrudConfig,
  rendererRegistry,
} from '../../../../shared/metadata';
import { PermissionCode } from '../../../../shared/rbac';
import { LearningAreaStatusChip } from '../components/LearningAreaStatusChip';
import type { LearningArea } from '../types/learningArea';

type TEntity = LearningArea;
type TCreate = { name: string; description?: string; icon?: string; color?: string; sortOrder: number };
type TUpdate = { name: string; description?: string; icon?: string; color?: string; sortOrder: number; active: boolean };
type TFilters = { search?: string; active?: boolean | null; page: number; size: number };

const ENDPOINT = '/api/v1/learning-areas';
const service = createCrudService<TEntity, TCreate, TUpdate, TFilters>(ENDPOINT);

rendererRegistry.register({
  name: 'learning-area-name',
  component: (({ value }) => (
    <Typography variant="body2" sx={{ fontWeight: 500 }}>{String(value)}</Typography>
  )) as FC<RendererContext>,
});

rendererRegistry.register({
  name: 'learning-area-description',
  component: (({ value }) => (
    <Typography variant="body2" color="text.secondary"
      sx={{ maxWidth: 250, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
      {String(value ?? '—')}
    </Typography>
  )) as FC<RendererContext>,
});

rendererRegistry.register({
  name: 'learning-area-status',
  component: (({ row }) => (
    <LearningAreaStatusChip active={Boolean((row as Record<string, unknown>).active)} />
  )) as FC<RendererContext>,
});

const learningAreaEntity = defineEntity({
  name: 'learning-area',
  displayName: 'Learning Area',
  pluralName: 'Learning Areas',
  icon: 'category',
  description: 'Manage learning areas for subject classification',
  api: {
    endpoint: ENDPOINT,
    queryKey: ['learning-areas'],
  },
  fields: [
    field('name')
      .type('text').required().searchable().sortable().label('Name')
      .renderer('learning-area-name').build(),
    field('description')
      .type('textarea').label('Description')
      .renderer('learning-area-description').build(),
    field('icon').type('text').label('Icon').build(),
    field('color').type('text').label('Color').build(),
    field('sortOrder')
      .type('number').required().sortable().label('Sort Order').build(),
    field('active')
      .type('boolean').defaultValue(true).label('Active').filterable()
      .renderer('learning-area-status').build(),
  ],
  permissions: {
    view: PermissionCode.LEARNING_AREA_VIEW,
    create: PermissionCode.LEARNING_AREA_MANAGE,
    update: PermissionCode.LEARNING_AREA_MANAGE,
    delete: PermissionCode.LEARNING_AREA_MANAGE,
  },
  pagination: { defaultPageSize: 10 },
  search: { enabled: true, fields: ['name', 'description'] },
  sorting: { enabled: true },
  plugins: [withBulkActions.id],
});

const config = toCrudConfig<TEntity, TFilters>(learningAreaEntity);

const MetadataLearningAreaListPage: React.FC = () => (
  <CrudProvider config={config} service={service}>
    <EntityPage config={config} />
  </CrudProvider>
);

export default MetadataLearningAreaListPage;
