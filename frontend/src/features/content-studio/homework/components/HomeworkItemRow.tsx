import React from 'react';
import { Box, Typography, IconButton, Chip } from '@mui/material';
import { DragIndicator as DragIndicatorIcon, Close as CloseIcon } from '@mui/icons-material';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { HomeworkItem } from '../types/Homework';
import { DIFFICULTY_LABELS } from '../../activities/constants/activityLabels';

function formatPoints(points: number | null): string {
  if (points == null) return '—';
  const abs = Math.abs(points) % 100;
  const lastDigit = abs % 10;
  if (lastDigit === 1 && abs !== 11) return `${points} балл`;
  if (lastDigit >= 2 && lastDigit <= 4 && (abs < 10 || abs >= 20)) return `${points} балла`;
  return `${points} баллов`;
}

interface HomeworkItemRowProps {
  item: HomeworkItem;
  index: number;
  title: string;
  canEdit: boolean;
  onRemove: (item: HomeworkItem) => void;
}

export const HomeworkItemRow: React.FC<HomeworkItemRowProps> = ({
  item,
  index,
  title,
  canEdit,
  onRemove,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id, disabled: !canEdit });

  return (
    <Box
      ref={setNodeRef}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        px: 1.5,
        py: 1,
        borderBottom: '1px solid',
        borderColor: 'divider',
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
        boxShadow: isDragging ? 4 : 'none',
        zIndex: isDragging ? 1 : 'auto',
        bgcolor: isDragging ? 'background.paper' : 'transparent',
        '&:last-child': { borderBottom: 'none' },
      }}
    >
      {canEdit && (
        <Box
          {...attributes}
          {...listeners}
          sx={{
            cursor: 'grab',
            color: 'text.disabled',
            display: 'flex',
            alignItems: 'center',
            '&:hover': { color: 'text.secondary' },
          }}
          aria-label="Переместить задание"
        >
          <DragIndicatorIcon fontSize="small" />
        </Box>
      )}
      <Typography
        variant="caption"
        color="text.secondary"
        sx={{ minWidth: 16, fontWeight: 600, userSelect: 'none' }}
      >
        {index + 1}
      </Typography>
      <Chip
        label={item.type === 'EXERCISE' ? 'Упражнение' : 'Тест'}
        size="small"
        variant="outlined"
        color={item.type === 'EXERCISE' ? 'primary' : 'secondary'}
        sx={{ height: 22, fontSize: '0.7rem', flexShrink: 0 }}
      />
      {item.type === 'EXERCISE' && item.difficulty != null && (
        <Chip
          label={DIFFICULTY_LABELS[item.difficulty]}
          size="small"
          variant="outlined"
          color={item.difficulty === 'HARD' ? 'error' : item.difficulty === 'EASY' ? 'success' : 'default'}
          sx={{ height: 22, fontSize: '0.7rem', flexShrink: 0 }}
        />
      )}
      {item.type === 'EXERCISE' && (
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ flexShrink: 0, fontWeight: 500 }}
        >
          {formatPoints(item.points)}
        </Typography>
      )}
      <Typography
        variant="body2"
        sx={{
          flex: 1,
          minWidth: 0,
          fontWeight: 500,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {title}
      </Typography>
      {canEdit && (
        <IconButton
          size="small"
          color="error"
          onClick={() => onRemove(item)}
          aria-label="Удалить задание"
          sx={{ flexShrink: 0 }}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      )}
    </Box>
  );
};
