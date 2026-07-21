import React from 'react';
import { Card, CardContent, Link, List, ListItem, ListItemText, Typography } from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';

const LINKS = [
  { labelKey: 'dashboardAdmin.apiDocs', href: '/docs/api' },
  { labelKey: 'dashboardAdmin.adminGuide', href: '/docs/admin-guide' },
  { labelKey: 'dashboardAdmin.supportCenter', href: '/support' },
  { labelKey: 'dashboardAdmin.systemLogs', href: '/admin/audit' },
];

export const UsefulLinksPanel: React.FC = () => {
  const { t } = useTranslation();

  return (
    <Card variant="outlined" sx={{ borderRadius: 2 }}>
      <CardContent sx={{ p: 2.5, '&:last-child': { pb: 2.5 } }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1, fontSize: '0.9375rem' }}>
          {t('dashboardAdmin.usefulLinks')}
        </Typography>
        <List disablePadding>
          {LINKS.map((link) => (
            <ListItem key={link.labelKey} disableGutters sx={{ px: 0, py: 0.25 }}>
              <ListItemText
                primary={
                  <Link href={link.href} underline="hover" variant="body2" sx={{ fontWeight: 500, cursor: 'pointer' }}>
                    {t(link.labelKey as 'dashboardAdmin.apiDocs')}
                  </Link>
                }
              />
            </ListItem>
          ))}
        </List>
      </CardContent>
    </Card>
  );
};
