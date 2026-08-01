import type { CrudFormField, CrudFormFieldType } from '../../crud/types/config';
import type { FieldMetadata } from '../core/types/field';
import type { CrudDialogMode } from '../../crud/types';
import { ValidationEngine } from '../engine/ValidationEngine';

const FIELD_TYPE_MAP: Record<string, CrudFormFieldType> = {
  text: 'text',
  textarea: 'textarea',
  email: 'text',
  phone: 'text',
  url: 'text',
  password: 'text',
  markdown: 'textarea',
  richtext: 'textarea',
  number: 'number',
  decimal: 'number',
  currency: 'number',
  boolean: 'switch',
  date: 'date',
  datetime: 'date',
  time: 'date',
  select: 'select',
  multiselect: 'select',
  status: 'select',
  autocomplete: 'autocomplete',
  reference: 'autocomplete',
};

export function toCrudFormFields(fields: FieldMetadata[]): CrudFormField[] {
  return fields
    .filter((f) => f.editable !== false)
    .map((field) => {
      const defaultType = FIELD_TYPE_MAP[field.type] ?? 'text';
      const schema = ValidationEngine.generateFieldSchema(field);

      return {
        name: field.name,
        type: defaultType as CrudFormFieldType,
        labelKey: field.label,
        required: field.required ?? false,
        schema,
        defaultValue: field.defaultValue,
        disabled: field.readonly ? (mode: CrudDialogMode) => mode === 'edit' || mode === 'view' : undefined,
        hidden: (field.hidden !== undefined && typeof field.hidden === 'function')
          ? (field.hidden as (mode: CrudDialogMode) => boolean)
          : field.hidden !== undefined
            ? Boolean(field.hidden)
            : undefined,
        options: field.options,
        multiline: field.multiline,
        rows: field.rows,
        maxLength: field.maxLength,
        min: field.min,
        max: field.max,
        placeholderKey: field.placeholder,
        section: field.section,
      } as CrudFormField;
    });
}
