import { z } from 'zod';
import type { FieldMetadata } from '../core/types/field';
import type { EntityMetadata } from '../core/types/entity';

export class ValidationEngine {
  static generateFieldSchema(field: FieldMetadata): z.ZodTypeAny {
    let schema: z.ZodTypeAny;

    switch (field.type) {
      case 'text':
        schema = z.string();
        if (field.minLength) schema = (schema as z.ZodString).min(field.minLength, field.validation?.message ?? `Min ${field.minLength} characters`);
        if (field.maxLength) schema = (schema as z.ZodString).max(field.maxLength, field.validation?.message ?? `Max ${field.maxLength} characters`);
        if (field.validation?.regex) schema = (schema as z.ZodString).regex(new RegExp(field.validation.regex), field.validation.message);
        if (field.type === 'email' || field.validation?.email) schema = (schema as z.ZodString).email(field.validation?.message ?? 'Invalid email');
        if (field.type === 'url' || field.validation?.url) schema = (schema as z.ZodString).url(field.validation?.message ?? 'Invalid URL');
        break;

      case 'textarea':
      case 'markdown':
      case 'richtext':
        schema = z.string();
        if (field.maxLength) schema = (schema as z.ZodString).max(field.maxLength);
        break;

      case 'email':
        schema = z.string().email(field.validation?.message ?? 'Invalid email');
        break;

      case 'phone':
        schema = z.string().regex(/^[+\d][\d\s()-]{6,20}$/, field.validation?.message ?? 'Invalid phone number');
        break;

      case 'url':
        schema = z.string().url(field.validation?.message ?? 'Invalid URL');
        break;

      case 'password':
        schema = z.string().min(field.minLength ?? 6);
        if (field.maxLength) schema = (schema as z.ZodString).max(field.maxLength);
        break;

      case 'number':
      case 'decimal':
      case 'currency':
        schema = z.number();
        if (field.min !== undefined) schema = (schema as z.ZodNumber).min(field.min);
        if (field.max !== undefined) schema = (schema as z.ZodNumber).max(field.max);
        break;

      case 'boolean':
        schema = z.boolean();
        break;

      case 'date':
        schema = z.string();
        break;

      case 'datetime':
        schema = z.string();
        break;

      case 'time':
        schema = z.string();
        break;

      case 'select':
        schema = z.string();
        break;

      case 'multiselect':
        schema = z.array(z.string());
        break;

      case 'autocomplete':
      case 'reference':
        schema = z.string();
        break;

      case 'image':
      case 'file':
      case 'avatar':
        schema = z.any();
        break;

      case 'color':
        schema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Invalid color');
        break;

      case 'status':
        schema = z.string();
        break;

      default:
        schema = z.any();
    }

    if (field.required) {
      // required is already handled by the schema definition
      // schema is non-optional by default in Zod
    }

    return field.nullable ? schema.nullable().optional() : schema;
  }

  static generateEntitySchema(entity: EntityMetadata): z.ZodObject<Record<string, z.ZodTypeAny>> {
    const shape: Record<string, z.ZodTypeAny> = {};
    for (const field of entity.fields) {
      shape[field.name] = ValidationEngine.generateFieldSchema(field);
    }
    return z.object(shape);
  }

  static generateCreateSchema(entity: EntityMetadata): z.ZodEffects<z.ZodObject<Record<string, z.ZodTypeAny>>> {
    const shape: Record<string, z.ZodTypeAny> = {};
    for (const field of entity.fields) {
      if (!field.editable) continue;
      shape[field.name] = ValidationEngine.generateFieldSchema(field);
    }
    return z.object(shape);
  }

  static generateUpdateSchema(entity: EntityMetadata): z.ZodEffects<z.ZodObject<Record<string, z.ZodTypeAny>>> {
    const shape: Record<string, z.ZodTypeAny> = {};
    for (const field of entity.fields) {
      if (!field.editable) continue;
      shape[field.name] = ValidationEngine.generateFieldSchema(field).optional();
    }
    return z.object(shape);
  }
}
