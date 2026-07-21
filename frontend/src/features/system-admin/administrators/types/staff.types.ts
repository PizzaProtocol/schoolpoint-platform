/**
 * TODO: Sync with backend UserStatus enum.
 * Backend StaffController returns UserListItemResponse.status
 * which uses UserStatus: ACTIVE | PENDING_EMAIL_VERIFICATION | BLOCKED | DELETED.
 * Current values (SUSPENDED, LOCKED) are legacy and don't match.
 * Blocked by: StaffTable, StaffFilters, StaffStatsCards, OperationWizard
 * all reference this type. Requires coordinated refactor of those components.
 */
export type StaffStatus = 'ACTIVE' | 'SUSPENDED' | 'LOCKED';

export interface StaffSummary {
  id: number;
  username: string;
  displayName?: string;
  email?: string | null;
  role: string;
  status: StaffStatus;
  createdAt: string;
  lastLoginAt?: string | null;
  passwordChangeRequired?: boolean;
}

export interface StaffStats {
  total?: number;
  active?: number;
  locked?: number;
  assignedLast30Days?: number;
  systemAdmins?: number;
  administrators?: number;
  contentManagers?: number;
  passwordChangeRequired?: number;
  awaitingActivation?: number;
}

export interface StaffListResponse {
  content: StaffSummary[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
}

export interface StaffListRequest {
  page?: number;
  size?: number;
  search?: string;
  status?: StaffStatus | 'ALL';
}

export interface ResetPasswordResponse {
  userId: number;
  username: string;
  passwordChangeRequired: boolean;
}

export interface StaffDetails {
  id: number;
  userId: number;
  firstName: string;
  lastName: string;
  email: string;
  status: StaffStatus;
  assignedAt: string;
  lastLogin: string | null;
  lastActivity: string | null;
  roles: string[];
  effectivePermissions: string[];
}

export interface StaffAuditEvent {
  id: number;
  eventType: string;
  actor: string;
  timestamp: string;
  details: string;
}
