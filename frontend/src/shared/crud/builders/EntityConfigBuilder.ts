import type { EntityConfig, CrudPermissions, CrudMessages, CrudDefaultFilters, CrudColumn, CrudFormField } from '../types';
import { ColumnBuilder } from './ColumnBuilder';
import { FormBuilder } from './FormBuilder';

type TranslateFn = (key: string) => string;

export class EntityConfigBuilder<
  TEntity extends { id: number },
  TFilters extends Record<string, unknown> = CrudDefaultFilters,
> {
  private cfg: Partial<EntityConfig<TEntity, TFilters>> & {
    columns: CrudColumn<TEntity>[];
    formFields: CrudFormField[];
  } = {
    domain: '',
    endpoint: '',
    queryKey: [],
    columns: [],
    formFields: [],
    pageSize: 10,
    name: () => '',
    messages: () => ({} as CrudMessages),
  };

  private pluginIds: string[] = [];

  domain(v: string): this {
    this.cfg.domain = v;
    return this;
  }

  endpoint(v: string): this {
    this.cfg.endpoint = v;
    return this;
  }

  queryKey(v: string[]): this {
    this.cfg.queryKey = v;
    return this;
  }

  pageSize(v: number): this {
    this.cfg.pageSize = v;
    return this;
  }

  permissions(v: CrudPermissions): this {
    this.cfg.permissions = v;
    return this;
  }

  name(v: (item: TEntity) => string): this {
    this.cfg.name = v;
    return this;
  }

  messages(v: (t: TranslateFn) => CrudMessages): this {
    this.cfg.messages = v;
    return this;
  }

  buildFilters(v: (
    search: string | undefined,
    active: boolean | undefined | null,
    page: number,
    size: number,
  ) => TFilters): this {
    this.cfg.buildFilters = v;
    return this;
  }

  addColumn(fn: (builder: ColumnBuilder<TEntity>) => ColumnBuilder<TEntity>): this {
    const builder = new ColumnBuilder<TEntity>();
    fn(builder);
    this.cfg.columns.push(builder.build());
    return this;
  }

  addField(fn: (builder: FormBuilder) => FormBuilder): this {
    const builder = new FormBuilder();
    fn(builder);
    this.cfg.formFields.push(builder.build());
    return this;
  }

  use(pluginId: string): this {
    if (!this.pluginIds.includes(pluginId)) {
      this.pluginIds.push(pluginId);
    }
    return this;
  }

  build(): EntityConfig<TEntity, TFilters> {
    return {
      domain: this.cfg.domain ?? '',
      endpoint: this.cfg.endpoint ?? '',
      queryKey: this.cfg.queryKey ?? [],
      columns: this.cfg.columns,
      formFields: this.cfg.formFields,
      permissions: this.cfg.permissions,
      pageSize: this.cfg.pageSize ?? 10,
      name: this.cfg.name ?? ((item: TEntity) => String(item.id)),
      messages: this.cfg.messages ?? (() => ({} as CrudMessages)),
      buildFilters: this.cfg.buildFilters,
      plugins: this.pluginIds.length > 0 ? this.pluginIds : undefined,
    };
  }
}
