import type { z } from 'zod';
import type { CrudFormField, CrudFormFieldType, CrudDialogMode } from '../types';

export class FormBuilder {
  private field: Partial<CrudFormField> = {};

  name(v: string): this {
    this.field.name = v;
    return this;
  }

  type(v: CrudFormFieldType): this {
    this.field.type = v;
    return this;
  }

  label(v: string): this {
    this.field.labelKey = v;
    return this;
  }

  required(v = true): this {
    this.field.required = v;
    return this;
  }

  schema(v: z.ZodTypeAny): this {
    this.field.schema = v;
    return this;
  }

  defaultValue(v: unknown): this {
    this.field.defaultValue = v;
    return this;
  }

  placeholder(v: string): this {
    this.field.placeholderKey = v;
    return this;
  }

  disabled(v: boolean | ((mode: CrudDialogMode) => boolean)): this {
    this.field.disabled = v;
    return this;
  }

  hidden(v: boolean | ((mode: CrudDialogMode) => boolean)): this {
    this.field.hidden = v;
    return this;
  }

  showIn(...modes: CrudDialogMode[]): this {
    this.field.showIn = modes;
    return this;
  }

  options(v: { value: string | number | boolean; label: string }[]): this {
    this.field.options = v;
    return this;
  }

  multiline(v = true): this {
    this.field.multiline = v;
    return this;
  }

  rows(v: number): this {
    this.field.rows = v;
    return this;
  }

  maxLength(v: number): this {
    this.field.maxLength = v;
    return this;
  }

  min(v: number): this {
    this.field.min = v;
    return this;
  }

  max(v: number): this {
    this.field.max = v;
    return this;
  }

  section(v: string): this {
    this.field.section = v;
    return this;
  }

  build(): CrudFormField {
    return {
      name: this.field.name ?? '',
      type: this.field.type ?? 'text',
      labelKey: this.field.labelKey ?? '',
      required: this.field.required,
      schema: this.field.schema,
      defaultValue: this.field.defaultValue,
      disabled: this.field.disabled,
      hidden: this.field.hidden,
      showIn: this.field.showIn,
      options: this.field.options,
      multiline: this.field.multiline,
      rows: this.field.rows,
      maxLength: this.field.maxLength,
      min: this.field.min,
      max: this.field.max,
      placeholderKey: this.field.placeholderKey,
      section: this.field.section,
    };
  }
}
