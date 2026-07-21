import React from 'react';
import { Chip, IconButton, Paper, Table, TableBody, TableCell, TableHead, TableRow, Tooltip, Typography } from '@mui/material';
import {
  Edit as EditIcon,
  ArrowUpward as MoveUpIcon,
  ArrowDownward as MoveDownIcon,
  ToggleOn as ToggleOnIcon,
  ToggleOffOutlined as ToggleOffIcon,
} from '@mui/icons-material';
import type { CurriculumTopic } from '../types/topics.types';

interface TopicsTableProps {
  topics: CurriculumTopic[];
  loading: boolean;
  onEdit: (topic: CurriculumTopic) => void;
  onActivate: (topic: CurriculumTopic) => void;
  onDeactivate: (topic: CurriculumTopic) => void;
  onMoveUp: (topic: CurriculumTopic) => void;
  onMoveDown: (topic: CurriculumTopic) => void;
}

export const TopicsTable: React.FC<TopicsTableProps> = ({
  topics, loading, onEdit, onActivate, onDeactivate, onMoveUp, onMoveDown,
}) => {
  if (loading) {
    return (
      <Paper variant="outlined" sx={{ p: 4, borderRadius: 2, textAlign: 'center' }}>
        <Typography color="text.secondary">Загрузка…</Typography>
      </Paper>
    );
  }

  if (topics.length === 0) {
    return (
      <Paper variant="outlined" sx={{ p: 4, borderRadius: 2, textAlign: 'center' }}>
        <Typography color="text.secondary">Темы не найдены</Typography>
      </Paper>
    );
  }

  return (
    <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
      <Table>
        <TableHead>
          <TableRow>
            <TableCell sx={{ fontWeight: 700, width: 50 }} align="center">№</TableCell>
            <TableCell sx={{ fontWeight: 700 }}>Название</TableCell>
            <TableCell sx={{ fontWeight: 700 }}>Описание</TableCell>
            <TableCell sx={{ fontWeight: 700 }} align="center">Статус</TableCell>
            <TableCell sx={{ fontWeight: 700, minWidth: 180 }} align="right">Действия</TableCell>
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
              <TableCell><Typography sx={{ fontWeight: 600 }}>{topic.name}</Typography></TableCell>
              <TableCell><Typography variant="body2" color="text.secondary" noWrap sx={{ maxWidth: 200 }}>{topic.description ?? '—'}</Typography></TableCell>
              <TableCell align="center">
                <Chip
                  size="small"
                  icon={topic.active ? <ToggleOnIcon /> : <ToggleOffIcon />}
                  label={topic.active ? 'Активна' : 'Неактивна'}
                  color={topic.active ? 'success' : 'default'}
                  variant="outlined"
                  sx={{ fontWeight: 600, '& .MuiChip-icon': { fontSize: 16 } }}
                />
              </TableCell>
              <TableCell align="right">
                <Tooltip title="Редактировать">
                  <IconButton size="small" onClick={() => onEdit(topic)}><EditIcon fontSize="small" /></IconButton>
                </Tooltip>
                <Tooltip title={idx === 0 ? 'Первый' : 'Переместить вверх'}>
                  <span><IconButton size="small" onClick={() => onMoveUp(topic)} disabled={idx === 0}><MoveUpIcon fontSize="small" /></IconButton></span>
                </Tooltip>
                <Tooltip title={idx === topics.length - 1 ? 'Последний' : 'Переместить вниз'}>
                  <span><IconButton size="small" onClick={() => onMoveDown(topic)} disabled={idx === topics.length - 1}><MoveDownIcon fontSize="small" /></IconButton></span>
                </Tooltip>
                {topic.active ? (
                  <Tooltip title="Деактивировать">
                    <IconButton size="small" onClick={() => onDeactivate(topic)} color="warning">
                      <ToggleOffIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                ) : (
                  <Tooltip title="Активировать">
                    <IconButton size="small" onClick={() => onActivate(topic)} color="success">
                      <ToggleOnIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Paper>
  );
};
