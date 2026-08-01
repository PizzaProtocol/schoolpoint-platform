import type { FieldMetadata } from './field';
import type { ActionMetadata } from './action';
import type { RelationMetadata } from './relation';
import type { PermissionCode } from '../../../rbac';

export interface EntityPluginConfig {
  name: string;
  version?: string;
  dependencies?: string[];
  permissions?: PermissionCode[];

  hooks?: {
    onBeforeRegister?: () => void;
    onAfterRegister?: () => void;
    onBeforeCreate?: (data: Record<string, unknown>) => Record<string, unknown>;
    onAfterCreate?: (entity: Record<string, unknown>) => void;
    onBeforeUpdate?: (id: string, data: Record<string, unknown>) => Record<string, unknown>;
    onAfterUpdate?: (entity: Record<string, unknown>) => void;
    onBeforeDelete?: (id: string) => void;
    onAfterDelete?: (id: string) => void;
    onBeforeRender?: (config: Record<string, unknown>) => Record<string, unknown>;
  };

  extend?: {
    fields?: FieldMetadata[];
    relations?: RelationMetadata[];
    actions?: ActionMetadata[];
    toolbarActions?: ActionMetadata[];
    bulkActions?: ActionMetadata[];
    tabs?: { id: string; label: string; renderer?: string }[];
    renderers?: Record<string, string>;
    editors?: Record<string, string>;
  };
}
