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

// NOTE: '_TEntity' is intentionally unused. Entity variance lives on the
// generic 'onConfig' method below (a plugin stored as CrudPluginConfig<X>
// must transform EntityConfig<T, F> for the *caller's* T/F, not its own X).
// The parameter is kept so existing 'CrudPluginConfig<{ id: number }>'
// annotations stay valid without churn.
export interface CrudPluginConfig<_TEntity extends { id: number }> {
  id: string;
  priority?: number;

  onConfig?: <T extends { id: number }, F extends Record<string, unknown>>(
    config: EntityConfig<T, F>,
  ) => EntityConfig<T, F>;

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
  extraColumns?: CrudColumn<unknown>[];
  extraFormFields?: CrudFormField[];

  componentOverrides?: Partial<CrudComponentOverrides>;
}
