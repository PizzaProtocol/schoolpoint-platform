import {
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Paper, Typography, Chip, Box,
} from '@mui/material';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';
import { EmptyState } from '../../../shared/design-system';
import type { CurriculumInfo } from '../types/GradeSubject';

export type CurriculumEntryStatus = 'PUBLISHED' | 'DRAFT' | 'ARCHIVED' | 'PENDING_APPROVAL';

const STATUS_LABEL_KEY: Record<CurriculumEntryStatus, TranslationKeys> = {
  PUBLISHED: 'education.versionTable.statusPublished' as TranslationKeys,
  DRAFT: 'education.versionTable.statusDraft' as TranslationKeys,
  ARCHIVED: 'education.versionTable.statusArchived' as TranslationKeys,
  PENDING_APPROVAL: 'education.versionTable.statusPendingApproval' as TranslationKeys,
};

const STATUS_COLOR: Record<CurriculumEntryStatus, 'success' | 'warning' | 'default' | 'info'> = {
  PUBLISHED: 'success',
  DRAFT: 'warning',
  ARCHIVED: 'default',
  PENDING_APPROVAL: 'info',
};

const headerCellSx = {
  fontWeight: 700,
  fontSize: '0.75rem',
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
} as const;

interface ColumnConfig {
  key: string;
  label: string;
  align?: 'left' | 'center' | 'right';
  render: (entry: CurriculumInfo, status: CurriculumEntryStatus) => React.ReactNode;
}

interface VersionTableProps {
  entries: CurriculumInfo[];
}

export const VersionTable: React.FC<VersionTableProps> = ({ entries }) => {
  const { t } = useTranslation();

  const columns: ColumnConfig[] = [
    {
      key: 'title',
      label: t('education.versionTable.title' as TranslationKeys),
      render: (entry) => (
        <Typography variant="body2" sx={{ fontWeight: 500 }}>
          {entry.title}
        </Typography>
      ),
    },
    {
      key: 'gradeLevel',
      label: t('education.versionTable.gradeLevel' as TranslationKeys),
      render: (entry) => (
        <Chip label={entry.gradeLevel} size="small" variant="outlined" />
      ),
    },
    {
      key: 'hours',
      label: t('education.versionTable.hours' as TranslationKeys),
      render: (entry) => (
        <Typography variant="body2" color="text.secondary">
          {entry.hours}h
        </Typography>
      ),
    },
    {
      key: 'order',
      label: t('education.versionTable.order' as TranslationKeys),
      render: (entry) => (
        <Typography variant="body2" color="text.secondary">
          {entry.sortOrder}
        </Typography>
      ),
    },
    {
      key: 'status',
      label: t('education.versionTable.status' as TranslationKeys),
      render: (_entry, status) => (
        <Chip
          label={t(STATUS_LABEL_KEY[status])}
          size="small"
          color={STATUS_COLOR[status]}
          variant="outlined"
        />
      ),
    },
  ];

  return (
    <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 1 }}>
      <Table size="small">
        <TableHead>
          <TableRow>
            {columns.map((col) => (
              <TableCell
                key={col.key}
                sx={headerCellSx}
                align={col.align ?? 'left'}
              >
                {col.label}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {entries.map((entry) => {
            const status: CurriculumEntryStatus = 'PUBLISHED';
            return (
              <TableRow key={entry.id}>
                {columns.map((col) => (
                  <TableCell key={col.key} align={col.align ?? 'left'}>
                    {col.render(entry, status)}
                  </TableCell>
                ))}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
};

export const VersionTableEmpty: React.FC = () => {
  const { t } = useTranslation();
  return (
    <Box sx={{ maxWidth: 480, mx: 'auto' }}>
      <EmptyState
        title={t('education.versionTable.empty' as TranslationKeys)}
      />
    </Box>
  );
};
