import type { AuditStatisticsDto } from './AuditStatisticsDto';

export interface TopActorDto {
  actorId: number | null;
  actorUsername: string | null;
  count: number;
}

export interface TopErrorDto {
  reason: string;
  count: number;
}

export interface ActivityByTimeDto {
  period: string;
  count: number;
}

export interface AuditDashboardDto {
  statistics: AuditStatisticsDto;
  topActors: TopActorDto[];
  topErrors: TopErrorDto[];
  activityByHour: ActivityByTimeDto[];
  activityByDay: ActivityByTimeDto[];
}
