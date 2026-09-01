import React, { useState } from 'react';
import {
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Paper, TablePagination, Skeleton,
} from '@mui/material';
import type { AuditEventDto } from '../../api/models/AuditEventDto';
import type { AuditSearchRequest } from '../../api/models/AuditSearchRequest';
import { AuditTableRow } from './AuditTableRow';
import { AuditTableToolbar } from './AuditTableToolbar';
import { AuditTableFilters } from './AuditTableFilters';
import { AuditTableQuickFilters } from './AuditTableQuickFilters';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { EmptyState } from '../../../../shared/design-system';

interface AuditTableProps {
  events: AuditEventDto[];
  totalElements: number;
  page: number;
  pageSize: number;
  filters: AuditSearchRequest;
  isLoading: boolean;
  isError: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onFiltersChange?: (filters: AuditSearchRequest) => void;
  onRefresh?: () => void;
  onEventClick: (event: AuditEventDto) => void;
  onExport?: () => void;

  showToolbar?: boolean;
  showQuickFilters?: boolean;
  showFilterPanel?: boolean;
}

const COLUMNS = [
  { id: 'severity', labelKey: 'audit.tableSeverity' as const, width: 90 },
  { id: 'category', labelKey: 'audit.tableCategory' as const, width: 130 },
  { id: 'resource', labelKey: 'audit.tableTarget' as const, width: 110 },
  { id: 'event', labelKey: 'audit.tableEvent' as const, width: 180 },
  { id: 'actor', labelKey: 'audit.tableActor' as const, width: 160 },
  { id: 'date', labelKey: 'audit.tableTime' as const, width: 140 },
  { id: 'status', labelKey: '' as const, width: 60 },
  { id: 'actions', labelKey: '' as const, width: 60 },
];

export const AuditTable: React.FC<AuditTableProps> = ({
  events,
  totalElements,
  page,
  pageSize,
  filters,
  isLoading,
  onPageChange,
  onPageSizeChange,
  onFiltersChange = () => {},
  onRefresh = () => {},
  onEventClick,
  onExport,
  showToolbar = true,
  showQuickFilters = true,
  showFilterPanel: showFilterPanelProp,
}) => {
  const { t } = useTranslation();
  const [showFilterPanel, setShowFilterPanel] = useState(false);

  const filterPanelOpen = showFilterPanelProp ?? showFilterPanel;

  return (
    <Paper>
      {showToolbar && (
        <AuditTableToolbar
          totalElements={totalElements}
          onToggleFilters={() => setShowFilterPanel(!filterPanelOpen)}
          onRefresh={onRefresh}
          onExport={onExport}
        />
      )}
      {showQuickFilters && (
        <AuditTableQuickFilters
          currentFilters={filters}
          onFilterChange={onFiltersChange}
        />
      )}
      {filterPanelOpen && (
        <AuditTableFilters
          filters={filters}
          onChange={onFiltersChange}
          onReset={() => onFiltersChange({})}
        />
      )}
      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow>
              {COLUMNS.map((col) => (
                <TableCell key={col.id} sx={{ width: col.width, fontWeight: 600 }}>
                  {col.labelKey ? t(col.labelKey) : ''}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {isLoading
              ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    {COLUMNS.map((col) => (
                      <TableCell key={col.id}>
                        <Skeleton variant="text" width={col.width * 0.7} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              : events.length === 0
              ? (
                  <TableRow>
                    <TableCell colSpan={COLUMNS.length} sx={{ py: 6 }}>
                      <EmptyState title={t('audit.emptyTitle')} description={t('audit.emptyDesc')} />
                    </TableCell>
                  </TableRow>
                )
              : events.map((event) => (
                  <AuditTableRow key={event.id} event={event} onClick={onEventClick} />
                ))}
          </TableBody>
        </Table>
      </TableContainer>
      <TablePagination
        component="div"
        count={totalElements}
        page={page - 1}
        onPageChange={(_, newPage) => onPageChange(newPage + 1)}
        rowsPerPage={pageSize}
        onRowsPerPageChange={(e) => onPageSizeChange(parseInt(e.target.value, 10))}
        rowsPerPageOptions={[10, 20, 25, 50]}
        labelRowsPerPage={t('common.rowsPerPage' as Parameters<typeof t>[0])}
      />
    </Paper>
  );
};
