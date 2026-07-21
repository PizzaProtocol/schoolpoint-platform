export type RecoveryActionType =
  | 'PASSWORD_RESET'
  | 'PASSWORD_RESET_EMAIL'
  | 'ACCOUNT_UNLOCK';

export type OperationType = 'password-reset' | 'send-reset-link' | 'unlock';
export type PasswordCreationMode = 'AUTO' | 'MANUAL';

export interface BulkPasswordResetRequest {
  mode: PasswordCreationMode;
  userIds: number[];
  newPassword?: string;
}

export interface BulkPasswordResetItem {
  userId: number;
  username: string;
  temporaryPassword: string;
}

export interface BulkPasswordResetResponse {
  results: BulkPasswordResetItem[];
}

export interface BulkUnlockRequest {
  userIds: number[];
}

export interface SendResetLinksRequest {
  userIds: number[];
}

export interface SendResetLinksResponse {
  sent: number;
  skipped: { userId: number; username: string; reason: string }[];
}

export interface RecoveryHistoryItem {
  id: number;
  eventType: string;
  result: string;
  actorId: number | null;
  actorUsername: string | null;
  targetType: string | null;
  targetId: string | null;
  targetName: string | null;
  details: string | null;
  correlationId: string | null;
  createdAt: string | null;
}

export interface RecoveryHistoryResponse {
  content: RecoveryHistoryItem[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  empty: boolean;
}
