import type { FieldMetadata } from '../core/types/field';
import type { CrudDialogMode } from '../../crud/types';

export interface PermissionContext {
  userPermissions: string[];
  entityData: Record<string, unknown>;
  mode: CrudDialogMode;
}

export class PermissionEngine {
  static canViewField(field: FieldMetadata, ctx: PermissionContext): boolean {
    if (field.visible === false) return false;
    if (field.hidden !== undefined) {
      if (typeof field.hidden === 'function') {
        if (field.hidden(ctx.mode)) return false;
      } else if (field.hidden) {
        return false;
      }
    }
    if (field.permissions?.view && !ctx.userPermissions.includes(field.permissions.view)) {
      return false;
    }
    if (field.conditions && !PermissionEngine.evaluateConditions(field.conditions, ctx.entityData)) {
      return false;
    }
    return true;
  }

  static canEditField(field: FieldMetadata, ctx: PermissionContext): boolean {
    if (field.readonly) return false;
    if (field.editable === false) return false;
    if (ctx.mode === 'view') return false;
    if (field.permissions?.edit && !ctx.userPermissions.includes(field.permissions.edit)) {
      return false;
    }
    if (field.conditions && !PermissionEngine.evaluateConditions(field.conditions, ctx.entityData)) {
      return false;
    }
    return true;
  }

  static isFieldRequired(field: FieldMetadata, ctx: PermissionContext): boolean {
    if (field.required) return true;
    if (field.permissions?.requiredIf) {
      return ctx.userPermissions.includes(field.permissions.requiredIf);
    }
    return false;
  }

  static isFieldReadonly(field: FieldMetadata, ctx: PermissionContext): boolean {
    if (field.readonly) return true;
    if (field.permissions?.readonlyIf) {
      return ctx.userPermissions.includes(field.permissions.readonlyIf);
    }
    return false;
  }

  static isFieldDisabled(field: FieldMetadata, ctx: PermissionContext): boolean {
    if (field.permissions?.disabledIf) {
      return ctx.userPermissions.includes(field.permissions.disabledIf);
    }
    return false;
  }

  private static evaluateConditions(conditions: { field: string; operator: string; value: unknown }[], data: Record<string, unknown>): boolean {
    return conditions.every((cond) => {
      const actualValue = data[cond.field];
      switch (cond.operator) {
        case 'eq': return actualValue === cond.value;
        case 'neq': return actualValue !== cond.value;
        case 'gt': return Number(actualValue) > Number(cond.value);
        case 'gte': return Number(actualValue) >= Number(cond.value);
        case 'lt': return Number(actualValue) < Number(cond.value);
        case 'lte': return Number(actualValue) <= Number(cond.value);
        case 'in': return Array.isArray(cond.value) && cond.value.includes(actualValue);
        case 'nin': return Array.isArray(cond.value) && !cond.value.includes(actualValue);
        case 'empty': return !actualValue;
        case 'notEmpty': return !!actualValue;
        default: return true;
      }
    });
  }
}
