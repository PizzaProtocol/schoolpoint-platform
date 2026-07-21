import React from 'react';
import { Card, CardContent, List, ListItem, ListItemText, Skeleton, Typography } from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { useFormatDate } from '../../../shared/hooks/useFormatDate';
import type { RecentActivity } from '../types';

interface RecentActivityPanelProps {
  data: RecentActivity[] | undefined;
  isLoading: boolean;
}

export const RecentActivityPanel: React.FC<RecentActivityPanelProps> = ({ data, isLoading }) => {
  const { t } = useTranslation();
  const formatDate = useFormatDate();

  return (
    <Card variant="outlined" sx={{ borderRadius: 2, height: '100%' }}>
      <CardContent sx={{ p: 2.5, '&:last-child': { pb: 2.5 } }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5, fontSize: '0.9375rem' }}>
          {t('dashboardAdmin.recentActivity')}
        </Typography>
        {isLoading ? (
          <List disablePadding>
            {Array.from({ length: 5 }).map((_, i) => (
              <ListItem key={i} disableGutters sx={{ px: 0, py: 0.5 }}>
                <Skeleton variant="text" width="100%" height={20} />
              </ListItem>
            ))}
          </List>
        ) : (
          <List disablePadding>
            {(data ?? []).slice(0, 10).map((item) => (
              <ListItem key={item.id} disableGutters sx={{ px: 0, py: 0.5 }}>
                <ListItemText
                  primary={
                    <Typography variant="body2" sx={{ fontSize: '0.8125rem' }}>
                      {item.action} — <strong>{item.target}</strong>
                    </Typography>
                  }
                  secondary={
                    <Typography variant="caption" color="text.disabled">
                      {item.initiator} · {formatDate(item.timestamp)}
                    </Typography>
                  }
                  sx={{ my: 0 }}
                />
              </ListItem>
            ))}
            {(!data || data.length === 0) && (
              <ListItem disableGutters>
                <ListItemText
                  primary={
                    <Typography variant="body2" color="text.secondary">
                      {t('dashboardAdmin.noActivity')}
                    </Typography>
                  }
                />
              </ListItem>
            )}
          </List>
        )}
      </CardContent>
    </Card>
  );
};
