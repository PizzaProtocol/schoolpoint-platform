import React from 'react';
import { Box, Card, CardContent, Stack, Typography } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { usePermissions } from '../../../auth/permissions/usePermissions';
import { getVisibleActions } from '../services/quick-action-visibility.service';
import { QuickActionGroup } from '../config/quick-actions.types';
import { QuickActionIconResolver } from './QuickActionIcon';

export const QuickActionsPanel: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();

  const actions = getVisibleActions(hasPermission, { groups: [QuickActionGroup.CONTENT_ADMIN] });

  if (actions.length === 0) return null;

  return (
    <Card variant="outlined" sx={{ borderRadius: 2, height: '100%' }}>
      <CardContent sx={{ p: 2.5, '&:last-child': { pb: 2.5 } }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 2, fontSize: '0.9375rem' }}>
          {t('dashboardAdmin.quickActions')}
        </Typography>
        <Stack spacing={1}>
          {actions.map((action) => (
            <Box
              key={action.id}
              onClick={() => navigate(action.path)}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1.5,
                p: 1.5,
                borderRadius: 2,
                cursor: 'pointer',
                transition: 'all 0.2s',
                '&:hover': { backgroundColor: 'action.hover' },
              }}
            >
              <Box sx={{ color: 'primary.main', lineHeight: 0, display: 'flex' }}>
                <QuickActionIconResolver iconKey={action.iconKey} />
              </Box>
              <Typography variant="body2" sx={{ fontWeight: 500 }}>
                {t(action.labelKey as 'dashboardAdmin.addSubject')}
              </Typography>
            </Box>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
};
