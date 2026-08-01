import type { EntityConfig, CrudColumn, CrudFormField } from './config';

export interface CrudActionContext {
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  hasSelection: boolean;
  selectedCount: number;
}

export interface CrudAction {
  id: string;
  labelKey: string;
  icon?: React.ReactNode;
  color?: 'primary' | 'error' | 'warning' | 'info' | 'success';
  permission?: string;
  onClick: (context: CrudActionContext) => void;
  confirm?: {
    titleKey: string;
    messageKey: string;
    confirmLabelKey: string;
  };
}

export interface CrudComponentOverrides {
  Toolbar: React.ComponentType<unknown>;
  Table: React.ComponentType<unknown>;
  Form: React.ComponentType<unknown>;
  DeleteDialog: React.ComponentType<unknown>;
  EmptyState: React.ComponentType<unknown>;
}

export interface CrudPluginConfig<TEntity extends { id: number }> {
  id: string;
  priority?: number;

  onConfig?: (
    config: EntityConfig<TEntity>,
  ) => EntityConfig<TEntity>;

  onBeforeCreate?: (data: Record<string, unknown>) => Record<string, unknown>;
  onAfterCreate?: <T>(entity: T) => void;

  onBeforeUpdate?: (
    id: number,
    data: Record<string, unknown>,
  ) => Record<string, unknown>;
  onAfterUpdate?: <T>(entity: T) => void;

  onBeforeDelete?: (id: number) => void;
  onAfterDelete?: (id: number) => void;

  toolbarActions?: (context: CrudActionContext) => CrudAction[];
  tableActions?: (item: unknown, context: CrudActionContext) => CrudAction[];
  bulkActions?: (context: CrudActionContext) => CrudAction[];
  extraColumns?: CrudColumn[];
  extraFormFields?: CrudFormField[];

  componentOverrides?: Partial<CrudComponentOverrides>;
}
