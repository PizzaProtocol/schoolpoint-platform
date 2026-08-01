import React from 'react';
import {
  Box, Checkbox, IconButton, Pagination, Skeleton, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Tooltip,
} from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import type { CrudColumn } from '../types';

interface RowAction<TEntity> {
  icon: React.ReactNode;
  tooltipKey: string;
  onClick: (item: TEntity) => void;
  visible?: boolean;
}

interface EntityTableProps<TEntity extends { id: number }> {
  items: TEntity[] | undefined;
  columns: CrudColumn<TEntity>[];
  isLoading: boolean;
  totalPages: number;
  currentPage: number;
  onPageChange: (page: number) => void;
  actions?: RowAction<TEntity>[];
  nameKey: string;

  selection?: Set<number>;
  isAllSelected?: boolean;
  onToggleSelection?: (id: number) => void;
  onToggleSelectAll?: () => void;
}

export function EntityTable<TEntity extends { id: number }>({
  items, columns, isLoading, totalPages, currentPage,
  onPageChange, actions, nameKey,
  selection, isAllSelected, onToggleSelection, onToggleSelectAll,
}: EntityTableProps<TEntity>) {
  const { t } = useTranslation();
  const hasSelection = selection !== undefined;
  const visibleActions = actions?.filter((a) => a.visible !== false) ?? [];

  if (isLoading) {
    return (
      <Box sx={{ p: 2 }}>
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} variant="rounded" height={48} sx={{ mb: 1, borderRadius: 1 }} />
        ))}
      </Box>
    );
  }

  return (
    <Box>
      <TableContainer>
        <Table>
          <TableHead>
            <TableRow>
              {hasSelection && (
                <TableCell padding="checkbox" sx={{ minWidth: 48 }}>
                  <Checkbox
                    checked={isAllSelected ?? false}
                    indeterminate={items ? (selection?.size ?? 0) > 0 && !isAllSelected : false}
                    onChange={onToggleSelectAll}
                  />
                </TableCell>
              )}
              {columns.map((col) => (
                <TableCell
                  key={col.id}
                  sx={{
                    fontWeight: 700,
                    fontSize: '0.75rem',
                    textTransform: 'uppercase',
                    minWidth: col.width ?? (col.id === 'actions' ? 130 : 200),
                  }}
                >
                  {t(`${nameKey}.${col.headerKey}`)}
                </TableCell>
              ))}
              {visibleActions.length > 0 && (
                <TableCell
                  sx={{
                    fontWeight: 700,
                    fontSize: '0.75rem',
                    textTransform: 'uppercase',
                    minWidth: 130,
                  }}
                >
                  {t(`${nameKey}.colActions`)}
                </TableCell>
              )}
            </TableRow>
          </TableHead>
          <TableBody>
            {items?.map((item) => (
              <TableRow key={item.id} hover selected={selection?.has(item.id) ?? false}>
                {hasSelection && (
                  <TableCell padding="checkbox">
                    <Checkbox
                      checked={selection?.has(item.id) ?? false}
                      onChange={() => onToggleSelection?.(item.id)}
                    />
                  </TableCell>
                )}
                {columns.map((col) => (
                  <TableCell key={col.id}>
                    {col.accessor(item)}
                  </TableCell>
                ))}
                {visibleActions.length > 0 && (
                  <TableCell>
                    <Box sx={{ display: 'flex', gap: 0.25 }}>
                      {visibleActions.map((action, idx) => (
                        <Tooltip key={idx} title={t(action.tooltipKey)}>
                          <IconButton size="small" onClick={() => action.onClick(item)}>
                            {action.icon}
                          </IconButton>
                        </Tooltip>
                      ))}
                    </Box>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      {totalPages > 1 && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
          <Pagination
            count={totalPages}
            page={currentPage}
            onChange={(_, page) => onPageChange(page)}
            color="primary"
            shape="rounded"
            size="small"
          />
        </Box>
      )}
    </Box>
  );
}
