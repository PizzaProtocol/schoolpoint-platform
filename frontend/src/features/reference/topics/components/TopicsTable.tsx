import React from 'react';
import { IconButton, Paper, Table, TableBody, TableCell, TableHead, TableRow, Tooltip, Typography } from '@mui/material';
import { Edit as EditIcon, Delete as DeleteIcon } from '@mui/icons-material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { TopicResponse } from '../types/topics.types';

interface TopicsTableProps {
  topics: TopicResponse[];
  loading: boolean;
  onEdit: (topic: TopicResponse) => void;
  onDelete: (topic: TopicResponse) => void;
}

export const TopicsTable: React.FC<TopicsTableProps> = ({
  topics, loading, onEdit, onDelete,
}) => {
  const { t } = useTranslation();

  if (loading) {
    return (
      <Paper variant="outlined" sx={{ p: 4, borderRadius: 2, textAlign: 'center' }}>
        <Typography color="text.secondary">{t('common.loading')}</Typography>
      </Paper>
    );
  }

  if (topics.length === 0) {
    return (
      <Paper variant="outlined" sx={{ p: 4, borderRadius: 2, textAlign: 'center' }}>
        <Typography color="text.secondary">{t('topics.empty')}</Typography>
      </Paper>
    );
  }

  return (
    <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
      <Table>
        <TableHead>
          <TableRow>
            <TableCell sx={{ fontWeight: 700, width: 50 }} align="center">№</TableCell>
            <TableCell sx={{ fontWeight: 700 }}>{t('topics.colTitle')}</TableCell>
            <TableCell sx={{ fontWeight: 700 }}>{t('topics.colCode')}</TableCell>
            <TableCell sx={{ fontWeight: 700 }}>{t('topics.colDescription')}</TableCell>
            <TableCell sx={{ fontWeight: 700, minWidth: 120 }} align="right">{t('topics.colActions')}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {topics.map((topic, idx) => (
            <TableRow key={topic.id} hover>
              <TableCell align="center">
                <Typography variant="body2" sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                  {idx + 1}
                </Typography>
              </TableCell>
              <TableCell><Typography sx={{ fontWeight: 600 }}>{topic.title}</Typography></TableCell>
              <TableCell><Typography variant="body2" color="text.secondary">{topic.code || '—'}</Typography></TableCell>
              <TableCell><Typography variant="body2" color="text.secondary" noWrap sx={{ maxWidth: 200 }}>{topic.description ?? '—'}</Typography></TableCell>
              <TableCell align="right">
                <Tooltip title={t('common.edit')}>
                  <IconButton size="small" onClick={() => onEdit(topic)}><EditIcon fontSize="small" /></IconButton>
                </Tooltip>
                <Tooltip title={t('common.delete')}>
                  <IconButton size="small" onClick={() => onDelete(topic)}><DeleteIcon fontSize="small" /></IconButton>
                </Tooltip>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Paper>
  );
};
