export type AdministratorStatus = 'ACTIVE' | 'SUSPENDED' | 'LOCKED';

export interface AdministratorSummary {
  id: number;
  userId: number;
  firstName: string;
  lastName: string;
  email: string;
  status: AdministratorStatus;
  assignedAt: string;
  lastLogin: string | null;
  assignedBy: string;
}

export interface AdministratorStats {
  total: number;
  active: number;
  locked: number;
  assignedLast30Days: number;
}

export interface AdministratorDetails {
  id: number;
  userId: number;
  firstName: string;
  lastName: string;
  email: string;
  status: AdministratorStatus;
  assignedAt: string;
  lastLogin: string | null;
  lastActivity: string | null;
  roles: string[];
  effectivePermissions: string[];
}

export interface AdministratorAuditEvent {
  id: number;
  type: 'ASSIGNED' | 'REMOVED' | 'LOCKED' | 'UNLOCKED' | 'PERMISSIONS_CHANGED';
  performedBy: string;
  timestamp: string;
  details: string;
}

export interface AdministratorListResponse {
  content: AdministratorSummary[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
}

export interface AdministratorListRequest {
  page?: number;
  size?: number;
  search?: string;
  status?: AdministratorStatus | 'ALL';
}
