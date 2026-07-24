export interface TenantContext {
  readonly id: number;
  readonly code: string;
  readonly name: string;
}

export interface SchoolContext {
  readonly id: number;
  readonly name: string;
}

export interface UserContext {
  readonly tenant: TenantContext | null;
  readonly school: SchoolContext | null;
}
