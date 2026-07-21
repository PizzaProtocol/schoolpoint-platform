export type SystemHealthStatus = 'HEALTHY' | 'WARNING' | 'CRITICAL';

export interface SystemHealthResponse {
  status: SystemHealthStatus;
  message: string;
  activeSystemAdmins: number;
  requiredSystemAdmins: number;
  recoveryMode: boolean;
}
