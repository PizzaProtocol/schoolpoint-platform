import React from 'react';
import {
  Box, IconButton, Skeleton, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tooltip, Typography,
} from '@mui/material';
import { Visibility as ViewIcon, Edit as EditIcon, Delete as DeleteIcon } from '@mui/icons-material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { useGradeSubjectOptions } from '../hooks/useGradeSubjectOptions';
import { QuestionDifficultyChip } from './QuestionDifficultyChip';
import { QuestionStatusBadge } from './QuestionStatusBadge';
import type { Question } from '../types/question';

interface QuestionTableProps {
  items: Question[] | undefined;
  isLoading: boolean;
  onView: (item: Question) => void;
  onEdit: (item: Question) => void;
  onDelete: (item: Question) => void;
  gradeId?: number | null;
}

const TYPE_LABELS: Record<string, string> = {
  SINGLE_CHOICE: 'questions.typeSingle',
  MULTIPLE_CHOICE: 'questions.typeMultiple',
  TRUE_FALSE: 'questions.typeTrueFalse',
  SHORT_TEXT: 'questions.typeShortText',
  NUMBER: 'questions.typeNumber',
};

export const QuestionTable: React.FC<QuestionTableProps> = ({ items, isLoading, onView, onEdit, onDelete, gradeId }) => {
  const { t } = useTranslation();
  const { subjectMap } = useGradeSubjectOptions(gradeId ?? null);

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
    <TableContainer>
      <Table>
        <TableHead>
          <TableRow>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', minWidth: 160 }}>{t('questions.colTitle')}</TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', minWidth: 100, display: { xs: 'none', md: 'table-cell' } }}>{t('questions.colSubject')}</TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', minWidth: 90, display: { xs: 'none', md: 'table-cell' } }}>{t('questions.colTopic')}</TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', minWidth: 100, display: { xs: 'none', md: 'table-cell' } }}>{t('questions.colChapter')}</TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', minWidth: 90 }}>{t('questions.colType')}</TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', minWidth: 80 }}>{t('questions.colStatus')}</TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', minWidth: 70, display: { xs: 'none', sm: 'table-cell' } }}>{t('questions.colDifficulty')}</TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', minWidth: 60, display: { xs: 'none', sm: 'table-cell' } }}>{t('questions.colVersion')}</TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', minWidth: 100 }}>{t('questions.colActions')}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {items?.map((q) => {
            const v = q.currentVersion;
            return (
              <TableRow key={q.id} hover>
                <TableCell>
                  <Typography variant="body2" sx={{ fontWeight: 500 }}>{v.title}</Typography>
                  <Typography variant="caption" color="text.disabled" sx={{ display: { xs: 'block', md: 'none' } }}>
                    {v.subjectId != null ? subjectMap[v.subjectId] ?? `#${v.subjectId}` : '#'} / Topic #{v.topicId ?? '-'} / Ch #{v.chapterId ?? '-'}
                  </Typography>
                </TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>
                  <Typography variant="body2">{v.subjectId != null ? subjectMap[v.subjectId] ?? `#${v.subjectId}` : '#'}</Typography>
                </TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>
                  <Typography variant="body2" color="text.secondary">#{v.topicId}</Typography>
                </TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>
                  <Typography variant="body2" color="text.secondary">#{v.chapterId}</Typography>
                </TableCell>
                <TableCell>
                  <Typography variant="caption" sx={{ textTransform: 'capitalize' }}>
                    {t((TYPE_LABELS[v.questionType] ?? v.questionType) as 'questions.typeSingle')}
                  </Typography>
                </TableCell>
                <TableCell><QuestionStatusBadge status={v.status} /></TableCell>
                <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}><QuestionDifficultyChip level={v.difficultyLevel} /></TableCell>
                <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}><Typography variant="caption" color="text.secondary">v{v.versionNumber}</Typography></TableCell>
                <TableCell>
                  <Box sx={{ display: 'flex', gap: 0.25 }}>
                    <Tooltip title={t('questions.viewButton')}><IconButton size="small" onClick={() => onView(q)}><ViewIcon fontSize="small" /></IconButton></Tooltip>
                    {v.status === 'DRAFT' && (
                      <Tooltip title="Edit"><IconButton size="small" onClick={() => onEdit(q)}><EditIcon fontSize="small" /></IconButton></Tooltip>
                    )}
                    <Tooltip title={t('questions.deleteButton')}><IconButton size="small" onClick={() => onDelete(q)}><DeleteIcon fontSize="small" /></IconButton></Tooltip>
                  </Box>
                </TableCell>
              </TableRow>
            );
          })}
          {(!items || items.length === 0) && (
            <TableRow>
              <TableCell colSpan={9} sx={{ textAlign: 'center', py: 4 }}>
                <Typography variant="body2" color="text.secondary">{t('questions.noQuestions')}</Typography>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
};
