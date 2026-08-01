export type RelationType = 'oneToOne' | 'oneToMany' | 'manyToOne' | 'manyToMany' | 'tree' | 'reference' | 'lookup';

export interface RelationMetadata {
  name: string;
  type: RelationType;
  entity: string;
  field: string;
  referenceField?: string;
  inverseField?: string;
  inverseName?: string;
  label?: string;
  required?: boolean;
  lazy?: boolean;
  cascade?: boolean;
  onDelete?: 'cascade' | 'restrict' | 'setNull' | 'none';
  displayField?: string;
  searchable?: boolean;
  filterable?: boolean;
  description?: string;
  plugins?: Record<string, unknown>;
}
