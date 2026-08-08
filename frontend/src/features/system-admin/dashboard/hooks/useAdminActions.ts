import { useQuery } from '@tanstack/react-query';
import { auditAnalyticsApi } from '../../../audit/api/auditAnalytics.api';

export function useAdminActions(from?: string, to?: string) {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['adminActions', from, to],
    queryFn: () => auditAnalyticsApi.getDashboard(from, to),
  });

  const stats = data?.statistics;

  return {
    data: stats
      ? [
          {
            id: '1',
            adminName: 'Total Events',
            action: String(stats.total),
            target: 'audit',
            timestamp: '',
          },
          {
            id: '2',
            adminName: 'Successful',
            action: String(stats.success),
            target: 'audit',
            timestamp: '',
          },
          {
            id: '3',
            adminName: 'Failed',
            action: String(stats.failure + stats.warning),
            target: 'audit',
            timestamp: '',
          },
          {
            id: '4',
            adminName: 'Auth Events',
            action: String(stats.authentication),
            target: 'audit',
            timestamp: '',
          },
        ]
      : undefined,
    dashboard: data
      ? {
          topActors: data.topActors,
          topErrors: data.topErrors,
          activityByHour: data.activityByHour,
          activityByDay: data.activityByDay,
        }
      : undefined,
    isLoading,
    isError,
    refetch,
  };
}
