import type { EntityMetadata } from '../types/entity';

type RegistryEntry = {
  metadata: EntityMetadata;
};

class SchemaRegistryImpl {
  private registry = new Map<string, RegistryEntry>();

  register(metadata: EntityMetadata): void {
    if (this.registry.has(metadata.name)) {
      throw new Error(`[SchemaRegistry] Entity "${metadata.name}" is already registered.`);
    }
    this.registry.set(metadata.name, { metadata });
  }

  get(entityName: string): EntityMetadata {
    const entry = this.registry.get(entityName);
    if (!entry) {
      throw new Error(`[SchemaRegistry] Entity "${entityName}" not found.`);
    }
    return entry.metadata;
  }

  has(entityName: string): boolean {
    return this.registry.has(entityName);
  }

  getAll(): EntityMetadata[] {
    return Array.from(this.registry.values()).map((e) => e.metadata);
  }

  findByTag(tag: string): EntityMetadata[] {
    return this.getAll().filter((m) => m.tags?.includes(tag));
  }

  find(predicate: (metadata: EntityMetadata) => boolean): EntityMetadata[] {
    return this.getAll().filter(predicate);
  }

  remove(entityName: string): void {
    this.registry.delete(entityName);
  }

  clear(): void {
    this.registry.clear();
  }

  get size(): number {
    return this.registry.size;
  }
}

export const schemaRegistry = new SchemaRegistryImpl();
