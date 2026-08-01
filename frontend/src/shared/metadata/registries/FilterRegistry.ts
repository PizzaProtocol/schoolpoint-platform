import type { ComponentType } from 'react';
import type { FieldMetadata } from '../core/types/field';

export interface FilterContext {
  field: FieldMetadata;
  value: unknown;
  onChange: (value: unknown) => void;
}

export interface FilterDefinition {
  name: string;
  component: ComponentType<FilterContext>;
  fieldTypes?: string[];
  priority?: number;
}

class FilterRegistryImpl {
  private filters = new Map<string, FilterDefinition>();

  register(definition: FilterDefinition): void {
    this.filters.set(definition.name, definition);
  }

  get(name: string): FilterDefinition | undefined {
    return this.filters.get(name);
  }

  resolve(field: FieldMetadata): FilterDefinition {
    const customFilter = field.filterRenderer ? this.filters.get(field.filterRenderer) : undefined;
    if (customFilter) return customFilter;

    const typeMatch = Array.from(this.filters.values())
      .filter((r) => r.fieldTypes?.includes(field.type))
      .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
    if (typeMatch.length > 0) return typeMatch[0];

    const textFallback = this.filters.get('text');
    if (textFallback) return textFallback;

    throw new Error(`[FilterRegistry] No filter found for field "${field.name}"`);
  }

  has(name: string): boolean {
    return this.filters.has(name);
  }
}

export const filterRegistry = new FilterRegistryImpl();
