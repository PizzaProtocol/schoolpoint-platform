import type React from 'react';
import type { CrudAction, CrudActionContext } from '../types';

export class ActionBuilder {
  private act: Partial<CrudAction> = {};

  id(v: string): this {
    this.act.id = v;
    return this;
  }

  label(v: string): this {
    this.act.labelKey = v;
    return this;
  }

  icon(v: React.ReactNode): this {
    this.act.icon = v;
    return this;
  }

  color(v: 'primary' | 'error' | 'warning' | 'info' | 'success'): this {
    this.act.color = v;
    return this;
  }

  permission(v: string): this {
    this.act.permission = v;
    return this;
  }

  onClick(v: (context: CrudActionContext) => void): this {
    this.act.onClick = v;
    return this;
  }

  confirm(titleKey: string, messageKey: string, confirmLabelKey: string): this {
    this.act.confirm = { titleKey, messageKey, confirmLabelKey };
    return this;
  }

  build(): CrudAction {
    return {
      id: this.act.id ?? '',
      labelKey: this.act.labelKey ?? '',
      icon: this.act.icon,
      color: this.act.color,
      permission: this.act.permission,
      onClick: this.act.onClick ?? (() => {}),
      confirm: this.act.confirm,
    };
  }
}
