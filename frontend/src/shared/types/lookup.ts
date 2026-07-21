export interface NamedLookup {
  id: number;
  name: string;
}

export interface LookupItem extends NamedLookup {
  code?: string;
}
