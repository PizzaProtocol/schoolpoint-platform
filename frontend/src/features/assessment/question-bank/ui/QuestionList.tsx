import React, { useCallback } from 'react';
import { Box, Checkbox, Typography } from '@mui/material';
import { StatusDot } from '../../shared/ui/StatusDot';
import { DifficultyDots } from '../../shared/ui/DifficultyDots';
import { TypeIcon } from '../../shared/ui/TypeIcon';
import { useBankStore } from '../stores/bankStore';
import { useFormatDate } from '../../../../shared/hooks/useFormatDate';
import type { Question } from '../../shared/model';

interface QuestionListProps {
  questions: Question[];
  onSelect: (q: Question) => void;
  onEdit: (q: Question) => void;
}

export const QuestionList: React.FC<QuestionListProps> = ({ questions, onSelect, onEdit }) => {
  const selectedId = useBankStore((s) => s.selectedId);
  const bulkSelection = useBankStore((s) => s.bulkSelection);
  const toggleBulk = useBankStore((s) => s.toggleBulk);
  const formatDate = useFormatDate();

  const handleClick = useCallback((q: Question) => onSelect(q), [onSelect]);

  return (
    <Box sx={{ overflow: 'auto' }}>
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, px: 1.5, py: 0.75, borderBottom: '1px solid', borderColor: 'divider', bgcolor: 'action.hover' }}>
        <Box sx={{ width: 28, flexShrink: 0 }} />
        <Box sx={{ width: 24, flexShrink: 0 }} />
        <Typography variant="caption" sx={{ flex: 1, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'text.secondary', fontSize: '0.6rem' }}>Вопрос</Typography>
        <Typography variant="caption" sx={{ width: 48, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'text.secondary', textAlign: 'center', fontSize: '0.6rem' }}>Тип</Typography>
        <Typography variant="caption" sx={{ width: 56, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'text.secondary', textAlign: 'center', fontSize: '0.6rem' }}>Сложн.</Typography>
        <Typography variant="caption" sx={{ width: 56, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'text.secondary', textAlign: 'center', fontSize: '0.6rem' }}>Статус</Typography>
        <Typography variant="caption" sx={{ width: 36, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'text.secondary', textAlign: 'center', fontSize: '0.6rem' }}>Верс.</Typography>
        <Typography variant="caption" sx={{ width: 80, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'text.secondary', textAlign: 'right', fontSize: '0.6rem' }}>Изменён</Typography>
      </Box>

      {/* Rows */}
      {questions.map((q) => {
        const v = q.currentVersion;
        const isSelected = selectedId === q.id;
        const isBulk = bulkSelection.has(q.id);

        return (
          <Box
            key={q.id}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 0.5,
              px: 1.5,
              py: 1,
              cursor: 'pointer',
              bgcolor: isSelected ? 'action.selected' : isBulk ? 'action.hover' : 'transparent',
              borderBottom: '1px solid',
              borderColor: 'divider',
              transition: 'background-color 0.1s',
              '&:hover': { bgcolor: isSelected ? 'action.selected' : 'action.hover' },
            }}
            onClick={() => handleClick(q)}
            onDoubleClick={() => onEdit(q)}
          >
            <Checkbox
              size="small"
              checked={isBulk}
              onChange={() => toggleBulk(q.id)}
              onClick={(e) => e.stopPropagation()}
              sx={{ p: 0.25, width: 28, height: 28 }}
            />

            <Box sx={{ width: 24, flexShrink: 0, display: 'flex', justifyContent: 'center' }}>
              <StatusDot status={v.status} size={8} />
            </Box>

            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" sx={{
                fontWeight: 500,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                lineHeight: 1.3,
              }}>
                {v.title}
              </Typography>
              <Typography variant="caption" color="text.disabled" sx={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                display: 'block',
                lineHeight: 1.3,
                fontSize: '0.65rem',
              }}>
                {v.questionText?.slice(0, 80)}
              </Typography>
            </Box>

            <Box sx={{ width: 48, flexShrink: 0, display: 'flex', justifyContent: 'center' }}>
              <TypeIcon type={v.questionType} size={16} />
            </Box>

            <Box sx={{ width: 56, flexShrink: 0, display: 'flex', justifyContent: 'center' }}>
              <DifficultyDots level={v.difficultyLevel} size={7} />
            </Box>

            <Box sx={{ width: 56, flexShrink: 0, display: 'flex', justifyContent: 'center' }}>
              <StatusDot status={v.status} size={8} />
            </Box>

            <Typography variant="caption" color="text.secondary" sx={{ width: 36, textAlign: 'center', flexShrink: 0 }}>
              v{v.versionNumber}
            </Typography>

            <Typography variant="caption" color="text.disabled" sx={{ width: 80, textAlign: 'right', flexShrink: 0 }}>
              {formatDate(q.updatedAt)}
            </Typography>
          </Box>
        );
      })}
    </Box>
  );
};
