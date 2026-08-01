export type LayoutElement = Tab | Section | Card | Accordion | FieldGroup | FieldRef;

export interface Tab {
  type: 'tab';
  id: string;
  label: string;
  icon?: string;
  sections: Section[];
}

export interface Section {
  type: 'section';
  id: string;
  label?: string;
  columns?: number;
  colSpan?: number;
  elements: LayoutChild[];
}

export interface Card {
  type: 'card';
  id: string;
  label?: string;
  sections: Section[];
}

export interface Accordion {
  type: 'accordion';
  id: string;
  sections: Section[];
}

export interface FieldGroup {
  type: 'group';
  id: string;
  label?: string;
  columns?: number;
  fields: string[];
}

export interface FieldRef {
  type: 'field';
  field: string;
  colSpan?: number;
  width?: string | number;
}

export type LayoutChild = FieldRef | FieldGroup | Section | Card;

export interface LayoutMetadata {
  create?: LayoutElement[];
  update?: LayoutElement[];
  view?: LayoutElement[];
  columns?: number;
  defaultLayout?: 'create' | 'update' | 'view';
}
