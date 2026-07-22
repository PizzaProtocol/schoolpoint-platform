import { useQuery } from '@tanstack/react-query';
import { Box, Typography, useTheme } from '@mui/material';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { auditAnalyticsApi } from '../api/auditAnalytics.api';
import { useTranslation } from '../../../shared/i18n/useTranslation';

interface Props {
  dateFrom?: string;
  dateTo?: string;
}

export const AuditActivityChart: React.FC<Props> = ({ dateFrom, dateTo }) => {
  const { t } = useTranslation();
  const theme = useTheme();
  const { data } = useQuery({
    queryKey: ['auditActivityHour', dateFrom, dateTo],
    queryFn: () => auditAnalyticsApi.getActivityByHour(dateFrom, dateTo),
    placeholderData: (prev) => prev,
  });

  if (!data || data.length === 0) return null;

  const chartData = data.map((d) => ({ hour: `${d.period}:00`, count: d.count }));

  return (
    <Box sx={{ mt: 1, mb: 2 }}>
      <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
        {t('audit.activityByHour' as 'audit.eyebrow')}
      </Typography>
      <ResponsiveContainer width="100%" height={120}>
        <BarChart data={chartData}>
          <XAxis dataKey="hour" tick={{ fontSize: 10 }} interval={2} />
          <YAxis tick={{ fontSize: 10 }} />
          <Tooltip />
          <Bar dataKey="count" fill={theme.palette.primary.main} radius={[2, 2, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </Box>
  );
};
