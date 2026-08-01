import type { EntityMetadata } from '../core/types/entity';
import type { EntityPluginConfig } from '../core/types/plugin';

class PluginEngineImpl {
  private plugins = new Map<string, EntityPluginConfig>();

  register(plugin: EntityPluginConfig): void {
    if (this.plugins.has(plugin.name)) {
      console.warn(`[PluginEngine] Overwriting plugin "${plugin.name}"`);
    }
    this.plugins.set(plugin.name, plugin);
  }

  get(name: string): EntityPluginConfig | undefined {
    return this.plugins.get(name);
  }

  has(name: string): boolean {
    return this.plugins.has(name);
  }

  getAll(): EntityPluginConfig[] {
    return Array.from(this.plugins.values());
  }

  applyEntityPlugins(entity: EntityMetadata): EntityMetadata {
    if (!entity.plugins?.length) return entity;

    const result = { ...entity, fields: [...entity.fields] };

    for (const pluginName of entity.plugins) {
      const plugin = this.plugins.get(pluginName);
      if (!plugin) {
        console.warn(`[PluginEngine] Plugin "${pluginName}" not found for entity "${entity.name}"`);
        continue;
      }

      if (plugin.extend?.fields) {
        result.fields = [...result.fields, ...plugin.extend.fields];
      }

      if (plugin.extend?.actions) {
        result.actions = [...(result.actions ?? []), ...plugin.extend.actions];
      }
    }

    return result;
  }
}

export const pluginEngine = new PluginEngineImpl();
