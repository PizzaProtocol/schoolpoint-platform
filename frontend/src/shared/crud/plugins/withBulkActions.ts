import type { CrudPluginConfig } from '../types';
import { pluginRegistry } from '../core/PluginRegistry';

export const withBulkActions: CrudPluginConfig<{ id: number }> = {
  id: 'bulk-actions',
  priority: 10,

  bulkActions: (ctx) => {
    if (!ctx.hasSelection) return [];
    return [
      {
        id: 'bulk-delete',
        labelKey: 'common.delete',
        color: 'error',
        onClick: () => {},
        confirm: {
          titleKey: 'common.confirmDelete',
          messageKey: 'common.confirmBulkDelete',
          confirmLabelKey: 'common.delete',
        },
      },
    ];
  },
};

pluginRegistry.register(withBulkActions);
