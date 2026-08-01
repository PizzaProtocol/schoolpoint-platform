import type { FieldMetadata, FieldType } from '../core/types/field';

const TEXT_TYPES = new Set<FieldType>(['text', 'textarea', 'email', 'phone', 'url', 'password', 'markdown', 'richtext']);
const NUMERIC_TYPES = new Set<FieldType>(['number', 'decimal', 'currency']);
const DATE_TYPES = new Set<FieldType>(['date', 'datetime', 'time']);
const SELECT_TYPES = new Set<FieldType>(['select', 'multiselect']);
const BOOLEAN_TYPES = new Set<FieldType>(['boolean']);
const MEDIA_TYPES = new Set<FieldType>(['image', 'file', 'avatar']);
const REFERENCE_TYPES = new Set<FieldType>(['autocomplete', 'reference', 'tree', 'lookup']);

export type FieldCategory = 'text' | 'numeric' | 'boolean' | 'date' | 'select' | 'media' | 'reference' | 'other';

export class TypeResolver {
  static categorize(field: FieldMetadata): FieldCategory {
    if (TEXT_TYPES.has(field.type)) return 'text';
    if (NUMERIC_TYPES.has(field.type)) return 'numeric';
    if (DATE_TYPES.has(field.type)) return 'date';
    if (SELECT_TYPES.has(field.type)) return 'select';
    if (BOOLEAN_TYPES.has(field.type)) return 'boolean';
    if (MEDIA_TYPES.has(field.type)) return 'media';
    if (REFERENCE_TYPES.has(field.type)) return 'reference';
    return 'other';
  }

  static isTextLike(type: FieldType): boolean {
    return TEXT_TYPES.has(type);
  }

  static isNumeric(type: FieldType): boolean {
    return NUMERIC_TYPES.has(type);
  }

  static isDateLike(type: FieldType): boolean {
    return DATE_TYPES.has(type);
  }

  static isSelectLike(type: FieldType): boolean {
    return SELECT_TYPES.has(type);
  }

  static isBoolean(type: FieldType): boolean {
    return BOOLEAN_TYPES.has(type);
  }

  static isMedia(type: FieldType): boolean {
    return MEDIA_TYPES.has(type);
  }

  static isReference(type: FieldType): boolean {
    return REFERENCE_TYPES.has(type);
  }

  static getDefaultRenderer(type: FieldType): string {
    if (TypeResolver.isTextLike(type) && type === 'textarea') return 'textarea';
    if (TypeResolver.isTextLike(type) && type === 'richtext') return 'richtext';
    if (TypeResolver.isTextLike(type) && type === 'markdown') return 'markdown';
    if (TypeResolver.isTextLike(type)) return 'text';
    if (type === 'boolean') return 'boolean';
    if (type === 'date') return 'date';
    if (type === 'datetime') return 'datetime';
    if (type === 'time') return 'time';
    if (type === 'status') return 'status';
    if (type === 'color') return 'color';
    if (type === 'currency') return 'currency';
    if (type === 'email') return 'email';
    if (type === 'phone') return 'phone';
    if (type === 'url') return 'url';
    if (type === 'image') return 'image';
    if (type === 'avatar') return 'avatar';
    if (type === 'file') return 'file';
    if (TypeResolver.isNumeric(type)) return 'number';
    if (TypeResolver.isReference(type)) return 'reference';
    if (TypeResolver.isSelectLike(type) && type === 'multiselect') return 'multiselect';
    if (TypeResolver.isSelectLike(type)) return 'select';
    return 'text';
  }

  static getDefaultEditor(type: FieldType): string {
    if (type === 'textarea' || type === 'richtext' || type === 'markdown') return type;
    if (type === 'boolean') return 'switch';
    if (type === 'date') return 'date';
    if (type === 'datetime') return 'datetime';
    if (type === 'time') return 'time';
    if (type === 'color') return 'color';
    if (type === 'email') return 'email';
    if (type === 'phone') return 'phone';
    if (type === 'url') return 'url';
    if (type === 'image' || type === 'avatar') return 'media';
    if (type === 'file') return 'file';
    if (type === 'select') return 'select';
    if (type === 'multiselect') return 'multiselect';
    if (type === 'autocomplete') return 'autocomplete';
    if (type === 'reference') return 'reference';
    if (type === 'tree') return 'tree';
    if (TypeResolver.isNumeric(type)) return 'number';
    if (type === 'status') return 'select';
    if (type === 'currency') return 'number';
    return 'text';
  }
}
