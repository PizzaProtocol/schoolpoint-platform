export type EmailChangeStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'CANCELLED'
  | 'EXPIRED';

export interface EmailChangeResponse {
  id: string;
  newEmail: string;
  status: EmailChangeStatus;
  expiresAt: string;
}

export interface EmailChangeRequest {
  newEmail: string;
  currentPassword: string;
}
