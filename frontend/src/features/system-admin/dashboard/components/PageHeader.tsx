import React, { useState, useEffect } from 'react';
import { Box, Typography, Button } from '@mui/material';
import { motion } from 'framer-motion';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { TranslationKeys } from '../../../../shared/i18n/useTranslation';
import { tokens } from '../../../../shared/design-system/tokens';
import { MaterialSymbol } from '../../../../shared/design-system/components/MaterialSymbol';
import type { MaterialSymbolName } from '../../../../shared/design-system/components/MaterialSymbol';
import { useSystemHealth } from '../hooks/useSystemHealth';

const R = { chip: '6px', inner: 2 };

interface PageHeaderProps {
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

export const PageHeader: React.FC<PageHeaderProps> = ({ onRefresh, isRefreshing }) => {
  const { t } = useTranslation();
  const { data: systemHealth } = useSystemHealth();

  const allUp = systemHealth?.components?.every((c) => c.status === 'UP') ?? true;
  const healthLabel = allUp ? 'Healthy' : 'Warning';
  const healthColor = allUp ? '#22C55E' : '#F59E0B';

  const [secondsAgo, setSecondsAgo] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSecondsAgo((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <Box
      component={motion.div}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: tokens.motion.base / 1000, ease: 'easeOut' }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: { xs: 'flex-start', sm: 'center' },
          justifyContent: 'space-between',
          flexDirection: { xs: 'column', sm: 'row' },
          gap: { xs: 1.5, sm: 0 },
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography
            variant="overline"
            sx={{
              color: 'text.secondary',
              letterSpacing: '0.1em',
              fontWeight: 600,
              display: 'block',
              mb: 0,
              textTransform: 'uppercase',
              fontSize: { xs: 11, sm: 12 },
            }}
          >
            {t('systemAdminDashboard.pageEyebrow' as TranslationKeys)}
          </Typography>
          <Typography
            variant="h2"
            sx={{
              mb: 0,
              fontSize: { xs: tokens.font.h3, sm: tokens.font.h2, md: '28px' },
              fontWeight: 700,
              lineHeight: 1.15,
              letterSpacing: '-0.02em',
            }}
          >
            {t('systemAdminDashboard.pageTitle' as TranslationKeys)}
          </Typography>
          <Typography
            variant="body1"
            color="text.secondary"
            sx={{
              fontSize: { xs: tokens.font.bodySmall, sm: tokens.font.bodyLarge },
              maxWidth: 600,
              mt: 0.5,
            }}
          >
            {t('systemAdminDashboard.pageSubtitle' as TranslationKeys)}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, flexShrink: 0 }}>
          <Button
            variant="outlined"
            color="inherit"
            size="small"
            startIcon={<MaterialSymbol name="refresh" size={16} />}
            onClick={onRefresh}
            disabled={isRefreshing}
            sx={{
              color: 'text.secondary',
              borderColor: 'divider',
              borderRadius: R.inner,
              '&:hover': { borderColor: 'text.primary', color: 'text.primary' },
            }}
          >
            Refresh
          </Button>
          <Button
            variant="outlined"
            color="inherit"
            size="small"
            startIcon={<MaterialSymbol name="download" size={16} />}
            sx={{
              color: 'text.secondary',
              borderColor: 'divider',
              borderRadius: R.inner,
              '&:hover': { borderColor: 'text.primary', color: 'text.primary' },
            }}
          >
            Export
          </Button>
        </Box>
      </Box>

      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1.5,
          flexWrap: 'wrap',
          mt: 2,
          pt: 2,
          borderTop: '1px solid',
          borderColor: 'divider',
        }}
      >
        <InfoChip icon="admin_panel_settings" label="Production" />
        <InfoChip icon="check_circle" label={healthLabel} color={healthColor} />
        <InfoChip icon="schedule" label="99.97% uptime" />
        <InfoChip icon="sync" label={`${secondsAgo}s ago`} />
        <InfoChip icon="badge" label="v2.14.3" variant="faded" />
      </Box>
    </Box>
  );
};

function InfoChip({
  icon,
  label,
  color,
  variant = 'default',
}: {
  icon: string;
  label: string;
  color?: string;
  variant?: 'default' | 'faded';
}) {
  return (
    <Box
      component={motion.div}
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.75,
        px: 1.25,
        py: 0.5,
        borderRadius: R.chip,
        bgcolor: variant === 'faded' ? 'transparent' : 'action.hover',
        opacity: variant === 'faded' ? 0.6 : 1,
      }}
    >
      <MaterialSymbol name={icon as MaterialSymbolName} size={13} />
      <Typography
        variant="caption"
        sx={{
          fontWeight: 500,
          fontSize: 11,
          color: color ?? 'text.secondary',
          whiteSpace: 'nowrap',
        }}
      >
        {label}
      </Typography>
    </Box>
  );
}
