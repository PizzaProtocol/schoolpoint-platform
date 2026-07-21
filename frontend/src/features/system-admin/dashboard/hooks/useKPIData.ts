import { useMemo } from 'react';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useDashboardStatistics } from './useDashboardStatistics';
import type { KPIData } from '../types/dashboard.types';

function formatNumber(n: number): string {
  return n.toLocaleString();
}

export function useKPIData() {
  const { t } = useTranslation();
  const { data: stats, isLoading, isError, refetch } = useDashboardStatistics();

  const kpi: KPIData[] | undefined = useMemo(() => {
    if (!stats) return undefined;
    return [
      {
        label: t('systemAdminDashboard.totalUsers'),
        value: formatNumber(stats.totalUsers),
        hint: '',
        icon: '',
      },
      {
        label: t('systemAdminDashboard.activeUsers'),
        value: formatNumber(stats.activeUsers),
        hint: '',
        icon: '',
      },
      {
        label: t('systemAdminDashboard.totalSchools'),
        value: formatNumber(stats.totalSchools),
        hint: '',
        icon: '',
      },
      {
        label: t('systemAdminDashboard.totalTeachers'),
        value: formatNumber(stats.totalTeachers),
        hint: '',
        icon: '',
      },
      {
        label: t('systemAdminDashboard.totalStudents'),
        value: formatNumber(stats.totalStudents),
        hint: '',
        icon: '',
      },
      {
        label: t('systemAdminDashboard.totalParents'),
        value: formatNumber(stats.totalParents),
        hint: '',
        icon: '',
      },
    ];
  }, [stats, t]);

  return { data: kpi, isLoading, isError, refetch };
}
