import type { ComponentType } from 'react';
import type { FieldMetadata } from '../core/types/field';

export interface RendererContext {
  field: FieldMetadata;
  value: unknown;
  entity: Record<string, unknown>;
  row: Record<string, unknown>;
}

export interface RendererDefinition {
  name: string;
  component: ComponentType<RendererContext>;
  fieldTypes?: string[];
  priority?: number;
}

class RendererRegistryImpl {
  private renderers = new Map<string, RendererDefinition>();

  register(definition: RendererDefinition): void {
    if (this.renderers.has(definition.name)) {
      console.warn(`[RendererRegistry] Overwriting renderer "${definition.name}"`);
    }
    this.renderers.set(definition.name, definition);
  }

  get(name: string): RendererDefinition | undefined {
    return this.renderers.get(name);
  }

  resolve(field: FieldMetadata): RendererDefinition {
    const customRenderer = field.renderer ? this.renderers.get(field.renderer) : undefined;
    if (customRenderer) return customRenderer;

    const typeMatch = Array.from(this.renderers.values())
      .filter((r) => r.fieldTypes?.includes(field.type))
      .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
    if (typeMatch.length > 0) return typeMatch[0];

    const textFallback = this.renderers.get('text');
    if (textFallback) return textFallback;

    throw new Error(`[RendererRegistry] No renderer found for field "${field.name}" (type: ${field.type})`);
  }

  has(name: string): boolean {
    return this.renderers.has(name);
  }

  getAll(): RendererDefinition[] {
    return Array.from(this.renderers.values());
  }

  remove(name: string): void {
    this.renderers.delete(name);
  }
}

export const rendererRegistry = new RendererRegistryImpl();
