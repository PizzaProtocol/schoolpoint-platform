import React from 'react';
import { Box, Typography, Chip, Stack } from '@mui/material';
import { AddCircle, RemoveCircle } from '@mui/icons-material';
import { useTranslation } from '../../../../../shared/i18n/useTranslation';

interface PermissionRendererProps {
  details: Record<string, unknown>;
}

export const PermissionRenderer: React.FC<PermissionRendererProps> = ({ details }) => {
  const { t } = useTranslation();
  const added = details.added as string[] | undefined;
  const removed = details.removed as string[] | undefined;

  return (
    <Stack spacing={1}>
      {added && added.length > 0 && (
        <Box>
          <Typography variant="caption" color="success.main" fontWeight={600}>{t('audit.detailAdded')}</Typography>
          <Stack direction="row" spacing={0.5} flexWrap="wrap" sx={{ mt: 0.5 }}>
            {added.map((p) => (
              <Chip key={p} icon={<AddCircle />} label={p} size="small" color="success" variant="outlined" />
            ))}
          </Stack>
        </Box>
      )}
      {removed && removed.length > 0 && (
        <Box>
          <Typography variant="caption" color="error.main" fontWeight={600}>{t('audit.detailRemoved')}</Typography>
          <Stack direction="row" spacing={0.5} flexWrap="wrap" sx={{ mt: 0.5 }}>
            {removed.map((p) => (
              <Chip key={p} icon={<RemoveCircle />} label={p} size="small" color="error" variant="outlined" />
            ))}
          </Stack>
        </Box>
      )}
      {!added && !removed && (
        <Typography variant="body2" color="text.disabled">{t('audit.detailNoChanges')}</Typography>
      )}
    </Stack>
  );
};
