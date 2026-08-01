import type { EntityMetadata } from './types/entity';
import type { FieldMetadata, FieldType, ValidationRules, SelectOption, FieldPermissions, FieldCondition } from './types/field';
import type { RelationMetadata } from './types/relation';
import type { LayoutMetadata } from './types/layout';
import type { ActionMetadata } from './types/action';
import type { EntityMessages } from './types/messages';

export function defineEntity(config: EntityDefinition): EntityMetadata {
  return {
    name: config.name,
    displayName: config.displayName,
    pluralName: config.pluralName,
    icon: config.icon,
    description: config.description,
    tags: config.tags,
    api: config.api,
    fields: config.fields,
    relations: config.relations,
    layout: config.layout,
    actions: config.actions,
    permissions: config.permissions,
    search: config.search ?? { enabled: false },
    sorting: config.sorting ?? { enabled: false },
    pagination: config.pagination,
    export: config.export ?? { enabled: false },
    import: config.import ?? { enabled: false },
    audit: config.audit ?? { enabled: false },
    approval: config.approval ?? { enabled: false },
    plugins: config.plugins,
    pluginConfigs: config.pluginConfigs,
    documentation: config.documentation,
  };
}

export interface EntityDefinition {
  name: string;
  displayName: string;
  pluralName: string;
  icon?: string;
  description?: string;
  tags?: string[];
  api: {
    endpoint: string;
    queryKey?: string[];
    methods?: {
      list?: string;
      getById?: string;
      create?: string;
      update?: string;
      patch?: string;
      delete?: string;
    };
  };
  fields: FieldMetadata[];
  relations?: RelationMetadata[];
  layout?: LayoutMetadata;
  actions?: ActionMetadata[];
  permissions?: {
    view?: string;
    create?: string;
    update?: string;
    delete?: string;
  };
  search?: {
    enabled?: boolean;
    fields?: string[];
    placeholder?: string;
    minLength?: number;
    debounceMs?: number;
    mode?: 'client' | 'server';
  };
  sorting?: {
    enabled?: boolean;
    defaultField?: string;
    defaultDirection?: 'asc' | 'desc';
    serverSide?: boolean;
  };
  pagination?: {
    enabled?: boolean;
    defaultPageSize?: number;
    pageSizeOptions?: number[];
    serverSide?: boolean;
  };
  export?: {
    enabled?: boolean;
    formats?: ('csv' | 'xlsx' | 'pdf')[];
    maxRows?: number;
  };
  import?: {
    enabled?: boolean;
    formats?: ('csv' | 'xlsx')[];
    maxFileSize?: number;
    template?: boolean;
  };
  audit?: {
    enabled?: boolean;
    fields?: string[];
    events?: ('create' | 'update' | 'delete' | 'view')[];
  };
  approval?: {
    enabled?: boolean;
    workflow?: string;
    requiredFor?: ('create' | 'update' | 'delete')[];
  };
  plugins?: string[];
  pluginConfigs?: Record<string, Record<string, unknown>>;
  documentation?: {
    description?: string;
    examples?: Record<string, unknown>[];
    notes?: string;
  };
  messages?: EntityMessages;
}

export function field(id: string): FieldBuilder {
  return new FieldBuilder(id);
}

export class FieldBuilder {
  private data: Partial<FieldMetadata>;

  constructor(id: string) {
    this.data = { id, name: id };
  }

  name(name: string): this {
    this.data.name = name;
    return this;
  }

  type(type: FieldType): this {
    this.data.type = type;
    return this;
  }

  label(label: string): this {
    this.data.label = label;
    return this;
  }

  description(description: string): this {
    this.data.description = description;
    return this;
  }

  placeholder(placeholder: string): this {
    this.data.placeholder = placeholder;
    return this;
  }

  defaultValue(value: unknown): this {
    this.data.defaultValue = value;
    return this;
  }

  nullable(): this {
    this.data.nullable = true;
    return this;
  }

  required(): this {
    this.data.required = true;
    return this;
  }

  unique(): this {
    this.data.unique = true;
    return this;
  }

  searchable(): this {
    this.data.searchable = true;
    return this;
  }

  sortable(): this {
    this.data.sortable = true;
    return this;
  }

  filterable(): this {
    this.data.filterable = true;
    return this;
  }

  editable(editable: boolean): this {
    this.data.editable = editable;
    return this;
  }

  visible(visible: boolean): this {
    this.data.visible = visible;
    return this;
  }

  readonly(): this {
    this.data.readonly = true;
    return this;
  }

  hidden(hidden: boolean | ((mode: string) => boolean)): this {
    this.data.hidden = hidden as never;
    return this;
  }

  width(width: string | number): this {
    this.data.width = width;
    return this;
  }

  group(group: string): this {
    this.data.group = group;
    return this;
  }

  tab(tab: string): this {
    this.data.tab = tab;
    return this;
  }

  section(section: string): this {
    this.data.section = section;
    return this;
  }

  order(order: number): this {
    this.data.order = order;
    return this;
  }

  validation(validation: ValidationRules): this {
    this.data.validation = validation;
    return this;
  }

  permissions(permissions: FieldPermissions): this {
    this.data.permissions = permissions;
    return this;
  }

  conditions(conditions: FieldCondition[]): this {
    this.data.conditions = conditions;
    return this;
  }

  renderer(renderer: string): this {
    this.data.renderer = renderer;
    return this;
  }

  editor(editor: string): this {
    this.data.editor = editor;
    return this;
  }

  options(options: SelectOption[]): this {
    this.data.options = options;
    return this;
  }

  relation(relation: string): this {
    this.data.relation = relation;
    return this;
  }

  referenceEntity(entity: string): this {
    this.data.referenceEntity = entity;
    this.data.type = 'reference';
    return this;
  }

  referenceField(field: string): this {
    this.data.referenceField = field;
    return this;
  }

  maxLength(max: number): this {
    this.data.maxLength = max;
    return this;
  }

  minLength(min: number): this {
    this.data.minLength = min;
    return this;
  }

  multiline(): this {
    this.data.multiline = true;
    this.data.type = 'textarea';
    return this;
  }

  rows(rows: number): this {
    this.data.rows = rows;
    return this;
  }

  min(min: number): this {
    this.data.min = min;
    return this;
  }

  max(max: number): this {
    this.data.max = max;
    return this;
  }

  decimal(places: number): this {
    this.data.decimal = places;
    return this;
  }

  prefix(p: string): this {
    this.data.prefix = p;
    return this;
  }

  suffix(s: string): this {
    this.data.suffix = s;
    return this;
  }

  accept(accept: string): this {
    this.data.accept = accept;
    return this;
  }

  plugins(plugins: Record<string, unknown>): this {
    this.data.plugins = plugins;
    return this;
  }

  build(): FieldMetadata {
    if (!this.data.type) {
      this.data.type = 'text';
    }
    if (!this.data.label) {
      this.data.label = this.data.name
        ? this.data.name.charAt(0).toUpperCase() + this.data.name.slice(1).replace(/([A-Z])/g, ' $1').trim()
        : this.data.id;
    }
    return this.data as FieldMetadata;
  }
}
