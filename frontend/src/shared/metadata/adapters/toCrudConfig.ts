import type { EntityConfig, CrudDefaultFilters, CrudMessages } from '../../crud/types/config';
import type { EntityMetadata } from '../core/types/entity';
import { toCrudColumns } from './toCrudColumns';
import { toCrudFormFields } from './toCrudFormFields';

export function toCrudConfig<
  TEntity extends { id: number },
  TFilters extends Record<string, unknown> = CrudDefaultFilters,
>(
  entity: EntityMetadata,
): EntityConfig<TEntity, TFilters> {
  const columns = toCrudColumns<TEntity>(entity.fields);
  const formFields = toCrudFormFields(entity.fields);

  const messages: CrudMessages = {
    title: entity.pluralName,
    description: entity.description ?? '',
    createTitle: `Create ${entity.displayName}`,
    editTitle: `Edit ${entity.displayName}`,
    viewTitle: `View ${entity.displayName}`,
    createSuccess: `${entity.displayName} created successfully`,
    updateSuccess: `${entity.displayName} updated successfully`,
    deleteSuccess: `${entity.displayName} deleted successfully`,
    errorGeneric: `An error occurred`,
    deleteInUse: `Cannot delete this ${entity.displayName.toLocaleLowerCase()} as it is in use`,
    deleteTitle: `Delete ${entity.displayName}`,
    deleteConfirm: `Are you sure you want to delete this ${entity.displayName.toLocaleLowerCase()}?`,
    deleteButton: 'Delete',
    errorLoad: `Failed to load ${entity.pluralName.toLocaleLowerCase()}`,
    emptyTitle: `No ${entity.pluralName.toLocaleLowerCase()} found`,
    emptyDescription: `No ${entity.pluralName.toLocaleLowerCase()} match your criteria`,
    searchPlaceholder: `Search ${entity.pluralName.toLocaleLowerCase()}...`,
    filterActive: 'Active',
    statusActive: 'Active',
    statusInactive: 'Inactive',
    filterAll: 'All',
    createButton: `Create ${entity.displayName}`,
    saveButton: 'Save',
  };

  return {
    domain: entity.displayName,
    endpoint: entity.api.endpoint,
    queryKey: entity.api.queryKey ?? [entity.name],
    columns,
    formFields,
    permissions: entity.permissions ? {
      view: entity.permissions.view,
      create: entity.permissions.create,
      update: entity.permissions.update,
      delete: entity.permissions.delete,
    } : undefined,
    pageSize: entity.pagination?.defaultPageSize ?? 10,
    name: (item: TEntity) => String((item as { name?: unknown }).name ?? item.id),
    messages: () => messages,
    plugins: entity.plugins,
  } as EntityConfig<TEntity, TFilters>;
}
