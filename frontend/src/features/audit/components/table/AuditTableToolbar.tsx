import React from 'react';
import { Box, Button, IconButton, Tooltip } from '@mui/material';
import { Refresh, Download, FilterList } from '@mui/icons-material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';

interface AuditTableToolbarProps {
  totalElements: number;
  onToggleFilters: () => void;
  onRefresh: () => void;
  onExport?: () => void;
}

export const AuditTableToolbar: React.FC<AuditTableToolbarProps> = ({
  totalElements,
  onToggleFilters,
  onRefresh,
  onExport,
}) => {
  const { t } = useTranslation();

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', p: 1 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Button
          size="small"
          startIcon={<FilterList />}
          onClick={onToggleFilters}
        >
          {t('audit.filters')}
        </Button>
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
        <Tooltip title={t('audit.pageOf', { current: '?', total: '?', totalElements: String(totalElements) })}>
          <Box component="span" sx={{ typography: 'caption', color: 'text.secondary', mr: 1 }}>
            {totalElements}{' '}{t('audit.statTotal').toLowerCase()}
          </Box>
        </Tooltip>
        {onExport && (
          <IconButton size="small" onClick={onExport}>
            <Download fontSize="small" />
          </IconButton>
        )}
        <IconButton size="small" onClick={onRefresh}>
          <Refresh fontSize="small" />
        </IconButton>
      </Box>
    </Box>
  );
};
