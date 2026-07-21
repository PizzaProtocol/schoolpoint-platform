import { useMemo } from 'react';
import { useSystemHealth } from './useSystemHealth';
import type { HealthItem } from '../types/dashboard.types';
import type { HealthStatus as ApiHealthStatus } from '../types/health.types';
import type { HealthStatus } from '../types/dashboard.types';

const API_TO_DASHBOARD_STATUS: Record<ApiHealthStatus, HealthStatus> = {
  UP: 'HEALTHY',
  WARNING: 'DEGRADED',
  DOWN: 'UNAVAILABLE',
};

const COMPONENT_ICON: Record<string, string> = {
  Backend: 'cloud',
  Database: 'storage',
  SMTP: 'mail',
  Storage: 'folder',
  Redis: 'dns',
  'Background Jobs': 'assignment',
};

export function usePlatformHealth() {
  const { data: healthData, isLoading, isError, refetch } = useSystemHealth();

  const items: HealthItem[] | undefined = useMemo(() => {
    if (!healthData?.components) return undefined;
    return healthData.components.map((comp) => ({
      label: comp.component,
      status: API_TO_DASHBOARD_STATUS[comp.status],
      icon: COMPONENT_ICON[comp.component] ?? 'cloud',
      description: undefined,
    }));
  }, [healthData]);

  return { data: items, isLoading, isError, refetch };
}
