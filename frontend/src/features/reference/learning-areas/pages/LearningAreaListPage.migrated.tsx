import React from 'react';
import { Typography } from '@mui/material';
import { z } from 'zod';

import {
  CrudProvider,
  EntityPage,
  EntityConfigBuilder,
  createCrudService,
  withBulkActions,
} from '../../../../shared/crud';
import { PermissionCode } from '../../../../shared/rbac';
import { LearningAreaStatusChip } from '../components/LearningAreaStatusChip';
import type { LearningArea } from '../types/learningArea';

type TEntity = LearningArea;
type TCreate = { name: string; description?: string; icon?: string; color?: string; sortOrder: number };
type TUpdate = { name: string; description?: string; icon?: string; color?: string; sortOrder: number; active: boolean };
type TFilters = { search?: string; active?: boolean | null; page: number; size: number };

const ENDPOINT = '/api/v1/learning-areas';
const service = createCrudService<TEntity, TCreate, TUpdate, TFilters>(ENDPOINT);

const config = new EntityConfigBuilder<TEntity, TFilters>()
  .domain('learning-areas')
  .endpoint(ENDPOINT)
  .queryKey(['learning-areas'])
  .pageSize(10)
  .name((item) => item.name)
  .messages((t) => ({
    title: t('learningAreas.title'),
    description: t('learningAreas.description'),
    createTitle: t('learningAreas.createTitle'),
    editTitle: t('learningAreas.editTitle'),
    viewTitle: t('learningAreas.viewTitle'),
    createSuccess: t('learningAreas.createSuccess'),
    updateSuccess: t('learningAreas.updateSuccess'),
    deleteSuccess: t('learningAreas.deleteSuccess'),
    errorGeneric: t('learningAreas.errorGeneric'),
    deleteInUse: t('learningAreas.deleteInUse'),
    errorLoad: t('learningAreas.errorLoad'),
    deleteTitle: t('learningAreas.deleteTitle'),
    deleteConfirm: t('learningAreas.deleteConfirm'),
    deleteButton: t('learningAreas.deleteButton'),
    emptyTitle: t('learningAreas.emptyTitle'),
    emptyDescription: t('learningAreas.emptyDesc'),
    searchPlaceholder: t('learningAreas.searchPlaceholder'),
    filterActive: t('learningAreas.filterActive'),
    statusActive: t('learningAreas.statusActive'),
    statusInactive: t('learningAreas.statusInactive'),
    filterAll: t('learningAreas.filterAll'),
    createButton: t('learningAreas.addButton'),
    saveButton: t('learningAreas.saveButton'),
  }))
  .permissions({
    view: PermissionCode.LEARNING_AREA_VIEW,
    create: PermissionCode.LEARNING_AREA_MANAGE,
    update: PermissionCode.LEARNING_AREA_MANAGE,
    delete: PermissionCode.LEARNING_AREA_MANAGE,
  })
  .addColumn((col) => col
    .id('name')
    .header('colName')
    .accessor((item) => (
      <Typography variant="body2" sx={{ fontWeight: 500 }}>{item.name}</Typography>
    )),
  )
  .addColumn((col) => col
    .id('description')
    .header('colDescription')
    .accessor((item) => (
      <Typography variant="body2" color="text.secondary"
        sx={{ maxWidth: 250, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {item.description || '—'}
      </Typography>
    )),
  )
  .addColumn((col) => col
    .id('sortOrder')
    .header('colSortOrder')
    .accessor((item) => (
      <Typography variant="body2" color="text.secondary">{item.sortOrder}</Typography>
    )),
  )
  .addColumn((col) => col
    .id('status')
    .header('colStatus')
    .accessor((item) => <LearningAreaStatusChip active={item.active} />),
  )
  .addField((field) => field
    .name('name').type('text').label('learningAreas.fieldName').required()
    .schema(z.string().min(1).max(100)),
  )
  .addField((field) => field
    .name('description').type('textarea').label('learningAreas.fieldDescription').rows(3).maxLength(500),
  )
  .addField((field) => field
    .name('icon').type('text').label('learningAreas.fieldIcon').maxLength(50),
  )
  .addField((field) => field
    .name('color').type('text').label('learningAreas.fieldColor').maxLength(20),
  )
  .addField((field) => field
    .name('sortOrder').type('number').label('learningAreas.fieldSortOrder').required().min(0),
  )
  .addField((field) => field
    .name('active').type('switch').label('learningAreas.fieldActive').defaultValue(true),
  )
  .use(withBulkActions.id)
  .build();

const MigratedLearningAreaListPage: React.FC = () => (
  <CrudProvider config={config} service={service}>
    <EntityPage config={config} />
  </CrudProvider>
);

export default MigratedLearningAreaListPage;
