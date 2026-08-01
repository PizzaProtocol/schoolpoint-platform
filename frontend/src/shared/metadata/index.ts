// Core types
export type {
  FieldType,
  FieldMetadata,
  ValidationRules,
  FieldPermissions,
  FieldCondition,
  SelectOption,
} from './core/types/field';

export type {
  RelationType,
  RelationMetadata,
} from './core/types/relation';

export type {
  LayoutElement,
  Tab,
  Section,
  Card,
  Accordion,
  FieldGroup,
  FieldRef,
  LayoutChild,
  LayoutMetadata,
} from './core/types/layout';

export type {
  ActionType,
  ActionLocation,
  ActionMetadata,
} from './core/types/action';

export type {
  ApiConfig,
  SearchConfig,
  SortingConfig,
  PaginationConfig,
  ExportConfig,
  ImportConfig,
  AuditConfig,
  ApprovalConfig,
  EntityPermissions,
  EntityMetadata,
} from './core/types/entity';

export type {
  EntityPluginConfig,
} from './core/types/plugin';

// defineEntity + field builder
export { defineEntity, field, FieldBuilder } from './core/defineEntity';
export type { EntityDefinition } from './core/defineEntity';

// Schema registry
export { schemaRegistry } from './core/schema/SchemaRegistry';

// Event bus
export { crudEventBus } from './events/CrudEventBus';
export type { CrudEvent, CrudEventType } from './events/CrudEventBus';

// Engine
export {
  TypeResolver,
  ValidationEngine,
  MetadataEngine,
  PermissionEngine,
  pluginEngine,
  MetadataProvider,
  useMetadata,
} from './engine';
export type { FieldCategory, PermissionContext } from './engine';

// Registries
export {
  rendererRegistry,
  editorRegistry,
  filterRegistry,
} from './registries';
export type {
  RendererContext,
  RendererDefinition,
  EditorContext,
  EditorDefinition,
  FilterContext,
  FilterDefinition,
} from './registries';

// Adapters
export { toCrudColumns, toCrudFormFields, toCrudConfig } from './adapters';

// Renderers
import './renderers';
export {
  TextRenderer,
  NumberRenderer,
  BooleanRenderer,
  DateRenderer,
  StatusRenderer,
  ReferenceRenderer,
  SelectRenderer,
} from './renderers';

// Editors
import './editors';
export {
  TextEditor,
  NumberEditor,
  SelectEditor,
  SwitchEditor,
  DateEditor,
  AutocompleteEditor,
} from './editors';
