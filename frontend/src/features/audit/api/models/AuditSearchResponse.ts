import type { AuditEventDto } from './AuditEventDto';

export interface AuditSearchResponse {
  content: AuditEventDto[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  first: boolean;
  last: boolean;
}
