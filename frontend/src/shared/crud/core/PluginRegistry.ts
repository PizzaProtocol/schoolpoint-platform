import type { CrudPluginConfig, EntityConfig } from '../types';

type PluginFilter = (plugin: CrudPluginConfig<{ id: number }>) => boolean;

export class PluginRegistry {
  private plugins: Map<string, CrudPluginConfig<{ id: number }>> = new Map();

  register<T extends { id: number }>(plugin: CrudPluginConfig<T>): void {
    if (this.plugins.has(plugin.id)) {
      return;
    }
    this.plugins.set(plugin.id, plugin as unknown as CrudPluginConfig<{ id: number }>);
  }

  unregister(id: string): void {
    this.plugins.delete(id);
  }

  get(id: string): CrudPluginConfig<{ id: number }> | undefined {
    return this.plugins.get(id);
  }

  getAll(filter?: PluginFilter): CrudPluginConfig<{ id: number }>[] {
    const all = Array.from(this.plugins.values());
    if (filter) {
      return all.filter(filter);
    }
    return all.sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
  }

  getByConfig<TEntity extends { id: number }, TFilters extends Record<string, unknown>>(
    config: EntityConfig<TEntity, TFilters>,
  ): CrudPluginConfig<{ id: number }>[] {
    const pluginIds = config.plugins ?? [];
    return pluginIds
      .map((id) => this.plugins.get(id))
      .filter((p): p is CrudPluginConfig<{ id: number }> => p !== undefined)
      .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
  }

  applyConfig<TEntity extends { id: number }, TFilters extends Record<string, unknown>>(
    config: EntityConfig<TEntity, TFilters>,
  ): EntityConfig<TEntity, TFilters> {
    const active = this.getByConfig(config);
    let result = { ...config };
    for (const plugin of active) {
      if (plugin.onConfig) {
        result = plugin.onConfig(result);
      }
    }
    return result;
  }

  clear(): void {
    this.plugins.clear();
  }
}

export const pluginRegistry = new PluginRegistry();
