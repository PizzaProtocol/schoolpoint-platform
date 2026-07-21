import React, { useState } from 'react';
import {
  Box,
  IconButton,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { Delete as DeleteIcon } from '@mui/icons-material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { CurriculumGradeSubject } from '../types/curriculum';

interface CurriculumGradeSubjectTableProps {
  items: CurriculumGradeSubject[] | undefined;
  isLoading: boolean;
  onRemove: (id: number) => void;
  onReorder: (items: CurriculumGradeSubject[]) => void;
}

export const CurriculumGradeSubjectTable: React.FC<CurriculumGradeSubjectTableProps> = ({
  items, isLoading, onRemove, onReorder,
}) => {
  const { t } = useTranslation();
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editValue, setEditValue] = useState<string>('');

  if (isLoading) {
    return (
      <Box sx={{ p: 2 }}>
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} variant="rounded" height={48} sx={{ mb: 1, borderRadius: 1 }} />
        ))}
      </Box>
    );
  }

  const handleStartEdit = (subject: CurriculumGradeSubject) => {
    setEditingId(subject.id);
    setEditValue(String(subject.sortOrder));
  };

  const handleSave = (subjectId: number) => {
    const newOrder = parseInt(editValue, 10);
    if (isNaN(newOrder) || newOrder < 1) {
      setEditingId(null);
      return;
    }
    const updated = (items ?? []).map((s) =>
      s.id === subjectId ? { ...s, sortOrder: newOrder } : s,
    );
    onReorder(updated);
    setEditingId(null);
  };

  const handleCancel = () => {
    setEditingId(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent, subjectId: number) => {
    if (e.key === 'Enter') {
      handleSave(subjectId);
    } else if (e.key === 'Escape') {
      handleCancel();
    }
  };

  return (
    <TableContainer>
      <Table>
        <TableHead>
          <TableRow>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase' }}>
              {t('curriculum.colSubject')}
            </TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', width: 100 }}>
              {t('curriculum.colSortOrder')}
            </TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', width: 60 }}>
              {t('curriculum.colActions')}
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {items?.map((subject) => (
            <TableRow key={subject.id} hover>
              <TableCell>
                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                  {subject.subjectName}
                </Typography>
              </TableCell>
              <TableCell onClick={() => !editingId && handleStartEdit(subject)} sx={{ cursor: editingId ? 'default' : 'pointer' }}>
                {editingId === subject.id ? (
                  <TextField
                    size="small"
                    type="number"
                    value={editValue}
                    autoFocus
                    onChange={(e) => setEditValue(e.target.value)}
                    onBlur={() => handleSave(subject.id)}
                    onKeyDown={(e) => handleKeyDown(e, subject.id)}
                    slotProps={{ htmlInput: { min: 1, style: { padding: '4px 8px', fontSize: '0.8rem' } } }}
                    sx={{ width: 70 }}
                  />
                ) : (
                  <Typography variant="body2" color="text.secondary" sx={{ textDecoration: 'underline dotted' }}>
                    {subject.sortOrder}
                  </Typography>
                )}
              </TableCell>
              <TableCell>
                <Tooltip title={t('curriculum.deleteSubjectTooltip')}>
                  <IconButton size="small" onClick={() => onRemove(subject.id)}>
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
};
