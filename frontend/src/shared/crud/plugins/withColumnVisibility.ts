import type { CrudPluginConfig } from '../types';
import { pluginRegistry } from '../core/PluginRegistry';

export const withColumnVisibility: CrudPluginConfig<{ id: number }> = {
  id: 'column-visibility',
  priority: 20,

  toolbarActions: () => {
    return [
      {
        id: 'toggle-columns',
        labelKey: 'common.columns',
        onClick: () => {},
      },
    ];
  },
};

pluginRegistry.register(withColumnVisibility);
