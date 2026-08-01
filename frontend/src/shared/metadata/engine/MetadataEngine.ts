import type { EntityMetadata } from '../core/types/entity';
import type { FieldMetadata } from '../core/types/field';
import { schemaRegistry } from '../core/schema/SchemaRegistry';
import { TypeResolver } from './TypeResolver';

export class MetadataEngine {
  static resolveFieldType(field: FieldMetadata): string {
    return TypeResolver.getDefaultRenderer(field.type);
  }

  static getSearchableFields(entity: EntityMetadata): FieldMetadata[] {
    return entity.fields.filter((f) => f.searchable);
  }

  static getSortableFields(entity: EntityMetadata): FieldMetadata[] {
    return entity.fields.filter((f) => f.sortable);
  }

  static getFilterableFields(entity: EntityMetadata): FieldMetadata[] {
    return entity.fields.filter((f) => f.filterable);
  }

  static getEditableFields(entity: EntityMetadata): FieldMetadata[] {
    return entity.fields.filter((f) => f.editable !== false);
  }

  static getVisibleFields(entity: EntityMetadata): FieldMetadata[] {
    return entity.fields.filter((f) => f.visible !== false);
  }

  static resolveRelation(entity: EntityMetadata, fieldName: string): EntityMetadata | undefined {
    const field = entity.fields.find((f) => f.name === fieldName);
    if (!field?.referenceEntity) return undefined;
    try {
      return schemaRegistry.get(field.referenceEntity);
    } catch {
      return undefined;
    }
  }

  static getFieldsByTab(entity: EntityMetadata, tabId: string): FieldMetadata[] {
    return entity.fields.filter((f) => f.tab === tabId);
  }

  static getFieldsBySection(entity: EntityMetadata, section: string): FieldMetadata[] {
    return entity.fields.filter((f) => f.section === section);
  }

  static getFieldsByGroup(entity: EntityMetadata, group: string): FieldMetadata[] {
    return entity.fields.filter((f) => f.group === group);
  }

  static hasEntityPermission(entity: EntityMetadata, action: 'view' | 'create' | 'update' | 'delete', userPermissions: string[]): boolean {
    const requiredCode = entity.permissions?.[action];
    if (!requiredCode) return true;
    return userPermissions.includes(requiredCode);
  }

  static canViewField(field: FieldMetadata, userPermissions: string[]): boolean {
    if (field.visible === false) return false;
    if (field.permissions?.view) return userPermissions.includes(field.permissions.view);
    return true;
  }

  static canEditField(field: FieldMetadata, userPermissions: string[]): boolean {
    if (field.readonly) return false;
    if (field.editable === false) return false;
    if (field.permissions?.edit) return userPermissions.includes(field.permissions.edit);
    return true;
  }

  static getDefaultColumns(entity: EntityMetadata): string[] {
    return entity.fields
      .filter((f) => f.visible !== false)
      .slice(0, 6)
      .map((f) => f.name);
  }

  static getSummary(entity: EntityMetadata): string {
    return `${entity.pluralName} (${entity.name}): ${entity.fields.length} fields, ${entity.relations?.length ?? 0} relations`;
  }
}
