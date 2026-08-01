// Core
export { CrudProvider } from './core/CrudProvider';
export { CrudContext, useCrudContext } from './core/CrudContext';
export { pluginRegistry } from './core/PluginRegistry';

// Builders
export { EntityConfigBuilder } from './builders/EntityConfigBuilder';
export { ColumnBuilder } from './builders/ColumnBuilder';
export { FormBuilder } from './builders/FormBuilder';
export { ActionBuilder } from './builders/ActionBuilder';

// Plugins
export { withBulkActions, withColumnVisibility } from './plugins';

// Components
export { EntityPage } from './components/EntityPage';
export { EntityTable } from './components/EntityTable';
export { EntityToolbar } from './components/EntityToolbar';
export { EntityDialog } from './components/EntityDialog';
export { DeleteDialog } from './components/DeleteDialog';
export { BulkActionsBar } from './components/BulkActionsBar';

// Legacy hooks (compatibility)
export { useCrud } from './hooks/useCrud';
export type { UseCrudResult } from './hooks/useCrud';
export { createCrudService } from './services/CrudService';
export { useCrudList } from './hooks/useCrudList';

// Types
export type {
  EntityConfig,
  CrudColumn,
  CrudFormField,
  CrudFormFieldType,
  CrudDialogMode,
  CrudPermissions,
  CrudMessages,
  CrudDefaultFilters,
  CrudListResponse,
  CrudAction,
  CrudActionContext,
  CrudPluginConfig,
  CrudComponentOverrides,
} from './types';
