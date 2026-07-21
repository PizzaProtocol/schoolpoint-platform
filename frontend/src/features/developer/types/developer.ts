export interface DeveloperSessionStatus {
  enabled: boolean;
  activatedAt?: string;
  expiresAt?: string;
  remainingSeconds: number;
}
